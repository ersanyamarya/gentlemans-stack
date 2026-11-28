# Backlog

Work that is planned but not started. When an item ships, delete it here and record only what is non-obvious in
[learnings.md](learnings.md) or `.trail/learnings`. Finished plans are not kept: git history has them.

## IAM follow-ups

The IAM service, login, sign-up and the protected `/dashboard` are done. These are the open pieces.

### Login in todo-mobile (was IAM Phase 8, optional)

**Value:** The Flutter app signs in and out against IAM with Better Auth's REST API, keeps the session token, and
shows the signed-in user. It talks only to IAM, like todo-ui.
**Done when:**

- `pnpm nx run todo-mobile:format`, `pnpm nx run todo-mobile:analyze` and `pnpm nx run todo-mobile:test` pass (skill
  `flutter-quality-gate`).
- Manual check on `pnpm nx run todo-mobile:run`: sign in, see the signed-in state, sign out.

| Done | Task | Model |
|---|---|---|
| [ ] | Add `http` and `flutter_secure_storage` to `apps/todo-mobile/pubspec.yaml`. Add `lib/core/auth/` with an auth client that signs in and up through REST, reads `set-auth-token`, keeps the token in secure storage, and calls get-session with `Authorization: Bearer` (bearer plugin). It logs through `package:logging`, never the token. | Sonnet 5.5 |
| [ ] | Add a login page and a redirect guard via the `add-flutter-page` skill (`go_router` in `lib/core/router`), with widget tests using a fake auth client. | Sonnet 5.5 |
| [ ] | Docs: `apps/todo-mobile/README.md` (IAM URL, how to run against local IAM) and a learnings entry for any quirk. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |


### Workspaces follow-ups

- Workspaces and intent-based RBAC are built (`models/workspace-model`, `domains/workspace-domain`,
  `contracts/workspace-contracts`, served by `services/iam-service`). todo-service uses `createIamSessionAuthProvider`
  and a `resolveRole` that reads the `workspaces` collection through `workspace-domain` (read only).
- Invites: require a verified email on accept once email delivery exists, and clean up invites of deleted workspaces.
- The rate-limit metas on `workspaces.create` and the invitation procedures are declarations only: the iam-service router
  does not apply the `libs/rate-limit` middleware yet.
- Cache tags in todo-service are per service (`todo`), because contract meta is static; a write clears every
  workspace's cached list.
- A bearer caller (mobile) works with the same session provider; todo-mobile has no login yet (see above).

### Don't read Better Auth's session collection directly

- Rule for every service: ask IAM who the caller is (`createIamSessionAuthProvider` calls get-session); never read the
  `session`, `user` or `account` collections from another service, even though the shared Mongo database allows it.
- Why: it ties a service to Better Auth's internal schema, skips its cookie signing, ban and expiry checks, and spreads
  read access to password hashes (see "Known gaps": the shared Mongo user can read them).
- Do: give iam-service its own Mongo user or database in production so other services cannot read those collections at all.
  Until then, add a lint or review check that no service imports `mongoose` models for them.

### deployable-service --auth flag

- Add `auth` (`dev` or `iam`, default `dev`) to `tools/nx-plugin/generators/deployable-service/schema.json`.
- Branch `generator.js` (around lines 232, 351, 465 and 485) so `iam` injects the IAM auth provider the way
  todo-service will.
- Keep the default output unchanged, and test both cases in `generator.spec.js`.

### JWT for service-to-service (future)

- Add Better Auth's `jwt` plugin, with `/api/auth/jwks` and `definePayload` emitting `sub`, `email`, `name`, `picture`
  and `roles: string[]` split from the admin role, plus `issuer`, `audience` and a short `expirationTime`.
- Services switch to `createJwtAuthProvider({ audience, issuer, jwksUrl })` from `libs/auth/src/jwt-auth-provider.ts`.
- Trade-off: local verification with no IAM call per request, but a revoked session or changed role stays valid until
  `exp`. Keep the TTL short (around 15 minutes) and check the session for sensitive actions.

### Not planned

- A same-site proxy or an in-memory bearer in todo-ui for todo-service calls (removed; the user will write their own
  middleware).
- Dashboard pages beyond Todos, Account and Admin (tenants, settings); the layout only makes them one-file additions.
- Restyling the landing page beyond a short hero.
- Better Auth's organization plugin (ruled out), and models or Mongoose schemas for Better Auth's collections.
- Real email delivery through `libs/email` and `apps/email-templates`; callbacks only log for now.
- Social login, passkeys, two-factor, magic links and SSO providers.
- Deleting your own account, changing email, email verification and resend, custom roles and permissions, and a Cloud Run deploy config for iam-service.
- Swapping Better Auth's limiter to `libs/rate-limit` storage.


### Known gaps from the IAM security review

- The shared Mongo user can read Better Auth's collections: give iam-service its own user or database in production.
- The cookie cache delays bans and revocations by up to 300 seconds on cookie requests (bearer requests are immediate).
- Local infra publishes Mongo, Redis and the admin UIs on all interfaces; bind them to `127.0.0.1`.

## Stack roadmap

Carried over from the finished convergence plan. Each item still needs a written proposal before work starts.

| Step | Item | Model |
| --- | --- | --- |
| 8.1 | Publish `@gentlemans-stack/*` libs to npm and replace `sync-from-stack` with versioned dependencies | Opus |
| 8.2 | A `gentlemans-stack` CLI (init, add, update, doctor) that wraps the Nx generators and replaces the shell installer | Opus |
| 8.3 | More platform add-ons (`platforms/aws`, `platforms/azure`) and more `--deploy` targets | Sonnet |
| 8.4 | Turn agentry-labs into a versioned plugin/marketplace so `--sync` becomes a plugin update. Each `~/.claude/skill-shelf` group (`video`, `audit`, `flutter-assets`) becomes its own plugin, switched on and off with Claude Code's built-in plugin enable/disable, globally or per project; then retire `scripts/shelf.mjs` and the shelf folder | Sonnet |
| 8.5 | Revisit large leftovers: DeskMate's fork (`plugin-kit`, connectors), the stack's mobile and web UI kits, `design-tokens` as a package | Opus |
| 8.6 | Rebuild CI in every repo from scratch (the old GitHub workflows were deleted before Phase 5): one shared workflow shape, including the `sync-from-stack --check` step. Moved from 7.4 | Sonnet |
