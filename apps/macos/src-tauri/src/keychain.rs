//! Secrets the webview must not keep in localStorage, such as OAuth refresh tokens, live in the
//! login Keychain under this app's service name.

use security_framework::passwords::{
    delete_generic_password, get_generic_password, set_generic_password,
};

use crate::error::Error;

const SERVICE: &str = "com.cuewise.desktop";
// errSecItemNotFound
const ITEM_NOT_FOUND: i32 = -25300;

#[tauri::command]
pub fn keychain_get(name: String) -> Result<Option<String>, Error> {
    match get_generic_password(SERVICE, &name) {
        Ok(bytes) => String::from_utf8(bytes)
            .map(Some)
            .map_err(|e| Error::Keychain(e.to_string())),
        Err(e) if e.code() == ITEM_NOT_FOUND => Ok(None),
        Err(e) => Err(Error::Keychain(e.to_string())),
    }
}

#[tauri::command]
pub fn keychain_set(name: String, secret: String) -> Result<(), Error> {
    set_generic_password(SERVICE, &name, secret.as_bytes())
        .map_err(|e| Error::Keychain(e.to_string()))
}

#[tauri::command]
pub fn keychain_delete(name: String) -> Result<(), Error> {
    match delete_generic_password(SERVICE, &name) {
        Err(e) if e.code() != ITEM_NOT_FOUND => Err(Error::Keychain(e.to_string())),
        _ => Ok(()),
    }
}
