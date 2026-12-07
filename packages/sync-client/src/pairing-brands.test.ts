import type {
  PairingCommitment,
  PairingNonceB64,
  PairingPublicKeyB64,
  PeerWrappedEnvelope,
} from '@cuewise/crypto';
import { describe, expect, it } from 'vitest';
import type { ApiClient } from './api-client';

// Compile-time guard: collapse a brand back to plain string and the directives below go unused,
// which fails `tsc`. Commitment, publicKey and nonce all clear the server's one length check.
describe('pairing wire brands', () => {
  it('keeps the four look-alike base64url values unassignable to each other', () => {
    async function _guard(
      client: ApiClient,
      id: string,
      commitment: PairingCommitment,
      publicKey: PairingPublicKeyB64,
      nonce: PairingNonceB64,
      envelope: PeerWrappedEnvelope
    ): Promise<void> {
      await client.createPairing(commitment);
      await client.commitPairing(id, publicKey);
      await client.revealPairing(id, publicKey, nonce);
      await client.putPairingEnvelope(id, envelope);
      // @ts-expect-error reveal's publicKey and nonce must not be interchangeable
      await client.revealPairing(id, nonce, publicKey);
      // Argument 2 alone carries the swap above, so the nonce slot needs its own probe.
      // @ts-expect-error a public key must not satisfy the nonce parameter
      await client.revealPairing(id, publicKey, publicKey);
      // @ts-expect-error a commitment must not satisfy a public-key parameter
      await client.commitPairing(id, commitment);
      // @ts-expect-error an envelope must not satisfy a commitment parameter
      await client.createPairing(envelope);
      // @ts-expect-error a bare string must not satisfy any of them
      await client.putPairingEnvelope(id, 'v1.dk-1.a.b');
    }
    expect(typeof _guard).toBe('function');
  });
});
