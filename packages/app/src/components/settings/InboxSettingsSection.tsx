import { Mail } from 'lucide-react';
import type React from 'react';
import type { ResendInboxApi } from '../../resend/resend-inbox-host';
import { ResendInboxRow } from './ResendInboxRow';
import type { SettingsSection } from './SettingsSections';
import type { SettingsSectionProps } from './settings-types';

export const INBOX_SECTION_ID = 'inbox';

/** The inboxes this client can offer; a provider left out is not shown. */
export interface InboxSettingsHosts {
  resend?: ResendInboxApi;
}

/** Built once per client, at startup: a section made per render would remount and reload each time. */
export function createInboxSettingsSection(hosts: InboxSettingsHosts): SettingsSection {
  const Section: React.FC<SettingsSectionProps> = ({ filter }) => (
    <>{hosts.resend !== undefined && <ResendInboxRow api={hosts.resend} filter={filter} />}</>
  );
  return {
    id: INBOX_SECTION_ID,
    label: 'Inbox',
    icon: Mail,
    component: Section,
    terms: 'inbox email mail notifications new emails resend api key received',
  };
}
