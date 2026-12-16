import type { ResendNotice, ResendThreadAct } from '@cuewise/shared';
import type { ConsentWindow, IntegrationConnectApi } from '../integrations/connect-integration';

/** The Resend routes of the sync API client, declared structurally so this package stays off it. */
export interface ResendInboxApi extends IntegrationConnectApi {
  /** Null when Resend is not connected; rejects `provider_reauth_required` until a grant Resend refused is reconnected or disconnected. */
  listResendEmails(): Promise<ResendNotice[] | null>;
  actOnResendThread(request: ResendThreadAct): Promise<void>;
}

/** What a client supplies to connect Resend; only the consent window is platform-specific. */
export interface ResendInboxHost extends ConsentWindow {
  readonly api: ResendInboxApi;
}
