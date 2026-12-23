//! One-shot `127.0.0.1` listener for the OAuth redirect. Google's desktop clients accept only
//! loopback redirect URIs, never a custom scheme such as `cuewise://`.

use std::net::Ipv4Addr;
use std::sync::Mutex;
use std::time::Duration;

use tauri::State;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::Notify;
use tokio::time::timeout;

use crate::error::{log_poison, Error};

// Generous: the user may be picking an account or typing a password in the browser.
const CALLBACK_TIMEOUT: Duration = Duration::from_secs(300);
const READ_TIMEOUT: Duration = Duration::from_secs(5);
const MAX_HEAD_BYTES: usize = 8 * 1024;
const DONE_PAGE: &str = "<!doctype html><meta charset=utf-8><title>Cuewise</title>\
<body style=\"font:16px -apple-system,sans-serif;padding:3rem;text-align:center\">\
You can close this tab and go back to Cuewise.</body>";

#[derive(Default)]
pub struct LoopbackState {
    listener: Mutex<Option<TcpListener>>,
    cancel: Notify,
}

/// The query of a redirect to `/` that carries `state`; any other request is not the callback.
fn callback_query(head: &str) -> Option<&str> {
    let mut parts = head.lines().next()?.split_whitespace();
    if parts.next()? != "GET" {
        return None;
    }
    let (path, query) = parts.next()?.split_once('?')?;
    let has_state = query.split('&').any(|pair| pair.starts_with("state="));
    (path == "/" && has_state).then_some(query)
}

async fn read_head(stream: &mut TcpStream) -> std::io::Result<String> {
    let mut head = Vec::with_capacity(1024);
    let mut chunk = [0u8; 1024];
    while head.len() < MAX_HEAD_BYTES && !head.windows(4).any(|w| w == b"\r\n\r\n") {
        let read = stream.read(&mut chunk).await?;
        if read == 0 {
            break;
        }
        head.extend_from_slice(&chunk[..read]);
    }
    Ok(String::from_utf8_lossy(&head).into_owned())
}

async fn respond(stream: &mut TcpStream, status: &str, body: &str) {
    let response = format!(
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    if let Err(e) = stream.write_all(response.as_bytes()).await {
        eprintln!("loopback: could not answer the browser: {e}");
    }
}

async fn accept_callback(listener: &TcpListener) -> Result<String, Error> {
    loop {
        let (mut stream, _) = listener.accept().await.map_err(Error::Loopback)?;
        let head = match timeout(READ_TIMEOUT, read_head(&mut stream)).await {
            Ok(Ok(head)) => head,
            _ => continue,
        };
        if let Some(query) = callback_query(&head) {
            respond(&mut stream, "200 OK", DONE_PAGE).await;
            return Ok(query.to_string());
        }
        respond(&mut stream, "404 Not Found", "").await;
    }
}

/// Binds a free loopback port for the redirect URI; `oauth_loopback_wait` then serves it once.
#[tauri::command]
pub async fn oauth_loopback_listen(state: State<'_, LoopbackState>) -> Result<u16, Error> {
    listen(&state).await
}

/// Resolves with the callback's query string, then closes the port.
#[tauri::command]
pub async fn oauth_loopback_wait(state: State<'_, LoopbackState>) -> Result<String, Error> {
    wait(&state).await
}

#[tauri::command]
pub fn oauth_loopback_cancel(state: State<'_, LoopbackState>) -> Result<(), Error> {
    cancel(&state)
}

async fn listen(state: &LoopbackState) -> Result<u16, Error> {
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0))
        .await
        .map_err(Error::Loopback)?;
    let port = listener.local_addr().map_err(Error::Loopback)?.port();
    *state.listener.lock().map_err(log_poison)? = Some(listener);
    Ok(port)
}

