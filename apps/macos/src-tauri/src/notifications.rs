//! Native notifications through UNUserNotificationCenter. A request's identifier is the
//! notifier id, so a newer notification with the same id replaces the delivered one.

use std::ptr::NonNull;
use std::sync::{Mutex, OnceLock};

use block2::{DynBlock, RcBlock};
use objc2::rc::Retained;
use objc2::runtime::{Bool, ProtocolObject};
use objc2::{define_class, msg_send, AllocAnyThread, DefinedClass};
use objc2_foundation::{NSArray, NSBundle, NSError, NSObject, NSObjectProtocol, NSString};
use objc2_user_notifications::{
    UNAuthorizationOptions, UNAuthorizationStatus, UNMutableNotificationContent, UNNotification,
    UNNotificationPresentationOptions, UNNotificationRequest, UNNotificationResponse,
    UNNotificationSettings, UNUserNotificationCenter, UNUserNotificationCenterDelegate,
};
use serde::Serialize;
use tauri::AppHandle;
use tokio::sync::oneshot;

use crate::error::Error;

define_class!(
    #[unsafe(super(NSObject))]
    #[name = "CuewiseNotificationDelegate"]
    #[ivars = AppHandle]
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
            crate::reveal(self.ivars(), Some(""));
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
    fn new(app: &AppHandle) -> Retained<Self> {
        let this = Self::alloc().set_ivars(app.clone());
        unsafe { msg_send![super(this), init] }
    }
}

/// Outside an `.app` bundle (as under `tauri dev`) the center raises an Objective-C exception
/// that aborts the app, so this returns `NotificationsUnavailable` instead.
fn center() -> Result<Retained<UNUserNotificationCenter>, Error> {
    static IN_BUNDLE: OnceLock<bool> = OnceLock::new();
    let in_bundle = *IN_BUNDLE.get_or_init(|| {
        NSBundle::mainBundle()
            .bundlePath()
            .to_string()
            .ends_with(".app")
    });
    if in_bundle {
        Ok(UNUserNotificationCenter::currentNotificationCenter())
    } else {
        Err(Error::NotificationsUnavailable)
    }
}

/// Call from Tauri's `setup` (inside `applicationDidFinishLaunching:`); a later delegate
/// misses the click that launched the app.
pub fn init(app: &AppHandle) {
    let Ok(center) = center() else {
        eprintln!("notifications are off outside an app bundle");
        return;
    };
    let delegate = Delegate::new(app);
    center.setDelegate(Some(ProtocolObject::from_ref(&*delegate)));
    // The center holds its delegate weakly.
    std::mem::forget(delegate);
}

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

fn dropped<E>(_: E) -> Error {
    Error::Notification("macOS dropped the request without replying".into())
}

fn described(error: *mut NSError) -> Option<String> {
    unsafe { error.as_ref() }.map(|e| e.localizedDescription().to_string())
}

#[derive(Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Permission {
    Granted,
    Denied,
    Unknown,
}

fn permission_from(status: UNAuthorizationStatus) -> Permission {
    match status {
        UNAuthorizationStatus::Authorized
        | UNAuthorizationStatus::Provisional
        | UNAuthorizationStatus::Ephemeral => Permission::Granted,
        UNAuthorizationStatus::Denied => Permission::Denied,
        _ => Permission::Unknown,
    }
}

async fn permission() -> Result<Permission, Error> {
    let (send, rx) = reply();
    {
        let center = center()?;
        let done = RcBlock::new(move |settings: NonNull<UNNotificationSettings>| {
            send(unsafe { settings.as_ref().authorizationStatus() })
        });
        center.getNotificationSettingsWithCompletionHandler(&done);
    }
    rx.await.map(permission_from).map_err(dropped)
}

async fn ask() -> Result<bool, Error> {
    let (send, rx) = reply();
    {
        let center = center()?;
        let done = RcBlock::new(move |granted: Bool, error: *mut NSError| {
            send(described(error).map_or(Ok(granted.as_bool()), Err))
        });
        let options = UNAuthorizationOptions::Alert | UNAuthorizationOptions::Sound;
        center.requestAuthorizationWithOptions_completionHandler(options, &done);
    }
    rx.await.map_err(dropped)?.map_err(Error::Notification)
}

async fn add(id: &str, title: &str, body: &str) -> Result<(), Error> {
    let (send, rx) = reply();
    {
        let center = center()?;
        let content = UNMutableNotificationContent::new();
        content.setTitle(&NSString::from_str(title));
        content.setBody(&NSString::from_str(body));
        let request = UNNotificationRequest::requestWithIdentifier_content_trigger(
            &NSString::from_str(id),
            &content,
            None,
        );
        let done = RcBlock::new(move |error: *mut NSError| send(described(error)));
        center.addNotificationRequest_withCompletionHandler(&request, Some(&done));
    }
    rx.await
        .map_err(dropped)?
        .map_or(Ok(()), |e| Err(Error::Notification(e)))
}

#[tauri::command]
pub async fn notification_permission() -> Permission {
    permission().await.unwrap_or_else(|e| {
        if !matches!(e, Error::NotificationsUnavailable) {
            eprintln!("notification permission check failed: {e}");
        }
        Permission::Unknown
    })
}

/// While permission is undecided this returns at once and macOS shows its prompt; the
/// notification follows only if the user allows it.
#[tauri::command]
pub async fn show_notification(id: String, title: String, body: String) -> Result<(), Error> {
    match permission().await? {
        Permission::Granted => add(&id, &title, &body).await,
        Permission::Denied => Err(Error::NotificationsBlocked),
        Permission::Unknown => {
            tauri::async_runtime::spawn(async move {
                let shown = match ask().await {
                    Ok(true) => add(&id, &title, &body).await,
                    Ok(false) => Ok(()),
                    Err(e) => Err(e),
                };
                if let Err(e) = shown {
                    eprintln!("failed to show notification {id}: {e}");
                }
            });
            Ok(())
        }
    }
}

/// Never asks: a prompt the app restarts under, as after an update, leaves it reading denied.
pub async fn show_if_allowed(id: &str, title: &str, body: &str) -> Result<(), Error> {
    match permission().await? {
        Permission::Granted => add(id, title, body).await,
        _ => Ok(()),
    }
}

#[tauri::command]
pub fn clear_notification(id: String) {
    if let Ok(center) = center() {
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

    #[test]
    fn the_frontend_reads_permission_and_blocked_as_agreed() {
        assert_eq!(
            serde_json::to_value(Permission::Granted).unwrap(),
            "granted"
        );
        assert_eq!(
            serde_json::to_value(Permission::Unknown).unwrap(),
            "unknown"
        );
        assert_eq!(
            serde_json::to_value(Error::NotificationsBlocked).unwrap()["kind"],
            "notifications_blocked"
        );
    }
}
