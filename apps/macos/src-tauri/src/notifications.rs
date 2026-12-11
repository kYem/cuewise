//! Native notifications through UNUserNotificationCenter. A request's identifier is the
//! notifier id, so a newer notification with the same id replaces the delivered one.

use std::ptr::NonNull;
use std::sync::{Arc, Mutex, OnceLock};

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

/// None outside an `.app` bundle (as under `tauri dev`), where the center raises an
/// Objective-C exception that aborts the app.
fn center() -> Option<Retained<UNUserNotificationCenter>> {
    let in_bundle = NSBundle::mainBundle()
        .bundlePath()
        .to_string()
        .ends_with(".app");
    in_bundle.then(UNUserNotificationCenter::currentNotificationCenter)
}

/// Call from Tauri's `setup` (inside `applicationDidFinishLaunching:`); a later delegate
/// misses the click that launched the app.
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

const NO_BUNDLE: &str = "notifications need the app bundle";
/// The reply `show_notification` gives when the user has refused notifications.
const BLOCKED: &str = "notifications-blocked";
const NO_REPLY: &str = "macOS dropped the notification request without replying";

fn reply<T: Send + 'static>() -> (impl Fn(T) + Send + Sync + 'static, oneshot::Receiver<T>) {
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
    rx.await.map_or(Permission::Unknown, permission_from)
}

fn permission_from(status: UNAuthorizationStatus) -> Permission {
    match status {
        UNAuthorizationStatus::Denied => Permission::Denied,
        UNAuthorizationStatus::NotDetermined => Permission::Unknown,
        _ => Permission::Granted,
    }
}

/// While permission is undecided this replies at once and macOS shows its prompt; the
/// notification follows only if the user allows it.
pub fn post(
    id: &str,
    title: &str,
    body: &str,
    done: impl Fn(Option<String>) + Send + Sync + 'static,
) {
    let Some(center) = center() else {
        done(Some(NO_BUNDLE.into()));
        return;
    };
    let (id, title, body) = (id.to_owned(), title.to_owned(), body.to_owned());
    let done: Reply = Arc::new(done);
    let checked = RcBlock::new(move |settings: NonNull<UNNotificationSettings>| {
        match permission_from(unsafe { settings.as_ref().authorizationStatus() }) {
            Permission::Granted => add(&id, &title, &body, Arc::clone(&done)),
            Permission::Denied => done(Some(BLOCKED.into())),
            Permission::Unknown => {
                done(None);
                ask_then_add(&id, &title, &body);
            }
        }
    });
    center.getNotificationSettingsWithCompletionHandler(&checked);
}

fn ask_then_add(id: &str, title: &str, body: &str) {
    let (id, title, body) = (id.to_owned(), title.to_owned(), body.to_owned());
    let asked = RcBlock::new(move |granted: Bool, error: *mut NSError| {
        if let Some(e) = unsafe { error.as_ref() } {
            eprintln!(
                "notification permission request failed: {}",
                e.localizedDescription()
            );
        }
        if granted.as_bool() {
            add(&id, &title, &body, Arc::new(log_failure));
        }
    });
    let options = UNAuthorizationOptions::Alert | UNAuthorizationOptions::Sound;
    UNUserNotificationCenter::currentNotificationCenter()
        .requestAuthorizationWithOptions_completionHandler(options, &asked);
}

pub fn log_failure(error: Option<String>) {
    if let Some(e) = error {
        eprintln!("failed to show notification: {e}");
    }
}

type Reply = Arc<dyn Fn(Option<String>) + Send + Sync>;

fn add(id: &str, title: &str, body: &str, done: Reply) {
    let content = UNMutableNotificationContent::new();
    content.setTitle(&NSString::from_str(title));
    content.setBody(&NSString::from_str(body));
    let request = UNNotificationRequest::requestWithIdentifier_content_trigger(
        &NSString::from_str(id),
        &content,
        None,
    );
    let added = RcBlock::new(move |error: *mut NSError| {
        done(unsafe { error.as_ref() }.map(|e| e.localizedDescription().to_string()))
    });
    UNUserNotificationCenter::currentNotificationCenter()
        .addNotificationRequest_withCompletionHandler(&request, Some(&added));
}

#[tauri::command]
pub async fn show_notification(id: String, title: String, body: String) -> Result<(), String> {
    let (send, rx) = reply();
    post(&id, &title, &body, send);
    rx.await
        .map_err(|_| NO_REPLY.to_string())?
        .map_or(Ok(()), Err)
}

#[tauri::command]
pub fn clear_notification(id: String) {
    if let Some(center) = center() {
        let ids = NSArray::from_retained_slice(&[NSString::from_str(&id)]);
        center.removeDeliveredNotificationsWithIdentifiers(&ids);
        center.removePendingNotificationRequestsWithIdentifiers(&ids);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_refusal_reads_as_denied() {
        assert!(matches!(
            permission_from(UNAuthorizationStatus::Denied),
            Permission::Denied
        ));
        assert!(matches!(
            permission_from(UNAuthorizationStatus::NotDetermined),
            Permission::Unknown
        ));
        assert!(matches!(
            permission_from(UNAuthorizationStatus::Authorized),
            Permission::Granted
        ));
        assert!(matches!(
            permission_from(UNAuthorizationStatus::Provisional),
            Permission::Granted
        ));
    }
}
