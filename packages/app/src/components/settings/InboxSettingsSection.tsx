import type { InboxCounts } from '@cuewise/shared';
import { Mail } from 'lucide-react';
import type React from 'react';
import type { GmailInboxHost } from '../../gmail/gmail-inbox-host';
import type { ResendInboxHost } from '../../resend/resend-inbox-host';
import { playInboxSound } from '../../utils/sounds';
import { GmailInboxRow, gmailSearchRow } from './GmailInboxRow';
import { RESEND_LABEL, ResendInboxRow, resendSearchRow } from './ResendInboxRow';
import { SelectControl, SettingDivider, SettingRow, Switch } from './SettingControls';
import type { SettingsSection } from './SettingsSections';
import type { SettingsSectionProps } from './settings-types';
import { INBOX_SOUND_OPTIONS, PlayButton } from './sound-controls';

export const INBOX_SECTION_ID = 'inbox';

const countsRow = {
  label: 'Count on the badge',
  help: 'New mail clears when you open the inbox. Unread mail stays until you read it.',
  keywords: 'unread new seen number dot toolbar icon',
};

const COUNT_OPTIONS: { value: InboxCounts; label: string }[] = [
  { value: 'new', label: 'New since I last looked' },
  { value: 'unread', label: 'All unread' },
];

const soundRow = {
  label: 'Sound for new mail',
  help: 'Plays when a new-email notification appears.',
  keywords: 'sound chime audio alert',
};

const holdRow = {
  label: 'Hold new mail during focus sessions',
  help: 'Notifications and the sound wait until your Pomodoro work session ends.',
  keywords: 'focus pomodoro quiet do not disturb mute',
};

/** The inboxes this client can offer; a provider left out is not shown. */
export interface InboxSettingsHosts {
  gmail?: GmailInboxHost;
  resend?: ResendInboxHost;
}

/** Built once per client, at startup: a section made per render would remount and reload each time. */
export function createInboxSettingsSection(hosts: InboxSettingsHosts): SettingsSection {
  const Section: React.FC<SettingsSectionProps> = ({ s, set, filter, onOpenSection }) => (
    <>
      {hosts.gmail !== undefined && <GmailInboxRow host={hosts.gmail} filter={filter} />}
      {hosts.gmail !== undefined && hosts.resend !== undefined && <SettingDivider />}
      {hosts.resend !== undefined && (
        <ResendInboxRow host={hosts.resend} filter={filter} onOpenSection={onOpenSection} />
      )}
      <SettingDivider />
      <SettingRow {...countsRow} filter={filter}>
        <SelectControl
          label={countsRow.label}
          value={s.inboxCounts}
          options={COUNT_OPTIONS}
          onChange={(inboxCounts) => set({ inboxCounts })}
        />
      </SettingRow>
      <SettingRow {...soundRow} filter={filter}>
        <div className="flex items-center gap-2">
          <SelectControl
            label="Sound for new mail"
            value={s.inboxSound}
            options={INBOX_SOUND_OPTIONS}
            className="w-[130px]"
            onChange={(inboxSound) => set({ inboxSound })}
          />
          <PlayButton sound={s.inboxSound} onPlay={() => playInboxSound(s.inboxSound)} />
        </div>
      </SettingRow>
      <SettingRow {...holdRow} filter={filter}>
        <Switch
          label={holdRow.label}
          checked={s.inboxHoldDuringFocus}
          onChange={(checked) => set({ inboxHoldDuringFocus: checked })}
        />
      </SettingRow>
    </>
  );
  return {
    id: INBOX_SECTION_ID,
    label: 'Inbox',
    icon: Mail,
    component: Section,
    accountServices: hosts.resend ? [RESEND_LABEL] : [],
    rows: [
      ...(hosts.gmail ? [gmailSearchRow] : []),
      ...(hosts.resend ? [resendSearchRow] : []),
      countsRow,
      soundRow,
      holdRow,
    ],
    terms:
      'inbox email mail notifications new emails gmail google resend api key received sound chime focus pomodoro',
  };
}
