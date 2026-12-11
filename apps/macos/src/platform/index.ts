import {
  logger,
  NotificationBlockedError,
  type Notifier,
  type NotifierPermission,
  type NotifyOptions,
  type SchedulerHost,
} from '@cuewise/shared';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

/**
 * Platform adapters for the Tauri build. Storage is `LocalStorageKeyValueStore`
 * (wired in main.tsx — the WKWebView has localStorage), notifications go through
 * the Rust core, and scheduling delegates to the Rust core so wakes fire while
 * the window is hidden.
 */

/** Web Notification API notifier — works inside the Tauri WKWebView. */
export class WebNotifier implements Notifier {
  async notify(opts: NotifyOptions): Promise<void> {
    // Only when already granted: WebKit rejects a permission request outside a user gesture.
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      throw new NotificationBlockedError();
    }
    new Notification(opts.title, { body: opts.body, tag: opts.id });
  }

  async clear(_id: string): Promise<void> {
    // Web notifications auto-dismiss; nothing to clear.
  }

  async permission(): Promise<NotifierPermission> {
    if (typeof Notification === 'undefined' || Notification.permission === 'default') {
      return 'unknown';
    }
    return Notification.permission;
  }
}

/**
 * Native macOS notifications through the Rust core (`src-tauri/src/notifications.rs`). They
 * fire while the window is hidden, and a newer one with the same id replaces the delivered one.
 * Permission is requested on first use.
 */
export class TauriNotifier implements Notifier {
  async notify(opts: NotifyOptions): Promise<void> {
    let permission = await this.permission();
    if (permission === 'unknown') {
      const granted = await invoke<boolean>('request_notification_permission');
      permission = granted ? 'granted' : 'denied';
    }
    if (permission !== 'granted') {
      throw new NotificationBlockedError();
    }
    await invoke('show_notification', { id: opts.id, title: opts.title, body: opts.body });
  }

  async clear(id: string): Promise<void> {
    await invoke('clear_notification', { id });
  }

  permission(): Promise<NotifierPermission> {
    return invoke<NotifierPermission>('notification_permission');
  }
}

/**
 * Scheduler backed by the Rust core (`src-tauri/src/scheduler.rs`). Timers live
 * in native code so they fire while the window is hidden, where the webview's
 * own `setTimeout`s would be throttled. On fire, Rust emits `scheduler://fire`
 * with the wake id; the JS host (main.tsx) looks up and delivers the reminder.
 *
 * Wakes are in-memory in the Rust process, so they don't survive an app restart
 * (`persistsAcrossRestarts = false`) — the reminder store re-arms pending ones
 * from storage on startup.
 */
export class TauriScheduler implements SchedulerHost {
  readonly deliversInBackground = true;
  readonly persistsAcrossRestarts = false;

  async scheduleAt(id: string, when: Date): Promise<void> {
    await invoke('schedule_wake', { id, whenMs: when.getTime() });
  }

  async cancel(id: string): Promise<void> {
    await invoke('cancel_wake', { id });
  }

  onFire(handler: (id: string) => void | Promise<void>): () => void {
    // `listen` resolves its unsubscribe fn asynchronously; hold it (or unlisten
    // immediately if disposed before it arrives) so onFire stays synchronous.
    let unlisten: (() => void) | null = null;
    let disposed = false;
    listen<string>('scheduler://fire', async (event) => {
      try {
        await handler(event.payload);
      } catch (error) {
        logger.error('Scheduler onFire handler failed', error);
      }
    })
      .then((fn) => {
        if (disposed) {
          fn();
        } else {
          unlisten = fn;
        }
      })
      .catch((error) => logger.error('Failed to subscribe to scheduler fires', error));
    return () => {
      disposed = true;
      if (unlisten) {
        unlisten();
      }
    };
  }
}
