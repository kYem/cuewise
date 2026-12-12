//! Tray-triggered update check. No background install: ad-hoc signed updates make
//! macOS re-ask for the camera, which shouldn't happen unprompted.

use std::sync::atomic::{AtomicBool, Ordering};

use tauri::AppHandle;
use tauri_plugin_updater::UpdaterExt;

static CHECKING: AtomicBool = AtomicBool::new(false);

/// Check the release feed and, if newer, install and relaunch. Repeat clicks
/// while a check is running are ignored.
pub fn check_for_updates(app: &AppHandle) {
    if CHECKING.swap(true, Ordering::SeqCst) {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(e) = check_and_install(&app).await {
            eprintln!("update check failed: {e}");
            notify("Couldn't check for updates", "Try again later.", Ask::Yes);
        }
        CHECKING.store(false, Ordering::SeqCst);
    });
}

async fn check_and_install(app: &AppHandle) -> tauri_plugin_updater::Result<()> {
    let Some(update) = app.updater()?.check().await? else {
        notify("Cuewise is up to date", "", Ask::Yes);
        return Ok(());
    };
    notify(
        &format!("Updating to Cuewise {}", update.version),
        "Cuewise restarts when the update is installed.",
        // A permission prompt open across the restart leaves notifications denied.
        Ask::No,
    );
    update.download_and_install(|_, _| {}, || {}).await?;
    app.restart();
}

enum Ask {
    Yes,
    No,
}

fn notify(title: &str, body: &str, ask: Ask) {
    use crate::notifications::{show_if_allowed, show_notification};
    let (title, body) = (title.to_owned(), body.to_owned());
    tauri::async_runtime::spawn(async move {
        let shown = match ask {
            Ask::Yes => show_notification("update".into(), title, body).await,
            Ask::No => show_if_allowed("update", &title, &body).await,
        };
        if let Err(e) = shown {
            eprintln!("failed to show update notification: {e}");
        }
    });
}
