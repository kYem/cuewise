import { DAY_IN_MS } from '@cuewise/shared';
import * as z from 'zod/mini';
import type { ValidationIssue } from './problem-details';
import type { PushRecord } from './store';

export const MAX_BATCH_SIZE = 100;
export const MAX_CIPHERTEXT_BYTES = 65536;
export const MAX_COLLECTION_LENGTH = 64;
export const MAX_ENTITY_ID_LENGTH = 128;
// Catches a device with a wildly-wrong clock before its bad HLC pollutes other devices.
export const MAX_CLOCK_DRIFT_MS = DAY_IN_MS;

type PushBodyProblem = {
  problemCode: 'invalid_request' | 'batch_too_large' | 'invalid_record';
  issues: ValidationIssue[];
};

const encoder = new TextEncoder();

/**
 * Byte length, not `value.length` (UTF-16 code units), for both bounds — one metric, so a
 * multi-byte-heavy string cannot pass a check sized for its serialized cost.
 */
function withinBytes(max: number) {
  // `unknown` in so this composes onto `z.string()` without a cast. It cannot actually see a
  // non-string — zod skips a key's checks once its *type* test fails — but typing it to the
  // narrow case would tie the helper to that ordering.
  return z.refine(
    (value: unknown) => typeof value !== 'string' || encoder.encode(value).length <= max,
    { error: `must not exceed ${max} bytes` }
  );
}

function boundedString(max: number) {
  // The message sits on the type check as well as the length check: a missing field fails
  // `z.string()` first, and zod would otherwise answer its own "Invalid input".
  return z
    .string({ error: 'required non-empty string' })
    .check(z.minLength(1, { error: 'required non-empty string' }), withinBytes(max));
}

/**
 * The messages here are not decoration. They are copied verbatim into problem+json
 * `errors[]`, which clients parse to tell a user which record to fix, so each one is part
 * of the API surface — `validate-changes.test.ts` pins every string below.
 */
function recordSchema(nowMs: number) {
  return z.object({
    collection: boundedString(MAX_COLLECTION_LENGTH),
    entityId: boundedString(MAX_ENTITY_ID_LENGTH),
    ciphertext: z.string({ error: 'required string' }).check(withinBytes(MAX_CIPHERTEXT_BYTES)),
    // No separate finite check: zod 4's `z.number()` already rejects NaN and Infinity at the
    // type level, carrying the message above, so drift is the only check that can fire here.
    clientUpdatedAt: z.number({ error: 'required finite number' }).check(
      z.refine((value: number) => Math.abs(value - nowMs) <= MAX_CLOCK_DRIFT_MS, {
        error: 'client clock drift too large',
      })
    ),
    deleted: z.boolean({ error: 'required boolean' }),
    // The type test and the refine share a message: a value fails one or the other, never both.
    // (Same shape as clientUpdatedAt above, so each number field reports at most one issue.)
    baseSeq: z.optional(
      z.number({ error: 'must be a non-negative safe integer' }).check(
        z.refine((value: number) => Number.isSafeInteger(value) && value >= 0, {
          error: 'must be a non-negative safe integer',
        })
      )
    ),
  });
}

const pushBodySchema = z.looseObject({ records: z.array(z.unknown()) });

/**
 * One issue per violation, across every record — a client fixing a 20-record push should
 * not need one round trip per mistake.
 *
 * Each field yields at most one issue today, but not because zod stops at a key's first
 * failing check: it does not, and two checks on one field would emit two issues on the same
 * pointer. It holds because no field here has two checks that can both fail — a string
 * cannot be both empty and over its byte cap, and `z.number()` rejects NaN and Infinity at
 * the type level, so only the drift refine can fire. Add a second failing check to any field
 * and that field reports twice; use `abort: true` on the first if that is not wanted.
 */
function issuesFor(raw: unknown, index: number, nowMs: number): ValidationIssue[] {
  // Anything that is not an object is reported as every field missing, the same as `{}`.
  // Handing zod a primitive yields one issue with an empty path, which would render as the
  // pointer `/records/0/` — naming no field — and carry zod's own message rather than the
  // strings clients parse.
  const record = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? raw : {};
  const result = recordSchema(nowMs).safeParse(record);
  if (result.success) {
    return [];
  }
  // No per-path dedupe — see the note above for why one issue per field holds today, and
  // what would break it.
  return result.error.issues.map((issue) => ({
    index,
    pointer: `/records/${index}/${issue.path.join('/')}`,
    detail: issue.message,
  }));
}

export function validatePushBody(
  body: unknown,
  nowMs: number
): { records: PushRecord[] } | PushBodyProblem {
  const parsed = pushBodySchema.safeParse(body);
  if (!parsed.success) {
    return {
      problemCode: 'invalid_request',
      issues: [{ pointer: '/records', detail: 'body must be an object with a records array' }],
    };
  }
  const records = parsed.data.records;
  if (records.length > MAX_BATCH_SIZE) {
    return {
      problemCode: 'batch_too_large',
      issues: [{ pointer: '/records', detail: `must not exceed ${MAX_BATCH_SIZE} records` }],
    };
  }
  const issues = records.flatMap((raw, index) => issuesFor(raw, index, nowMs));
  if (issues.length > 0) {
    return { problemCode: 'invalid_record', issues };
  }
  return { records: records as PushRecord[] };
}
