// Each sets `name` so a log line can tell them apart; `extends Error {}` alone reports "Error".
/** The user's grant is unusable: revoked, expired, or never valid. */
export class ProviderAuthError extends Error {
  override readonly name: string = 'ProviderAuthError';
}

/** Our client id, secret or request shape is wrong. Loud: no action by the user can fix it. */
export class ProviderConfigError extends Error {
  override readonly name: string = 'ProviderConfigError';
}

/** The provider is down, rate-limiting, unreadable, or the row changed under a write. Retryable. */
export class ProviderUnavailableError extends Error {
  override readonly name: string = 'ProviderUnavailableError';
  /** The provider's status, or 200 for a readable answer we could not use; null for a transport fault. */
  readonly status: number | null;
  /** Seconds from the response's Retry-After, clamped; null unless a positive integer. */
  readonly retryAfter: number | null;

  constructor(
    message: string,
    details: { status?: number | null; retryAfter?: number | null } = {}
  ) {
    super(message);
    this.status = details.status ?? null;
    this.retryAfter = details.retryAfter ?? null;
  }
}

// Clamped so an upstream value can never tell the client to back off for days.
const MAX_RETRY_AFTER_SECONDS = 3600;

export function retryAfterOf(response: Response): number | null {
  const seconds = Number(response.headers.get('Retry-After'));
  if (!Number.isInteger(seconds) || seconds <= 0) {
    return null;
  }
  return Math.min(seconds, MAX_RETRY_AFTER_SECONDS);
}
