import type {
  PairingCommitment,
  PairingNonceB64,
  PairingPublicKeyB64,
  PeerWrappedEnvelope,
} from '@cuewise/crypto';
import type {
  AppliedRecord,
  ExchangeTokenRequest,
  KeyEnvelopeExport,
  KeyEnvelopeRecord,
  PushRecord,
  PushResponse,
  SyncRecord,
  SyncSession,
} from '@cuewise/shared';

export type {
  AppliedRecord,
  ExchangeTokenRequest,
  KeyEnvelopeExport,
  KeyEnvelopeRecord,
  PushRecord,
  PushResponse,
  SyncRecord,
  SyncSession,
};

export interface ProblemBody {
  type: string;
  title: string;
  status: number;
  code: string;
  detail?: string;
  retryAfter?: number;
  errors?: Array<{ index?: number; pointer?: string; detail: string }>;
}

export interface PairingCreated {
  id: string;
  expiresAt: number;
}

export interface PairingForRequester {
  id: string;
  approverPublicKey: PairingPublicKeyB64 | null;
  envelope: PeerWrappedEnvelope | null;
  expiresAt: number;
}

export interface PendingPairing {
  id: string;
  deviceName: string;
  requesterCommitment: PairingCommitment;
  // Both null until the requester reveals, which the server refuses before an approver has committed.
  requesterPublicKey: PairingPublicKeyB64 | null;
  requesterNonce: PairingNonceB64 | null;
  createdAt: number;
}

/** A new-mail notice from the operator's Resend inbox; `url` opens it in the Resend dashboard. */
export interface InboxEmailNotice {
  id: string;
  sender: string;
  subject: string;
  receivedAt: number;
  url: string;
}
