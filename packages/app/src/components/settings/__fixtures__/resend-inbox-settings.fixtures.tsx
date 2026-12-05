import { defaultSettings } from '@cuewise/test-utils';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import type {
  ResendConnectResult,
  ResendInboxHost,
  ResendInboxStatus,
} from '../../../resend/resend-inbox-host';
import { createResendInboxSettingsSection } from '../ResendInboxSettingsSection';

export function fakeResendInboxHost(
  status: ResendInboxStatus = 'disconnected',
  connectResult: ResendConnectResult = 'connected'
) {
  return {
    status: vi.fn<ResendInboxHost['status']>(async () => status),
    connect: vi.fn<ResendInboxHost['connect']>(async () => connectResult),
    disconnect: vi.fn<ResendInboxHost['disconnect']>(async () => {}),
  };
}

export function renderResendInboxSection(host: ResendInboxHost) {
  const Section = createResendInboxSettingsSection(host).component;
  return render(
    <Section
      s={defaultSettings}
      set={vi.fn()}
      filter=""
      onReset={vi.fn()}
      onOpenSoundsPanel={vi.fn()}
    />
  );
}
