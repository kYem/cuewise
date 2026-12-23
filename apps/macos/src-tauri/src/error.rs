//! Crate-wide error type for `#[tauri::command]` fns. Commands return this
//! instead of stringifying with `.to_string()`, so the frontend gets a
//! `{ kind, message }` object it can match on rather than a bare string.

use std::sync::PoisonError;

use serde::{ser::SerializeStruct, Serialize, Serializer};

#[derive(Debug, thiserror::Error)]
pub enum Error {
    /// The posture sidecar failed to launch, or a command sent to it (write/kill)
    /// failed. `tauri_plugin_shell::Error` covers spawn, write, and kill alike.
    #[error("posture sidecar failed: {0}")]
    Sidecar(#[from] tauri_plugin_shell::Error),
    /// A shared `Mutex` was poisoned by a thread that panicked while holding it.
    #[error("internal state is poisoned")]
    StatePoisoned,
    /// A Tauri runtime/window operation failed (e.g. managing the glow overlays).
    #[error("window operation failed: {0}")]
    Window(#[from] tauri::Error),
    /// No displays to show the glow on (display sleep/reconfigure) — the webview
    /// rolls its state back and retries on a later nudge.
    #[error("no monitors available")]
    NoMonitors,
    /// `set_tray_menu` ran before `init_tray_menu` — unreachable once the app is
    /// up (setup aborts on init failure), loud if a refactor breaks the invariant.
    #[error("the tray menu was never initialized")]
    TrayNotInitialized,
    /// A sensitivity preset outside the known set — rejected before it can reach
    /// the sidecar's stdin line protocol.
    #[error("unknown sensitivity preset")]
    UnknownPreset,
    #[error("the user has refused notifications")]
    NotificationsBlocked,
    #[error("notifications need the app bundle")]
    NotificationsUnavailable,
    #[error("notification failed: {0}")]
    Notification(String),
    #[error("sign-in listener failed: {0}")]
    Loopback(std::io::Error),
    #[error("sign-in was cancelled")]
    LoopbackCancelled,
    #[error("timed out waiting for the sign-in callback")]
    LoopbackTimedOut,
    #[error("keychain failed: {0}")]
    Keychain(String),
}

impl Error {
    fn kind(&self) -> &'static str {
        match self {
            Error::Sidecar(_) => "sidecar",
            Error::StatePoisoned => "state_poisoned",
            Error::Window(_) => "window",
            Error::NoMonitors => "no_monitors",
            Error::TrayNotInitialized => "tray_not_initialized",
            Error::UnknownPreset => "unknown_preset",
            Error::NotificationsBlocked => "notifications_blocked",
            Error::NotificationsUnavailable => "notifications_unavailable",
            Error::Notification(_) => "notification",
            Error::Loopback(_) => "loopback",
            Error::LoopbackCancelled => "loopback_cancelled",
            Error::LoopbackTimedOut => "loopback_timed_out",
            Error::Keychain(_) => "keychain",
        }
    }
}

/// Log a poisoned lock (implies an earlier panic while holding it) before
/// converting it to the wire error, so a panic-recovery leaves a trace instead of
/// vanishing silently.
pub fn log_poison<T>(err: PoisonError<T>) -> Error {
    eprintln!("state lock poisoned: {err}");
    Error::StatePoisoned
}

// Tauri v2's documented pattern for command errors: implement `Serialize`
// directly rather than deriving it, so the wire shape (here, a tagged
// `{ kind, message }` struct) is decoupled from the `Debug`/`Display` used
// for logs and `thiserror`'s messages.
impl Serialize for Error {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        let mut state = serializer.serialize_struct("Error", 2)?;
        state.serialize_field("kind", self.kind())?;
        state.serialize_field("message", &self.to_string())?;
        state.end()
    }
}