async fn wait(state: &LoopbackState) -> Result<String, Error> {
    // Registered before the listener leaves state, so a cancel in between still wakes this wait.
    let cancelled = state.cancel.notified();
    tokio::pin!(cancelled);
    cancelled.as_mut().enable();
    let listener = state
        .listener
        .lock()
        .map_err(log_poison)?
        .take()
        .ok_or(Error::LoopbackCancelled)?;
    tokio::select! {
        query = accept_callback(&listener) => query,
        () = &mut cancelled => Err(Error::LoopbackCancelled),
        () = tokio::time::sleep(CALLBACK_TIMEOUT) => Err(Error::LoopbackTimedOut),
    }
}

fn cancel(state: &LoopbackState) -> Result<(), Error> {
    state.listener.lock().map_err(log_poison)?.take();
    state.cancel.notify_waiters();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{callback_query, cancel, listen, wait, LoopbackState};
    use crate::error::Error;
    use std::net::Ipv4Addr;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpStream;

    async fn request(port: u16, head: &str) -> String {
        let mut stream = TcpStream::connect((Ipv4Addr::LOCALHOST, port))
            .await
            .unwrap();
        stream.write_all(head.as_bytes()).await.unwrap();
        let mut response = String::new();
        stream.read_to_string(&mut response).await.unwrap();
        response
    }

    #[test]
    fn serves_the_callback_after_a_connection_that_sends_nothing() {
        tauri::async_runtime::block_on(async {
            let state = LoopbackState::default();
            let port = listen(&state).await.unwrap();

            let (waited, callback) = tokio::join!(wait(&state), async {
                let idle = TcpStream::connect((Ipv4Addr::LOCALHOST, port))
                    .await
                    .unwrap();
                drop(idle);
                request(port, "GET /?state=s&code=c HTTP/1.1\r\n\r\n").await
            });

            assert!(callback.starts_with("HTTP/1.1 200"));
            assert_eq!(waited.unwrap(), "state=s&code=c");
        });
    }

    #[test]
    fn answers_a_stray_request_with_404_then_serves_the_callback() {
        tauri::async_runtime::block_on(async {
            let state = LoopbackState::default();
            let port = listen(&state).await.unwrap();

            let (waited, (stray, callback)) = tokio::join!(wait(&state), async {
                let stray = request(port, "GET /favicon.ico HTTP/1.1\r\n\r\n").await;
                let callback = request(port, "GET /?state=s&code=c HTTP/1.1\r\n\r\n").await;
                (stray, callback)
            });

            assert!(stray.starts_with("HTTP/1.1 404"));
            assert!(callback.starts_with("HTTP/1.1 200"));
            assert_eq!(waited.unwrap(), "state=s&code=c");
        });
    }

    #[test]
    fn a_cancel_before_the_wait_ends_it_as_cancelled() {
        tauri::async_runtime::block_on(async {
            let state = LoopbackState::default();
            assert!(listen(&state).await.is_ok());

            assert!(cancel(&state).is_ok());

            assert!(matches!(wait(&state).await, Err(Error::LoopbackCancelled)));
        });
    }

    #[test]
    fn a_cancel_during_the_wait_ends_it_as_cancelled() {
        tauri::async_runtime::block_on(async {
            let state = LoopbackState::default();
            assert!(listen(&state).await.is_ok());

            let (waited, cancelled) = tokio::join!(wait(&state), async {
                tokio::task::yield_now().await;
                cancel(&state)
            });

            assert!(cancelled.is_ok());
            assert!(matches!(waited, Err(Error::LoopbackCancelled)));
        });
    }

    #[test]
    fn takes_the_query_of_a_redirect_to_the_root() {
        let head = "GET /?state=s1&code=c1&scope=x HTTP/1.1\r\nHost: 127.0.0.1:5000\r\n\r\n";
        assert_eq!(callback_query(head), Some("state=s1&code=c1&scope=x"));
    }

    #[test]
    fn ignores_a_favicon_request() {
        assert_eq!(callback_query("GET /favicon.ico HTTP/1.1\r\n\r\n"), None);
    }

    #[test]
    fn ignores_a_root_request_without_state() {
        assert_eq!(callback_query("GET /?code=c1 HTTP/1.1\r\n\r\n"), None);
    }

    #[test]
    fn ignores_other_methods() {
        assert_eq!(callback_query("POST /?state=s1 HTTP/1.1\r\n\r\n"), None);
    }
}
