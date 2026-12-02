import {
  logger,
  type NotifierHost,
  type NotifierPermission,
  type NotifyOptions,
} from '@cuewise/shared';

const ICON_PATH = 'icons/icon-128.png';

// Firefox notifications have no buttons and ignore requireInteraction; a click opens Cuewise instead.
function supportsActionButtons(): boolean {
  return !chrome.runtime.getURL('').startsWith('moz-extension:');
}

/** Notifier backed by chrome.notifications (selected only where the API exists). */
export class ChromeNotifier implements NotifierHost {
  async notify(opts: NotifyOptions): Promise<void> {
    const options: chrome.notifications.NotificationCreateOptions = {
      type: 'basic',
      iconUrl: chrome.runtime.getURL(ICON_PATH),
      title: opts.title,
      message: opts.body,
      priority: 2,
    };
    if (supportsActionButtons()) {
      if (opts.requireInteraction !== undefined) {
        options.requireInteraction = opts.requireInteraction;
      }
      if (opts.actions && opts.actions.length > 0) {
        options.buttons = opts.actions.map((title) => ({ title }));
      }
    }
    await chrome.notifications.create(opts.id, options);
  }

  async clear(id: string): Promise<void> {
    await chrome.notifications.clear(id);
  }

  async permission(): Promise<NotifierPermission> {
    // Firefox has no getPermissionLevel: the manifest's notifications permission is granted at install.
    if (typeof chrome.notifications.getPermissionLevel !== 'function') {
      return 'granted';
    }
    return chrome.notifications.getPermissionLevel();
  }

  onClick(handler: (id: string) => void | Promise<void>): () => void {
    const listener = async (id: string) => {
      try {
        await handler(id);
      } catch (error) {
        logger.error('Notifier onClick handler failed', error);
      }
    };
    chrome.notifications.onClicked.addListener(listener);
    return () => {
      chrome.notifications.onClicked.removeListener(listener);
    };
  }

  onAction(handler: (id: string, actionIndex: number) => void | Promise<void>): () => void {
    if (!supportsActionButtons()) {
      return () => {};
    }
    const listener = async (id: string, buttonIndex: number) => {
      try {
        await handler(id, buttonIndex);
      } catch (error) {
        logger.error('Notifier onAction handler failed', error);
      }
    };
    chrome.notifications.onButtonClicked.addListener(listener);
    return () => {
      chrome.notifications.onButtonClicked.removeListener(listener);
    };
  }
}
