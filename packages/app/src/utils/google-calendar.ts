import { type CalendarEvent, getTodayDateString, logger } from '@cuewise/shared';
import { z } from 'zod/mini';
import { isGmailConnected } from '../gmail/gmail-inbox-host';

// Read-only Google Calendar access via chrome.identity. All client-side: the
// extension talks to Google directly, no Cuewise backend ever sees the data.
//
// The `identity` permission and the Google API hosts are *optional* — declared
// in the manifest but granted only when the user clicks Connect (see
// connectCalendar), and released on disconnect. A user who never enables the
// calendar carries no Google-related permissions. The manifest `oauth2` block (a
// Chrome-Extension OAuth client id + the calendar.readonly scope) is static
// config, not a grant.

const CALENDAR_READONLY_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';
const CALENDAR_API = 'https://www.googleapis.com/calendar/v3';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const REQUEST_TIMEOUT_MS = 15_000;

// Thrown when the user cancels the optional-permission prompt or the Google
// consent screen — a deliberate "no", not a failure, so the store can quietly
// return to the disconnected state instead of showing a scary error.
export class CalendarConsentError extends Error {}

// Chrome's getAuthToken phrasing for a user-cancelled interactive consent.
// Deliberately narrow: broad tokens like "not granted"/"rejected" also match
// genuine faults ("Calendar permission not granted", "OAuth2 not granted or
// revoked") that must surface as errors, not be silently swallowed.
function isConsentDeclined(message: string | undefined): boolean {
  if (!message) {
    return false;
  }
  return /did not approve|access_denied|user (?:canceled|cancelled|denied)/i.test(message);
}

// The optional permissions the calendar needs: requested together on Connect and
// handed back on disconnect. Origins cover the Calendar API and token revoke.
const CALENDAR_PERMISSIONS: chrome.permissions.Permissions = {
  permissions: ['identity'],
  origins: ['https://www.googleapis.com/*', 'https://oauth2.googleapis.com/*'],
};

// Google's standard event colorId → hex, used for the strip accent bar.
const EVENT_COLORS: Record<string, string> = {
  '1': '#7986cb',
  '2': '#33b679',
  '3': '#8e24aa',
  '4': '#e67c73',
  '5': '#f6bf26',
  '6': '#f4511e',
  '7': '#039be5',
  '8': '#616161',
  '9': '#3f51b5',
  '10': '#0b8043',
  '11': '#d50000',
};

/**
 * Only what the mapping below reads, and everything optional but `id` — Google adds fields
 * constantly and a strict shape would reject a whole day's agenda over one it grew. This
 * replaced a bare `as` cast: an item that does not even have an id used to reach `mapEvent`.
 */
const googleEventSchema = z.looseObject({
  id: z.string(),
  summary: z.optional(z.string()),
  htmlLink: z.optional(z.string()),
  colorId: z.optional(z.string()),
  status: z.optional(z.string()),
  attendees: z.optional(
    z.array(
      z.looseObject({
        self: z.optional(z.boolean()),
        responseStatus: z.optional(z.string()),
      })
    )
  ),
  start: z.optional(
    z.looseObject({ dateTime: z.optional(z.string()), date: z.optional(z.string()) })
  ),
  end: z.optional(
    z.looseObject({ dateTime: z.optional(z.string()), date: z.optional(z.string()) })
  ),
});

// The list is validated per item, so one entry Google returns in a shape we cannot read
// costs that row rather than the whole day's agenda — which is what the note above claims.
const googleEventListSchema = z.looseObject({ items: z.optional(z.array(z.unknown())) });

type GoogleEvent = z.infer<typeof googleEventSchema>;

// Hide events that shouldn't count toward "today" — a cancelled instance, or a
// meeting the signed-in user explicitly declined — so the strip reflects the
// agenda the user actually intends to keep.
function isDismissed(item: GoogleEvent): boolean {
  if (item.status === 'cancelled') {
    return true;
  }
  const self = item.attendees?.find((attendee) => attendee.self === true);
  return self?.responseStatus === 'declined';
}

