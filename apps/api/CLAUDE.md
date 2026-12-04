# apps/api

Hono on a Cloudflare Worker with D1. Routes call the `SyncStore` port (`src/store.ts`), and `D1SyncStore` implements it. Tests run in a real Workers runtime with D1, so drive the app with `app.request`.

- The server stores ciphertext only. Never parse, index or decrypt a record's `ciphertext` or a key envelope. Never log payloads, tokens, codes, verifiers or keys; log metadata only.
- Put nothing identifying in a URL, since invocation logs record the method, URL and headers. That is why the weather routes are POST.
- Errors are `problem()` responses whose codes come from `PROBLEM_DEFS`. A broken third-party grant is never a 401, because clients sign out on any 401.
- A new authenticated route registers `auth` and the per-token rate limit in `index.ts` before the `register*Routes` calls. `route-auth.test.ts` checks the auth; it does not check the rate limit.
- A signed bounce `state` proves integrity, not identity. Never put an account id in it. Bind a result to the session that redeems the one-time code.
- Run best-effort upstream work through `detach` (`http.ts`). A bare `await` holds the response, and a dropped promise can be cancelled.
- A schema change is a new numbered migration. Apply it with `--remote` before the deploy whose Worker reads it.

Local dev: `cp .dev.vars.example .dev.vars && npx wrangler d1 migrations apply cuewise-sync --local && npx wrangler dev`. If routes fail with `no such column` after a migration was edited, run `rm -rf .wrangler/state/v3/d1` and apply again.
