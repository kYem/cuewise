//! Native notifications through UNUserNotificationCenter. A request's identifier is the
//! notifier id, so a newer notification with the same id replaces the delivered one.

use std::ptr::NonNull;
use std::sync::{Mutex, OnceLock};

use block2::{DynBlock, RcBlock};
use objc2::rc::Retained;
use objc2::runtime::{Bool, ProtocolObject};
use objc2::{define_class, msg_send, AllocAnyThread};
use objc2_foundation::{NSArray, NSBundle, NSError, NSObject, NSObjectProtocol, NSString};
use objc2_user_notifications::{
    UNAuthorizationOptions, UNAuthorizationStatus, UNMutableNotificationContent, UNNotification,
    UNNotificationPresentationOptions, UNNotificationRequest, UNNotificationResponse,
    UNNotificationSettings, UNUserNotificationCenter, UNUserNotificationCenterDelegate,
};
use serde::Serialize;
use tauri::AppHandle;
use tokio::sync::oneshot;

static APP: OnceLock<AppHandle> = OnceLock::new();

define_class!(
    #[unsafe(super(NSObject))]
    #[name = "CuewiseNotificationDelegate"]
    struct Delegate;

    unsafe impl NSObjectProtocol for Delegate {}

    unsafe impl UNUserNotificationCenterDelegate for Delegate {
        #[unsafe(method(userNotificationCenter:didReceiveNotificationResponse:withCompletionHandler:))]
        fn did_receive(
            &self,
            _center: &UNUserNotificationCenter,
            _response: &UNNotificationResponse,
            completion: &DynBlock<dyn Fn()>,
        ) {
            if let Some(app) = APP.get() {
                crate::reveal(app, Some(""));
            }
            completion.call(());
        }

        // Without this, macOS shows nothing while Cuewise is the frontmost app.
        #[unsafe(method(userNotificationCenter:willPresentNotification:withCompletionHandler:))]
        fn will_present(
            &self,
            _center: &UNUserNotificationCenter,
            _notification: &UNNotification,
            completion: &DynBlock<dyn Fn(UNNotificationPresentationOptions)>,
        ) {
            completion
                .call((UNNotificationPresentationOptions::Banner
                    | UNNotificationPresentationOptions::List,));
        }
    }
);

impl Delegate {
    fn new() -> Retained<Self> {
        let this = Self::alloc().set_ivars(());
        unsafe { msg_send![super(this), init] }
    }
}

/// The notification center raises an Objective-C exception, which aborts us, outside an app
/// bundle, as under `tauri dev`.
fn center() -> Option<Retained<UNUserNotificationCenter>> {
    let in_bundle = NSBundle::mainBundle()
        .bundlePath()
        .to_string()
        .ends_with(".app");
    in_bundle.then(UNUserNotificationCenter::currentNotificationCenter)
}

/// Must run on the main thread before the app finishes launching, so launch clicks arrive.
pub fn init(app: &AppHandle) {
    let _ = APP.set(app.clone());
    let Some(center) = center() else {
        eprintln!("notifications are off outside an app bundle");
        return;
    };
    let delegate = Delegate::new();
    center.setDelegate(Some(ProtocolObject::from_ref(&*delegate)));
    // The center holds its delegate weakly.
    std::mem::forget(delegate);
}

fn reply<T: 'static>() -> (impl Fn(T) + 'static, oneshot::Receiver<T>) {
    let (tx, rx) = oneshot::channel();
    let tx = Mutex::new(Some(tx));
    let send = move |value| {
        if let Some(tx) = tx.lock().ok().and_then(|mut tx| tx.take()) {
            let _ = tx.send(value);
        }
    };
    (send, rx)
}

#[derive(Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Permission {
    Granted,
    Denied,
    Unknown,
}

#[tauri::command]
pub async fn notification_permission() -> Permission {
    let (send, rx) = reply();
    {
        let Some(center) = center() else {
            return Permission::Unknown;
        };
        let done = RcBlock::new(move |settings: NonNull<UNNotificationSettings>| {
            send(unsafe { settings.as_ref().authorizationStatus() })
        });
        center.getNotificationSettingsWithCompletionHandler(&done);
    }
    match rx.await {
        Ok(UNAuthorizationStatus::Denied) => Permission::Denied,
        Ok(UNAuthorizationStatus::NotDetermined) | Err(_) => Permission::Unknown,
        Ok(_) => Permission::Granted,
    }
}

#[tauri::command]
pub async fn request_notification_permission() -> bool {
    let (send, rx) = reply();
    {
        let Some(center) = center() else {
            return false;
        };
        let done = RcBlock::new(move |granted: Bool, _error: *mut NSError| send(granted.as_bool()));
        let options = UNAuthorizationOptions::Alert | UNAuthorizationOptions::Sound;
        center.requestAuthorizationWithOptions_completionHandler(options, &done);
    }
    rx.await.unwrap_or(false)
}

/// Hands the notification to macOS; `done` gets the error, if any.
pub fn post(id: &str, title: &str, body: &str, done: impl Fn(Option<String>) + 'static) {
    let Some(center) = center() else {
        done(Some("notifications need the app bundle".into()));
        return;
    };
    let content = UNMutableNotificationContent::new();
    content.setTitle(&NSString::from_str(title));
    content.setBody(&NSString::from_str(body));
    let request = UNNotificationRequest::requestWithIdentifier_content_trigger(
        &NSString::from_str(id),
        &content,
        None,
    );
    let done = RcBlock::new(move |error: *mut NSError| {
        done(unsafe { error.as_ref() }.map(|e| e.localizedDescription().to_string()))
    });
    center.addNotificationRequest_withCompletionHandler(&request, Some(&done));
}

#[tauri::command]
pub async fn show_notification(id: String, title: String, body: String) -> Result<(), String> {
    let (send, rx) = reply();
    post(&id, &title, &body, send);
    rx.await.map_err(|e| e.to_string())?.map_or(Ok(()), Err)
}

#[tauri::command]
pub fn clear_notification(id: String) {
    if let Some(center) = center() {
        let ids = NSArray::from_retained_slice(&[NSString::from_str(&id)]);
        center.removeDeliveredNotificationsWithIdentifiers(&ids);
        center.removePendingNotificationRequestsWithIdentifiers(&ids);
    }
}
