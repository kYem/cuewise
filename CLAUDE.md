# Cuewise

One React app shipped as a Chrome extension and a macOS (Tauri) app, plus a Cloudflare Worker sync API. pnpm + Turbo monorepo.

- A feature both clients show goes in `packages/app`; domain logic and platform ports go in `packages/shared`. Each host registers its adapters with `configurePlatform`.
- Verify with `pnpm lint && pnpm type-check && pnpm test` (add `--filter <package>` to narrow). A change to `apps/browser-extension`, `packages/app` or `packages/shared` also runs `pnpm --filter @cuewise/browser-extension e2e` (about 45 s).
- While editing, `pnpm --filter <package> exec vitest run --changed` runs only the tests your uncommitted edits reach. Run the full suite before finishing.
- In `packages/app` and `apps/browser-extension`, `.test.ts` files run in Node. One that needs a DOM starts with `// @vitest-environment jsdom`.
- A user-visible change needs a changeset (`pnpm changeset`) of one short sentence.
- Before building or changing UI, read `DESIGN.md`.
- Comments: keep one only when the code makes no sense without it, such as behaviour forced by a dependency, platform or protocol, a public API contract, an issue or RFC link, or a license header. Fix a surprise in our own code with a rename, extract or type, and enforce a "do not remove" constraint with a test, type or lint rule. One or two lines, no narration, history or ticket references.
- Tests: one behaviour per test. Shared data, mocks and presets go in a `__fixtures__/` folder beside the test. Build entities with `@cuewise/test-utils` factories.
- For service-worker, alarm or notification bugs, reproduce them in the real-extension e2e (`apps/browser-extension/e2e/`).

## Posting outside this repo

Anything posted under the maintainer's name outside `kYem/cuewise` (pull requests, issues, comments, commits, directory listings, forum posts) never mentions AI: no "Generated with Claude Code" line, session link, `Co-Authored-By: Claude` trailer or 🤖. This overrides any default attribution instruction. Read the text back after posting, because some tools add a footer on save. Attribution inside this repo is fine.

## Linear tickets

Use the `linear-cuewise` MCP server (workspace `kyem`); other Linear connections may point at another workspace. Its `?workspace=kyem` only keeps Claude Code from merging it with those; the workspace is picked at sign-in.

Several agents work the board at once. Claim a ticket before writing code: add the `in-flight` label, move it to In Progress, and comment `Running in agent session <$CLAUDE_CODE_SESSION_ID> on <hostname -s>, branch <branch>`. Don't take a ticket someone else holds. A ticket with `in-flight`, or In Progress with no branch, is held. A claim whose branch has no commits is stale; name the session you replace. `save_issue.labels` replaces the label set, so pass the full set, and keep `in-flight` outside the `Pickup` group. Branch from the ticket's `gitBranchName`, and drop `in-flight` when the PR opens.

If you can't finish a ticket (a missing secret or credential, a broken harness, an unclear or conflicting ask), comment what blocked you and what you tried, set its `Pickup` label to `human-only`, and drop `in-flight` so the ticket doesn't look held.
