# @cuewise/sync-client

The HTTP transport for `apps/api`: `ApiClient`, `SessionManager` and the pull schedule. It does no crypto and no store mapping; `ciphertext` is an opaque string here.

- A request that carries a one-time code (`codeVerifier`, a Notion claim) must not retry, because the server burns the code when it reads it.
- Wire types live in `@cuewise/shared`. Re-export them here and never redeclare them.