export function isCalendarAvailable(): boolean {
  // Provisioned (manifest has an OAuth client id) and running in the installed
  // extension, where chrome.permissions exists. Deliberately does NOT check
  // chrome.identity: that API only appears once the user grants the optional
  // permission, yet the feature must be offered (the Connect button) before
  // then. In the Vite dev server `chrome` is absent, so this is false and
  // Connect reports the calendar is unavailable (no events are fabricated).
  if (
    typeof chrome === 'undefined' ||
    !chrome.permissions?.request ||
    !chrome.runtime?.getManifest
  ) {
    return false;
  }
  const oauth2 = chrome.runtime.getManifest().oauth2 as { client_id?: string } | undefined;
  return Boolean(oauth2?.client_id);
}

// Whether to surface the calendar companion in the UI at all. Production keys off
// isCalendarAvailable() (a provisioned manifest client id) — a build without one
// hides the companion entirely so users never reach a dead "not set up" path. The
// dev server, where isCalendarAvailable() is always false (no chrome.*), keys off
// an explicit VITE_CALENDAR_PREVIEW opt-in, so dev mirrors the shipped build
// unless you ask to preview the layout (Connect is still unavailable there).
export function isCalendarFeatureEnabled(): boolean {
  return import.meta.env.DEV
    ? import.meta.env.VITE_CALENDAR_PREVIEW === 'true'
    : isCalendarAvailable();
}

function getToken(interactive: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!chrome.identity?.getAuthToken) {
      reject(new Error('Calendar permission not granted'));
      return;
    }
    // @types/chrome types the callback arg as a string; Chrome docs describe a GetAuthTokenResult.
    chrome.identity.getAuthToken(
      { interactive, scopes: [CALENDAR_READONLY_SCOPE] },
      (result: string | chrome.identity.GetAuthTokenResult | undefined) => {
        const token = typeof result === 'string' ? result : result?.token;
        if (chrome.runtime.lastError || !token) {
          reject(new Error(chrome.runtime.lastError?.message ?? 'No auth token'));
          return;
        }
        resolve(token);
      }
    );
  });
}

// Returns null for malformed rows (missing or mixed start/end) so callers can
// drop them rather than emit an event with empty/half-typed times. A timed event
// has dateTime on both ends; an all-day event has date on both.
function mapEvent(item: GoogleEvent): CalendarEvent | null {
  const base = {
    id: item.id,
    title: item.summary ?? '(no title)',
    color: item.colorId ? EVENT_COLORS[item.colorId] : undefined,
    htmlLink: item.htmlLink,
  };
  if (item.start?.dateTime && item.end?.dateTime) {
    return { ...base, allDay: false, start: item.start.dateTime, end: item.end.dateTime };
  }
  if (item.start?.date && item.end?.date) {
    return { ...base, allDay: true, startDate: item.start.date, endDate: item.end.date };
  }
  return null;
}

// Request the optional permissions. Must be called from a user gesture (the
// Connect button) or Chrome rejects it. Resolves false if the user declines.
function requestCalendarPermission(): Promise<boolean> {
  return new Promise((resolve, reject) => {
    chrome.permissions.request(CALENDAR_PERMISSIONS, (granted) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(Boolean(granted));
    });
  });
}

// Grant the optional permissions, then run interactive Google consent. Throws
// CalendarConsentError when the user cancels either step (so the store can treat
// it as a cancellation, not a failure) and a generic Error on real faults.
// Prompts the first time; refreshes afterward are silent.
export async function connectCalendar(): Promise<void> {
  const granted = await requestCalendarPermission();
  if (!granted) {
    throw new CalendarConsentError('Calendar permission was not granted');
  }
  try {
    await getToken(true);
  } catch (error) {
    const message = error instanceof Error ? error.message : undefined;
    if (isConsentDeclined(message)) {
      throw new CalendarConsentError('Calendar consent was declined');
    }
    throw error;
  }
}

