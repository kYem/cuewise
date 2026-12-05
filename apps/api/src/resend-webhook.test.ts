import { describe, expect, it } from 'vitest';
import {
  inboxEvent,
  receivedEvent,
  svixSignature,
  WEBHOOK_SECRET,
} from './__fixtures__/resend.fixtures';
import { receivedEmail, verifyResendSignature, WEBHOOK_TOLERANCE_MS } from './resend-webhook';

const NOW = Date.parse('2026-12-05T01:00:00.000Z');
const TIMESTAMP = String(NOW / 1000);
const BODY = '{"type":"email.received"}';

async function headers(overrides: { timestamp?: string; signature?: string } = {}) {
  const timestamp = overrides.timestamp ?? TIMESTAMP;
  return {
    id: 'msg_1',
    timestamp,
    signature:
      overrides.signature ?? (await svixSignature(WEBHOOK_SECRET, 'msg_1', timestamp, BODY)),
  };
}

describe('verifyResendSignature', () => {
  it('accepts a delivery signed with the endpoint secret', async () => {
    expect(await verifyResendSignature(WEBHOOK_SECRET, await headers(), BODY, NOW)).toBe(true);
  });

  it('rejects a body changed after signing', async () => {
    expect(await verifyResendSignature(WEBHOOK_SECRET, await headers(), `${BODY} `, NOW)).toBe(
      false
    );
  });

  it('rejects a signature made with another secret', async () => {
    const signature = await svixSignature('whsec_b3RoZXIta2V5', 'msg_1', TIMESTAMP, BODY);
    expect(
      await verifyResendSignature(WEBHOOK_SECRET, await headers({ signature }), BODY, NOW)
    ).toBe(false);
  });

  it('accepts when any one of several listed signatures matches', async () => {
    const good = await svixSignature(WEBHOOK_SECRET, 'msg_1', TIMESTAMP, BODY);
    const signature = `v1,AAAA ${good}`;
    expect(
      await verifyResendSignature(WEBHOOK_SECRET, await headers({ signature }), BODY, NOW)
    ).toBe(true);
  });

  it('rejects a timestamp outside the replay window', async () => {
    const stale = String((NOW - WEBHOOK_TOLERANCE_MS - 1000) / 1000);
    expect(
      await verifyResendSignature(WEBHOOK_SECRET, await headers({ timestamp: stale }), BODY, NOW)
    ).toBe(false);
  });

  it('rejects a delivery with no signature header', async () => {
    const missing = { id: 'msg_1', timestamp: TIMESTAMP, signature: undefined };
    expect(await verifyResendSignature(WEBHOOK_SECRET, missing, BODY, NOW)).toBe(false);
  });
});

describe('receivedEmail', () => {
  it('reads sender, subject and time from the receiving event', () => {
    expect(receivedEmail(receivedEvent(), 0)).toEqual({
      id: 'em_1',
      sender: 'ada@example.com',
      subject: 'Hello there',
      receivedAt: NOW,
    });
  });

  it('reads the email nested in an Inboxes event', () => {
    expect(receivedEmail(inboxEvent(), 0)).toEqual({
      id: 'em_2',
      sender: 'grace@example.com',
      subject: 'Inbox hello',
      receivedAt: Date.parse('2026-12-05T02:00:00.000Z'),
    });
  });

  it('ignores events that announce no received email', () => {
    expect(receivedEmail({ type: 'email.delivered', data: { email_id: 'em_1' } }, NOW)).toBeNull();
  });

  it('labels an email that has no subject', () => {
    expect(receivedEmail(receivedEvent({ subject: '' }), NOW)?.subject).toBe('(no subject)');
  });
});
