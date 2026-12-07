import {
  createGmailInboxHost,
  createGmailInboxSource,
  createResendInboxSource,
  type InboxSettingsHosts,
  isGmailInboxEnabled,
} from '@cuewise/app/toolbar-overview';
import type { InboxSource } from '@cuewise/shared';
import { createChromeConsentWindow } from '../oauth/chrome-consent-window';
import { createExtensionApiClient } from '../sync/extension-api-client';
import { createChromeGmailAuth, hasGoogleOAuthClient } from './chrome-gmail-auth';

/** Resend goes through the Cuewise API, so it needs sync; Gmail is read from this device. */
export function extensionInboxHosts(
  syncApiBaseUrl: string | undefined = import.meta.env.VITE_SYNC_API_BASE_URL
): InboxSettingsHosts {
  const hosts: InboxSettingsHosts = {};
  if (syncApiBaseUrl) {
    hosts.resend = {
      api: createExtensionApiClient(syncApiBaseUrl),
      ...createChromeConsentWindow('resend', 'Resend'),
    };
  }
  if (isGmailInboxEnabled() && hasGoogleOAuthClient()) {
    hosts.gmail = createGmailInboxHost({ auth: createChromeGmailAuth() });
  }
  return hosts;
}

export function extensionInboxSources(
  hosts: InboxSettingsHosts = extensionInboxHosts()
): InboxSource[] {
  return [
    ...(hosts.gmail === undefined ? [] : [createGmailInboxSource(hosts.gmail)]),
    ...(hosts.resend === undefined ? [] : [createResendInboxSource(hosts.resend.api)]),
  ];
}