// Evict a cached token so the next getToken() mints a fresh one — used after a
// 401 and on disconnect.
function removeCachedToken(token: string): Promise<void> {
  return new Promise((resolve) => {
    if (!chrome.identity?.removeCachedAuthToken) {
      resolve();
      return;
    }
    chrome.identity.removeCachedAuthToken({ token }, () => resolve());
  });
}

export async function fetchTodayEvents(): Promise<CalendarEvent[]> {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const params = new URLSearchParams({
    timeMin: startOfDay.toISOString(),
    timeMax: endOfDay.toISOString(),
    // Resolve all-day boundaries in the browser's zone (not the calendar's), so
    // the window lines up with the user's local day.
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '25',
  });
  const url = `${CALENDAR_API}/calendars/primary/events?${params}`;
  // Time-box the request: a hung connection would otherwise leave the store's
  // isLoading stuck true forever, which also blocks the visibility auto-refresh.
  const get = (authToken: string) =>
    fetch(url, {
      headers: { Authorization: `Bearer ${authToken}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

  let token = await getToken(false);
  let response = await get(token);
  // Chrome can hand back a stale cached token (401); evict it and retry once
  // with a freshly minted one before surfacing the failure.
  if (response.status === 401) {
    await removeCachedToken(token);
    token = await getToken(false);
    response = await get(token);
  }
  if (!response.ok) {
    throw new Error(`Calendar API: ${response.status} ${response.statusText}`);
  }
  // An unreadable list is an empty agenda, not a crash: the strip is ambient, and a
  // Google response we cannot parse should not take the new tab down with it.
  const parsed = googleEventListSchema.safeParse(await response.json());
  if (!parsed.success) {
    logger.warn('Calendar response did not match the expected shape', {
      paths: parsed.error.issues.map((issue) => issue.path.join('.')).slice(0, 5),
    });
    return [];
  }
  const readable: GoogleEvent[] = [];
  let dropped = 0;
  for (const item of parsed.data.items ?? []) {
    const event = googleEventSchema.safeParse(item);
    if (event.success) {
      readable.push(item as GoogleEvent);
    } else {
      dropped += 1;
    }
  }
  if (dropped > 0) {
    logger.warn('Skipped calendar entries in an unexpected shape', { dropped });
  }
  const data = { items: readable };
  // Defense in depth for the all-day window: even with timeZone set, an adjacent
  // day's banner can slip in across the exclusive timeMax boundary. Keep an
  // all-day event only when today falls in its [start, end) date range (end is
  // exclusive); timed events already sit inside the requested instant window.
  const today = getTodayDateString();
  const withinToday = (event: CalendarEvent): boolean => {
    if (!event.allDay) {
      return true;
    }
    return event.startDate <= today && today < event.endDate;
  };
  return (data.items ?? [])
    .filter((item) => !isDismissed(item))
    .map(mapEvent)
    .filter((event): event is CalendarEvent => event !== null)
    .filter(withinToday);
}

// Hand the optional permissions back so a disconnected user keeps no
// Google-related grant. Best-effort: never blocks the local disconnect.
function removeCalendarPermission(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.permissions?.remove) {
      resolve();
      return;
    }
    chrome.permissions.remove(CALENDAR_PERMISSIONS, () => resolve());
  });
}

// Revoke the token, drop the cached one, then release the optional permissions so
// disconnect is a clean reset back to a no-Google-access state.
export async function disconnectCalendar(): Promise<void> {
  const keepGrant = await isGmailConnected().catch(() => false);
  try {
    const token = await getToken(false).catch(() => null);
    if (token) {
      await removeCachedToken(token);
    }
    // Gmail reads through the same Google grant and identity permission.
    if (token && !keepGrant) {
      await fetch(`${REVOKE_URL}?token=${encodeURIComponent(token)}`, { method: 'POST' }).catch(
        () => {}
      );
    }
  } catch (error) {
    logger.warn('Calendar disconnect cleanup failed', { error });
  }
  if (!keepGrant) {
    await removeCalendarPermission();
  }
}
