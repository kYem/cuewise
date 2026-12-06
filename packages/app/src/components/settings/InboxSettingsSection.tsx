import { Mail } from 'lucide-react';
import type React from 'react';
import type { GmailInboxHost } from '../../gmail/gmail-inbox-host';
import type { ResendInboxApi } from '../../resend/resend-inbox-host';
import { GmailInboxRow, gmailSearchRow } from './GmailInboxRow';
import { ResendInboxRow, resendSearchRow } from './ResendInboxRow';
import { SettingDivider } from './SettingControls';
import type { SettingsSection } from './SettingsSections';
import type { SettingsSectionProps } from './settings-types';

export const INBOX_SECTION_ID = 'inbox';

/** The inboxes this client can offer; a provider left out is not shown. */
export interface InboxSettingsHosts {
  gmail?: GmailInboxHost;
  resend?: ResendInboxApi;
}

/** Built once per client, at startup: a section made per render would remount and reload each time. */
export function createInboxSettingsSection(hosts: InboxSettingsHosts): SettingsSection {
  const Section: React.FC<SettingsSectionProps> = ({ filter }) => (
    <>
      {hosts.gmail !== undefined && <GmailInboxRow host={hosts.gmail} filter={filter} />}
      {hosts.gmail !== undefined && hosts.resend !== undefined && <SettingDivider />}
      {hosts.resend !== undefined && <ResendInboxRow api={hosts.resend} filter={filter} />}
    </>
  );
  return {
    id: INBOX_SECTION_ID,
    label: 'Inbox',
    icon: Mail,
    component: Section,
    rows: [...(hosts.gmail ? [gmailSearchRow] : []), ...(hosts.resend ? [resendSearchRow] : [])],
    terms: 'inbox email mail notifications new emails gmail google resend api key received',
  };
}
