import { logger } from '@cuewise/shared';
import { Blocks } from 'lucide-react';
import type React from 'react';
import { useEffect, useState } from 'react';
import { isSyncSignedIn, useSyncStatus } from '../../hooks/useSyncSignedIn';
import type { NotionHost } from '../../notion/notion-host';
import { type NotionView, useNotionStore } from '../../stores/notion-store';
import { SelectControl, SettingRow } from './SettingControls';
import type { SettingsSection } from './SettingsSections';
import {
  NEEDS_ACCOUNT_HELP,
  SESSION_GONE_HELP,
  SIGN_IN_EXPIRED_HELP,
  SignInButton,
  signedOutHelp,
} from './SignInButton';
import type { SettingsSectionProps } from './settings-types';

export const INTEGRATIONS_SECTION_ID = 'integrations';
const LABEL = 'Notion';
const KEYWORDS = 'integrations notion connect table database tasks disconnect';
const BUTTON =
  'rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-surface-variant disabled:cursor-not-allowed disabled:opacity-50';

function helpFor(view: NotionView): string {
  switch (view.status) {
    case 'loading':
      return 'Checking your Notion connection…';
    case 'failed':
      return "Couldn't check your Notion connection.";
    case 'unavailable':
      return SESSION_GONE_HELP;
    case 'disconnected':
      return 'Show the tasks from one Notion table in Cuewise.';
    case 'connecting':
      return 'Finish connecting in the Notion window.';
    case 'picking':
      if (view.tables.length === 0) {
        return "No tables are shared with Cuewise. Reconnect and tick one in Notion's page picker.";
      }
      return view.truncated
        ? 'Choose the table to show. Only the first tables Notion returned are listed.'
        : 'Choose the table to show.';
    case 'connected':
      return `Connected to ${view.workspace ?? 'your workspace'} · ${view.tableName ?? 'a table'}`;
    case 'reauth':
      return 'Notion stopped accepting this connection. Reconnect to keep using it.';
  }
}

function settle(task: Promise<void>, action: string): void {
  task.catch((error: unknown) => logger.error(`Notion ${action} failed`, error));
}

const NotionSettings: React.FC<{
  host: NotionHost;
  filter: string;
  onOpenSection: (id: string) => void;
}> = ({ host, filter, onOpenSection }) => {
  const syncStatus = useSyncStatus();
  const signedIn = isSyncSignedIn(syncStatus);
  const view = useNotionStore((s) => s.view);
  const busy = useNotionStore((s) => s.busy);
  const [chosenId, setChosenId] = useState<string | null>(null);

  // A remount mid-action must not reload over it: a connect's consent window may still be open.
  useEffect(() => {
    if (signedIn && !useNotionStore.getState().busy) {
      settle(useNotionStore.getState().load(host), 'load');
    }
  }, [host, signedIn]);

  const { load, connect, cancelConnect, pick, disconnect, changeTable } = useNotionStore.getState();

  if (!signedIn) {
    return (
      <SettingRow
        label={LABEL}
        help={signedOutHelp(syncStatus)}
        keywords={KEYWORDS}
        filter={filter}
      >
        <SignInButton status={syncStatus} service={LABEL} onOpenSection={onOpenSection} />
      </SettingRow>
    );
  }

  const tables = view.status === 'picking' ? view.tables : [];
  const currentId = view.status === 'picking' ? view.currentId : null;
  const chosen =
    tables.find((table) => table.id === chosenId) ??
    tables.find((table) => table.id === currentId) ??
    tables[0];
  const disconnectButton = (
    <button
      type="button"
      className={BUTTON}
      disabled={busy}
      onClick={() => settle(disconnect(host), 'disconnect')}
    >
      Disconnect
    </button>
  );

  let controls: React.ReactNode = null;
  if (view.status === 'failed') {
    controls = (
      <button
        type="button"
        className={BUTTON}
        disabled={busy}
        onClick={() => settle(load(host), 'load')}
      >
        Retry
      </button>
    );
  } else if (view.status === 'disconnected') {
    controls = (
      <button
        type="button"
        className={BUTTON}
        disabled={busy}
        onClick={() => settle(connect(host), 'connect')}
      >
        Connect Notion
      </button>
    );
  } else if (view.status === 'connecting') {
    controls = (
      <div className="flex gap-2">
        <button type="button" className={BUTTON} disabled>
          Connecting…
        </button>
        {host.cancel !== undefined && (
          <button type="button" className={BUTTON} onClick={() => cancelConnect(host)}>
            Cancel
          </button>
        )}
      </div>
    );
  } else if (view.status === 'reauth') {
    controls = (
      <div className="flex gap-2">
        <button
          type="button"
          className={BUTTON}
          disabled={busy}
          onClick={() => settle(connect(host), 'connect')}
        >
          Reconnect
        </button>
        {disconnectButton}
      </div>
    );
  } else if (view.status === 'connected') {
    controls = (
      <div className="flex gap-2">
        <button
          type="button"
          className={BUTTON}
          disabled={busy}
          onClick={() => settle(changeTable(host), 'change table')}
        >
          Change table
        </button>
        {disconnectButton}
      </div>
    );
  } else if (view.status === 'picking') {
    controls = (
      <div className="flex flex-wrap items-center gap-2">
        {chosen === undefined ? (
          <button
            type="button"
            className={BUTTON}
            disabled={busy}
            onClick={() => settle(connect(host), 'connect')}
          >
            Reconnect
          </button>
        ) : (
          <>
            <SelectControl
              label="Notion table"
              value={chosen.id}
              options={tables.map((table) => ({ value: table.id, label: table.name }))}
              onChange={setChosenId}
            />
            <button
              type="button"
              className={BUTTON}
              disabled={busy}
              onClick={() => settle(pick(host, chosen), 'pick table')}
            >
              Use this table
            </button>
          </>
        )}
        {view.currentId !== null && (
          <button
            type="button"
            className={BUTTON}
            disabled={busy}
            onClick={() => settle(load(host), 'load')}
          >
            Cancel
          </button>
        )}
        {disconnectButton}
      </div>
    );
  }

  return (
    <SettingRow
      label={LABEL}
      help={helpFor(view)}
      keywords={KEYWORDS}
      filter={filter}
      stack={view.status === 'picking'}
    >
      {controls}
    </SettingRow>
  );
};

/** Built once per host, at startup: a section made per render would remount and reload each time. */
export function createNotionSettingsSection(host: NotionHost): SettingsSection {
  const Section: React.FC<SettingsSectionProps> = ({ filter, onOpenSection }) => (
    <NotionSettings host={host} filter={filter} onOpenSection={onOpenSection} />
  );
  return {
    id: INTEGRATIONS_SECTION_ID,
    label: 'Integrations',
    icon: Blocks,
    component: Section,
    get rows() {
      return [
        { label: LABEL, help: helpFor(useNotionStore.getState().view), keywords: KEYWORDS },
        { label: LABEL, help: `${NEEDS_ACCOUNT_HELP} ${SIGN_IN_EXPIRED_HELP}` },
      ];
    },
    terms: KEYWORDS,
  };
}
