import { describeThrown, logger } from '@cuewise/shared';
import type { PairingApprovalResult, PendingPairing } from '@cuewise/sync-engine';
import { Loader2 } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { useToastStore } from '../../stores/toast-store';
import { useSyncController } from '../../sync/sync-controller';
import { formatSas, POLL_INTERVAL_MS } from './PairingPanel';

const COMPARE_CODES = 'Compare codes';
const CONFIRM_PROMPT = 'Do the codes match?';
const APPROVE = 'Approve';
const DENY = 'Deny';
const TAMPERED_MESSAGE = "Pairing blocked: the request didn't verify. Try again on the new device.";
const APPROVE_FAILED = "Couldn't approve this device — try again.";
const DENY_FAILED = "Couldn't decline — try again.";

/** What one card shows for the one request it was handed. */
type CardState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'waiting' }
  | { readonly kind: 'confirm'; readonly sas: string };

const IDLE: CardState = { kind: 'idle' };
const WAITING: CardState = { kind: 'waiting' };

function logPollFailure(error: unknown): void {
  logger.error(`Cloud sync pairing approval poll failed: ${describeThrown(error)}`, error);
}

function logActionFailure(error: unknown): void {
  logger.error(`Cloud sync pairing action failed: ${describeThrown(error)}`, error);
}

interface PairingRequestCardProps {
  /** Must come from a GATED listPairingRequests() poll — commitPairing has no active/dk guard. */
  request: PendingPairing;
  /** The request left the list — approved, denied, or commitPairing answered null. */
  onResolved: (id: string) => void;
}

/**
 * The approver's half of ENG-50 pairing (packages/app/src/components/settings/SyncSettingsSection.tsx
 * polls listPairingRequests and renders one of these for the first pending request): Compare codes
 * -> wait for the other device -> confirm digits -> Approve/Deny.
 */
export const PairingRequestCard: React.FC<PairingRequestCardProps> = ({ request, onResolved }) => {
  const controller = useSyncController();
  const [state, setState] = useState<CardState>(IDLE);
  const [busy, setBusy] = useState(false);
  // Read through a ref, so a parent re-render's new closure cannot restart the poll interval.
  const onResolvedRef = useRef(onResolved);
  // The latest row the section's list poll fetched. pollApproval reads it so the engine reuses this
  // reveal instead of re-listing the account — one poll stream against the shared bucket, not two.
  const requestRef = useRef(request);
  // Set only while waiting, so a revealed row is read the moment the list poll lands it.
  const pollRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    onResolvedRef.current = onResolved;
  }, [onResolved]);

  useEffect(() => {
    requestRef.current = request;
    if (request.requesterPublicKey !== null) {
      pollRef.current?.().catch(logPollFailure);
    }
  }, [request]);

  // Live only while waiting and not busy — cleared on confirm, approve/deny, removal, or unmount,
  // same overlap guard as PairingPanel's poll.
  useEffect(() => {
    if (controller === null || state.kind !== 'waiting' || busy) {
      return undefined;
    }
    let cancelled = false;
    let polling = false;
    const poll = async () => {
      if (polling) {
        return;
      }
      polling = true;
      let result: PairingApprovalResult;
      try {
        result = await controller.pollApproval(request.id, requestRef.current);
      } catch (error) {
        // Contracted never to reject; a host that breaks that is treated like a transport fault.
        logger.error(`Cloud sync pairing approval poll failed: ${describeThrown(error)}`, error);
        result = { kind: 'error' };
      } finally {
        polling = false;
      }
      if (cancelled) {
        return;
      }
      if (result.kind === 'confirm') {
        setState({ kind: 'confirm', sas: result.sas });
        return;
      }
      if (result.kind === 'failed') {
        if (result.reason === 'tampered') {
          useToastStore.getState().error(TAMPERED_MESSAGE);
        }
        onResolvedRef.current(request.id);
      }
      // waiting/error: stay put — the next tick retries.
    };
    pollRef.current = poll;
    const timer = setInterval(() => {
      poll().catch(logPollFailure);
    }, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      pollRef.current = null;
      clearInterval(timer);
    };
  }, [controller, state.kind, busy, request.id]);

  if (controller === null) {
    return null;
  }

  const handleCompareCodes = async () => {
    setBusy(true);
    let result: { pending: true } | null;
    try {
      result = await controller.commitPairing(request.id);
    } catch (error) {
      // Contracted never to reject; a host that breaks that ends the request like any other fault.
      logger.error(`Cloud sync pairing commit failed: ${describeThrown(error)}`, error);
      result = null;
    }
    if (result === null) {
      onResolved(request.id);
      return;
    }
    setState(WAITING);
    setBusy(false);
  };

  const handleApprove = async () => {
    setBusy(true);
    let approved = false;
    try {
      approved = await controller.approvePairing(request.id);
    } catch (error) {
      logger.error(`Cloud sync pairing approve failed: ${describeThrown(error)}`, error);
    }
    if (!approved) {
      useToastStore.getState().error(APPROVE_FAILED);
      setBusy(false);
      return;
    }
    onResolved(request.id);
  };

  const handleDeny = async () => {
    setBusy(true);
    try {
      await controller.denyPairing(request.id);
    } catch (error) {
      logger.error(`Cloud sync pairing deny failed: ${describeThrown(error)}`, error);
      useToastStore.getState().error(DENY_FAILED);
      setBusy(false);
      return;
    }
    onResolved(request.id);
  };

  const primary =
    state.kind === 'idle'
      ? { label: COMPARE_CODES, onClick: handleCompareCodes }
      : state.kind === 'confirm'
        ? { label: APPROVE, onClick: handleApprove }
        : null;

  return (
    <div
      data-testid="pairing-request-card"
      className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3"
    >
      <p className="text-sm text-primary">
        <strong className="font-medium">{request.deviceName}</strong> wants to join your sync
      </p>
      {state.kind === 'waiting' && (
        <p
          data-testid="pairing-request-waiting"
          className="flex items-center gap-1.5 text-xs text-tertiary"
        >
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          {`Waiting for ${request.deviceName} to confirm…`}
        </p>
      )}
      {state.kind === 'confirm' && (
        <div className="flex flex-col gap-1">
          <p
            data-testid="pairing-request-sas"
            className="font-mono text-2xl font-semibold tracking-widest text-primary"
          >
            {formatSas(state.sas)}
          </p>
          <p className="text-xs text-tertiary">{CONFIRM_PROMPT}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {primary !== null && (
          <button
            type="button"
            onClick={() => {
              primary.onClick().catch(logActionFailure);
            }}
            disabled={busy}
            className="rounded-lg bg-primary-fill px-3 py-2 text-xs font-medium text-on-primary-fill transition-colors hover:bg-primary-fill-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {primary.label}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            handleDeny().catch(logActionFailure);
          }}
          disabled={busy}
          className="rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-primary transition-colors hover:bg-surface-variant disabled:cursor-not-allowed disabled:opacity-50"
        >
          {DENY}
        </button>
      </div>
    </div>
  );
};
