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
import {
  isPermissionGranted,
  onAction,
  requestPermission,
  sendNotification,
} from '@tauri-apps/plugin-notification';

/**
 * Platform adapters for the Tauri build. Storage is `LocalStorageKeyValueStore`
 * (wired in main.tsx — the WKWebView has localStorage), notifications go through
 * the Tauri plugin, and scheduling delegates to the Rust core so wakes fire while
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

// The plugin reports a click by number; only the last this many sent can be matched to their id.
const CLICKABLE_KEPT = 100;
// Numbers start anywhere in the plugin's i32 range, so a reloaded webview cannot match a click on a
// notification sent before the reload to a new one.
const firstNumber = (): number => 1 + Math.floor(Math.random() * 2 ** 30);

/**
 * Native OS notifications via the Tauri notification plugin — these fire even
 * when the window is hidden, which the extension's tab-scoped web notifications
 * cannot. Permission is requested lazily on first use (a native prompt, not the
 * gesture-restricted web API).
 */
export class TauriNotifier implements Notifier {
  private nextNumber = firstNumber();
  private readonly clickable = new Map<number, string>();

  async notify(opts: NotifyOptions): Promise<void> {
    let granted = await isPermissionGranted();
    if (!granted) {
      granted = (await requestPermission()) === 'granted';
    }
    if (!granted) {
      throw new NotificationBlockedError();
    }
    const number = this.nextNumber++;
    this.clickable.set(number, opts.id);
    if (this.clickable.size > CLICKABLE_KEPT) {
      this.clickable.delete(this.clickable.keys().next().value as number);
    }
    sendNotification({ id: number, title: opts.title, body: opts.body });
  }

  /** Only notifications sent after the listener is registered report their clicks. */
  async listenForClicks(handler: (id: string) => void | Promise<void>): Promise<() => void> {
    const listener = await onAction(async (event) => {
      if (event.actionId !== 'tap') {
        return;
      }
      const number = event.notification?.id;
      const id = number === undefined ? undefined : this.clickable.get(number);
      if (number === undefined || id === undefined) {
        logger.debug('A notification click matched no notification still kept', { number });
        return;
      }
      this.clickable.delete(number);
      try {
        await handler(id);
      } catch (error) {
        logger.error('Notification click handler failed', { id, error });
      }
    });
    return () => {
      listener.unregister().catch((error: unknown) => {
        logger.warn('Could not stop listening for notification clicks', { error });
      });
    };
  }

  async clear(_id: string): Promise<void> {
    // The plugin exposes no programmatic clear for delivered notifications.
  }

  // Never 'denied': the desktop plugin hard-codes granted, so an OS-level denial is invisible
  // here, and a false could as well mean unasked.
  async permission(): Promise<NotifierPermission> {
    return (await isPermissionGranted()) ? 'granted' : 'unknown';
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
