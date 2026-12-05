export type ResendInboxStatus = 'disconnected' | 'connected' | 'rejected';

export type ResendConnectResult = 'connected' | 'invalid_key' | 'unreachable' | 'permission_denied';

/** Where a host keeps the user's Resend key and checks it; the key never leaves the device. */
export interface ResendInboxHost {
  status(): Promise<ResendInboxStatus>;
  /** Asks for any browser permission first, so call it straight from the click. */
  connect(apiKey: string): Promise<ResendConnectResult>;
  disconnect(): Promise<void>;
}
