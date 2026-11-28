# Workspaces and intent-based RBAC

A signed-in user can belong to many workspaces, with one fixed role in each (owner, admin, member, viewer). Every
workspace-scoped procedure declares an intent in its contract meta, and one guard in `libs/auth` checks the caller's role
in the request's `workspaceId` against a single `ROLE_INTENTS` map. When every phase is done, todo-ui has a workspace
switcher in the profile menu (bottom of the sidebar), todos belong to the active workspace, and a workspace settings page manages the name,
members, roles and copy-paste invite links.

## How to use this plan

- One phase per coordinator session, in order. Tick a task's box (`[ ]` to `[x]`) in the commit that finishes it.
- Branching: one branch for the whole plan (for example `feat/workspace-rbac`, created from `main` by the first
  coordinator session after asking the user), with one commit per phase once that phase's Done when checks pass. Never
  push or merge unless the user asks.
- **Model column:** Haiku 5.5 mechanical, Sonnet 5.5 normal implementation, Opus 5.5 only for:
  - Phase 0, `createRequireIntent`: the permission boundary every later phase relies on (security-sensitive, and a
    mistake such as passing a non-member silently opens every workspace).
  - Phase 1, the iam-service session middleware: it replaces the permissive dev provider on IAM's oRPC router and decides
    who the caller is (security-sensitive auth).
  - Phase 0, `createIamSessionAuthProvider`: the one shared place every service learns who the caller is, forwarding the
    credential to IAM and caching the answer (security-sensitive: a wrong cache key or a leaked credential in a log
    affects every service).
  - Phase 4, invitation accept: single-use token, email match, expiry, and a two-collection write in one transaction
    (security-sensitive and hard to undo if it lets someone in twice or into the wrong workspace).
- **The coordinator runs on Sonnet 5.5 and never switches model** (the prompt cache is per model). Sonnet 5.5 rows run
  inline.
- **Haiku 5.5 and Opus 5.5 rows run as subagents** with the Agent tool's `model` set. The brief must stand alone: task
  row, files, "Done when" check and, for Opus 5.5, its reason. The coordinator reviews the diff, runs the phase's checks
  (at least `pnpm nx test <project>` for each touched project, then `pnpm verify`), then ticks the box.
- **Batch:** consecutive Haiku 5.5 rows on nearby files go to one subagent; a lone one-file Haiku 5.5 row runs inline.
  Subagents on the same files run one after another.
- A task runs in its own session (`start_session` with `model`, or `claude --model <id>`) only if the user wants to
  steer it.
- Ask before going beyond a phase's tasks. Log decisions and surprises in "Decisions log".

## Ground rules

- Nx + pnpm monorepo, TypeScript, oRPC contracts over Hono, Mongoose on one shared `gentlemans-stack` database, Zod
  models, Vitest everywhere. Run tasks through Nx (`pnpm nx test <project>`, `pnpm typecheck`, `pnpm check`,
  `pnpm verify`). Project names match folder names (`auth`, `todo-domain`, `iam-service`, `todo-ui`, ...).
- Follow CLAUDE.md: factory functions (`createX(deps)`), alphabetically sorted object keys (`pnpm fix` reorders),
  `evlog` logging only, IDs and dates serialized as strings in models, new packages generated, never hand-copied.
  New model, contract and domain packages come from `pnpm nx g @gentlemans-stack/nx-plugin:<model|contract|domain>`
  (`model` and `contract` take only `name`; `domain` also takes `--collection`). Run with `--dry-run` first, then wire
  dependencies with the `link-workspace-packages` skill and add any external dependency to the root `package.json`
  `devDependencies` through the pnpm catalog.
- Layout: `models/workspace-model` (roles, intents, `ROLE_INTENTS`, public shapes), `contracts/workspace-contracts`
  (procedures served by iam-service), `domains/workspace-domain` (collections `workspaces` and `workspaceInvitations`,
  two repositories in one package because invitation accept writes both in one transaction), handlers in
  `services/iam-service/src/lib/handlers/`, the generic guard in `libs/auth/src/require-intent.middleware.ts`.
- Testing: repositories use mongodb-memory-server (skill `domain-repository-tests`); the transaction test needs the
  replica-set variant, since `connectors/mongodb-connector/src/transaction.ts` refuses a standalone mongod. Handlers and
  middleware use injected doubles (skills `service-handler-tests`, `library-adapter-tests`): a fake `resolveRole` and
  `createDevAuthProvider`, so no test needs a running IAM. UI uses the existing Vitest + Testing Library setup in
  `apps/todo-ui/src/features/*/*.spec.tsx`.
- Safety: store only a SHA-256 hash of an invite token (the plaintext is returned once, in the create result, and never
  logged); never log tokens or emails in full in `evlog` payloads beyond what existing handlers already log.
- Error codes: non-member and email mismatch are `USER_UNAUTHORIZED` with new causes `not_a_member` and `email_mismatch`
  (added to `UNAUTHORIZED_CAUSES` in `models/app-error-model/src/app-error-model.ts`, skill `app-errors`); last owner,
  invite expired, invite used or revoked, and already a member are `RESOURCE_CONFLICT` with causes `last_owner`,
  `invite_expired`, `invite_used`, `already_member`; an unknown invite token or a resource in another workspace is
  `RESOURCE_NOT_FOUND`.
- Facts to verify before coding (Context7, `/unnoq/orpc` docs, and the code):
  - Whether a middleware attached with `implement(contract).use(...)` receives the parsed `input` (second argument) and
    whether it runs after input validation. `getWorkspaceId` defaulting to `input.workspaceId` depends on it; if input is
    unvalidated there, the guard must validate `workspaceId` itself with the model's `workspaceIdSchema`.
  - What `new CORSPlugin()` in `libs/server-setup/src/lib/orpc-server.ts` sends by default. A browser call to IAM `/rpc`
    with cookies needs an explicit origin list and `credentials: true`; the mounts get this from `cors()` in
    `service-server.ts`, `/rpc` does not (see `docs/learnings.md`, "Mounting beside oRPC").
  - Better Auth `auth.api.getSession({ headers })` behaviour for both cookie and bearer requests (Context7, Better Auth
    docs), and that the iam-service `before` hook pattern in `services/iam-service/src/lib/auth.ts` is unaffected.
- Caller identity is a shared auth middleware in `libs/auth`, not per-service code: `createIamSessionAuthProvider`
  forwards the caller's session cookie or bearer token to IAM `get-session` and returns a `Principal`, so every current
  and future service gets it by injection (backlog "Real auth in todo-service"). It needs todo-ui, IAM and todo-service on
  one site (localhost ports count) and credentialed CORS on todo-service.

## Phase 0: Intent RBAC foundation

**Value:** Roles, intents and the `ROLE_INTENTS` table exist as a tested, portable model, and any service can guard a
procedure by its declared intent with an injected role resolver.
**Done when:** `pnpm nx test workspace-model`, `pnpm nx test auth` and `pnpm nx test app-error-model` pass, including
table tests for every role and intent pair and guard tests for: no principal (401), procedure without intent meta (error,
not a pass), missing or invalid `workspaceId`, non-member (403 `not_a_member`), role without the intent (403
`insufficient_role`), allowed (context gains `membership`); session provider tests for: cookie and bearer forwarded unchanged, `authenticateRequest` accepting a cookie without a bearer, IAM 401 gives no principal, banned or revoked gives no principal, cache hit makes no IAM call, cache entries expire, the credential never appears in logs; `pnpm verify` passes; `node scripts/docs-lint.mjs` passes.

| Done | Task | Model |
|---|---|---|
| [x] | Run `pnpm nx g @gentlemans-stack/nx-plugin:model workspace --dry-run`, then for real. In `models/workspace-model/src/`, define `workspaceIdSchema` (24-hex string, like `todoIdSchema`), `workspaceRoleSchema` (`owner`, `admin`, `member`, `viewer`), `workspaceIntentSchema` (`todo:read`, `todo:create`, `todo:update`, `todo:complete`, `todo:delete`, `member:list`, `member:invite`, `member:setRole`, `member:remove`, `workspace:update`, `workspace:delete`, `workspace:transferOwner`), `workspaceMemberSchema` (`role`, `userId`), `workspaceSchema` (`createdAt`, `id`, `members`, `name`), each with a `.meta({ id })`. | Sonnet 5.5 |
| [x] | In the same package add `ROLE_INTENTS` (a frozen record from role to readonly intent list, per the Decisions log table) and `isRoleAllowed(intent, role)`, plus a spec that walks every role and intent pair against an expected table written out literally in the test. | Sonnet 5.5 |
| [x] | Add causes `not_a_member` and `email_mismatch` to `UNAUTHORIZED_CAUSES` in `models/app-error-model/src/app-error-model.ts` and extend its spec (skill `app-errors`). | Haiku 5.5 |
| [x] | Add `libs/auth/src/require-intent.middleware.ts`: `createRequireIntent({ getWorkspaceId, isIntentAllowed, resolveRole })` returning a middleware generic over the caller's context (like `RequireRoleContext`). It reads `procedure["~orpc"].meta.intent` (as `libs/cache/src/lib/cache.middleware.ts` reads its meta) and throws when absent; throws `USER_UNAUTHENTICATED` without `principal`; resolves the role through `resolveRole({ context, userId, workspaceId })` (returns a role or `undefined`); throws `USER_UNAUTHORIZED` (`not_a_member` or `insufficient_role`) with a `logger.warn` like `require-role.middleware.ts`; otherwise calls `next` with `membership: { role, workspaceId }` added to context. `getWorkspaceId` defaults to `input.workspaceId` (verify the oRPC input fact in Ground rules first). Export it from `libs/auth/src/index.ts` and cover it in `require-intent.middleware.spec.ts`. | Opus 5.5 |
| [x] | Add `libs/auth/src/iam-session-auth-provider.ts`: `createIamSessionAuthProvider({ cacheTtlMs, fetch, getSessionUrl })` implementing `AuthProvider` (skill `library-adapter-tests`). `verifyToken` is given the credential (cookie header value or bearer token), calls IAM get-session with it forwarded unchanged, and maps the answer to `Principal` (`id` from the user id, `roles` from the admin role split into a `string[]`, `claims` email, name, image); IAM 401, a banned user or a network error yields no principal (never a pass). It caches by a hash of the credential for no longer than `cacheTtlMs` (cap it at IAM's 300 s cookie cache) and never logs the credential. Required change in `libs/auth/src/authenticate.middleware.ts`: `authenticateRequest` today reads only `headers.authorization` as a bearer token and throws `missing_token` otherwise, so cookie callers (browsers) would be rejected. Make it take the bearer token when present and otherwise pass the `cookie` header value as the credential, still throwing `missing_token` when neither exists, and keep every existing bearer test green. Add tests for cookie only, bearer only, both present (bearer wins) and neither. Export from `libs/auth/src/index.ts` with `iam-session-auth-provider.spec.ts`. | Opus 5.5 |
| [x] | Docs: `libs/auth/README.md` (the intent guard and its resolver seam, and the IAM session provider every service injects), `models/workspace-model/README.md` (roles, intents, the table). Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 1: Workspaces and members in IAM

**Value:** A signed-in user can create workspaces, list their own, rename and delete them, list members, change roles,
remove members and transfer ownership through IAM's oRPC and OpenAPI, with every rule enforced on the server.
**Done when:** `pnpm nx test workspace-domain` and `pnpm nx test iam-service` pass, covering: creator becomes the only
owner; "my workspaces" uses the `members.userId` index; demoting or removing the last owner fails with `last_owner`; an
admin cannot grant `owner` or change an owner; a viewer cannot rename; a cookie or bearer session authenticates and a
missing one gets 401. `pnpm verify` passes, and `http://localhost:3001/docs` lists the workspace procedures.

| Done | Task | Model |
|---|---|---|
| [x] | Run `pnpm nx g @gentlemans-stack/nx-plugin:domain workspace --collection=workspaces --dry-run`, then for real. In `domains/workspace-domain/src/workspace.schema.ts` model `{ members: [{ role, userId }], name }` with timestamps and a multikey index on `members.userId` (skill `mongodb-data-modeling`). | Sonnet 5.5 |
| [x] | In `workspace.repository.ts` add `create({ name, ownerId })`, `listForUser(userId)`, `findById(id)`, `findMemberRole({ userId, workspaceId })`, `rename`, `delete`, converting `ObjectId` and `Date` at the boundary. Tests per skill `domain-repository-tests`. | Sonnet 5.5 |
| [x] | Add `setMemberRole`, `removeMember` and `transferOwnership` as single conditional updates: demote or remove matches only when another member with role `owner` and a different `userId` exists (`$elemMatch`), so the last-owner refusal is atomic; return a result the handler maps to `RESOURCE_CONFLICT` `last_owner`. `transferOwnership` makes the target `owner` and the caller `admin` in one update. Test the race-free behaviour and every refusal. | Sonnet 5.5 |
| [x] | Run `pnpm nx g @gentlemans-stack/nx-plugin:contract workspace --dry-run`, then for real. In `contracts/workspace-contracts/src/workspace.contract.ts` declare `workspaces.create`, `workspaces.listMine` (no intent, sign-in only), `workspaces.get`, `workspaces.update` (`workspace:update`), `workspaces.delete` (`workspace:delete`), `workspaces.transferOwner` (`workspace:transferOwner`), `members.list` (`member:list`), `members.setRole` (`member:setRole`), `members.remove` (`member:remove`). Every workspace-scoped input carries `workspaceId`. The meta type adds `intent?: WorkspaceIntent` beside the existing `rateLimit` shape, and `create` gets a `rateLimit` meta like Todo `create`. `workspaces.get` uses `member:list`. | Sonnet 5.5 |
| [x] | Add `corsOrigins` to the oRPC server options in `libs/server-setup` (`orpc-server.ts`, `service-server.ts`) so `/rpc` and `/api` answer credentialed requests from those origins only (verify the CORSPlugin fact first), with a test in `server-setup`. | Sonnet 5.5 |
| [x] | Replace `createDevAuthProvider()` on iam-service's router (`services/iam-service/src/lib/create-app.ts`) with an iam-service middleware that calls `auth.api.getSession({ headers: context.headers })` in process, sets `principal` (`id`, `roles` split from the admin role, `claims` with email and name), calls `logger.setUser`, and throws `USER_UNAUTHENTICATED` without a session. Pass `corsOrigins` to the oRPC routes. Test with a Better Auth instance on mongodb-memory-server as the existing `__tests__/app.spec.ts` does. | Opus 5.5 |
| [x] | Write `services/iam-service/src/lib/handlers/workspaces.ts` and `members.ts`, wired through `implement(workspaceContract).$context<RequestContext>()`: sign-in-only procedures use the session middleware alone; the rest add `createRequireIntent` with a `resolveRole` backed by `findMemberRole`. Handlers refuse `setRole` to `owner` (use transfer) and refuse an admin changing or removing an owner. Wire the repository in `services/iam-service/src/main.ts` from the existing Mongoose connection. Tests per skill `service-handler-tests` with a fake repository. | Sonnet 5.5 |
| [x] | Docs: `domains/workspace-domain/README.md`, `contracts/workspace-contracts/README.md`, `services/iam-service/README.md` (new procedures, session middleware), `libs/server-setup` README for `corsOrigins`; delete the iam known-gap line about `createDevAuthProvider` in `docs/backlog.md`. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 2: Workspace switcher in the profile menu

**Value:** In the dashboard a user sees their workspaces in a Workspace submenu of the profile menu, creates one when they have none, and the
UI keeps the active `workspaceId` across reloads.
**Done when:** `pnpm nx test todo-ui` passes with specs for the switcher (lists, switches, falls back to the first
workspace when the stored id is gone, shows a create prompt when the list is empty); `pnpm verify` passes; manual check
on the running stack: sign in, create a workspace, switch, reload, the choice sticks.

| Done | Task | Model |
|---|---|---|
| [x] | Add an IAM oRPC client in `apps/todo-ui/src/lib/iam-orpc.ts` (`ContractRouterClient<typeof workspaceContract>` over `RPCLink` to `VITE_IAM_SERVICE_URL` `/rpc`, `fetch` with `credentials: "include"`) and TanStack Query utils, mirroring `src/lib/orpc.ts`. | Sonnet 5.5 |
| [x] | Add `apps/todo-ui/src/features/workspaces/active-workspace.tsx`: a React context holding the active `workspaceId`, stored in `localStorage` (wrapped in try/catch), validated against `workspaces.listMine`, exposed through a hook. Mount it in `DashboardLayout` (`src/routes/dashboard.tsx`). | Sonnet 5.5 |
| [x] | Add `features/workspaces/workspace-menu-items.tsx` and render it in `NavUser` (`features/dashboard/nav-user.tsx`): a Workspace submenu (a radio list of the user's workspaces plus Create workspace, which opens a dialog) and a Workspace management item that links to `/dashboard/workspace`. Workspaces are not a daily task, so nothing goes in the sidebar body or header. Build the dialog (reuse design-system components via the `shadcn` skill, `-c ui-libs/design-system`) and en/de strings in `apps/todo-ui/messages/en.json` and `de.json`. Specs in `features/workspaces/*.spec.tsx`. | Sonnet 5.5 |

## Phase 3: Workspace-scoped todos

**Value:** Todos belong to a workspace and an owner; viewers read, members create, complete and delete their own, admins
and owners delete any, and nobody reaches another workspace's todos by id.
**Done when:** `pnpm nx test todo-model`, `pnpm nx test todo-domain`, `pnpm nx test todo-service` and
`pnpm nx test todo-ui` pass, covering: list requires `todo:read` (401 without a bearer, 403 for a non-member); viewer
create fails; member deletes own but not another member's; admin deletes any; a todo id from another workspace is
`RESOURCE_NOT_FOUND`. `pnpm verify` passes. Manual check: two workspaces show separate todo lists for the signed-in user.

| Done | Task | Model |
|---|---|---|
| [ ] | Add `ownerId` (string) and `workspaceId` (`workspaceIdSchema` from workspace-model) to `todoSchema` in `models/todo-model/src/todo-model.ts` and its spec. | Haiku 5.5 |
| [ ] | In `domains/todo-domain` add both fields to `todo.schema.ts` with a `{ workspaceId, createdAt }` index; change `todo.repository.ts` to `list(workspaceId)`, `create({ ownerId, title, workspaceId })`, `findById({ id, workspaceId })`, `complete({ id, workspaceId })`, `delete({ id, workspaceId })`, every filter including `workspaceId`. Update `todo.repository.spec.ts`. | Sonnet 5.5 |
| [ ] | In `contracts/todo-contracts/src/todo.contract.ts` add `intent?: WorkspaceIntent` to `TodoContractMeta`, `workspaceId` to every input (list gets an input object), and intents `todo:read`, `todo:create`, `todo:complete`, `todo:delete`. Keep the cache tags per workspace (tag includes the id) so one workspace's write does not serve another's stale list; check `libs/cache` key building first. | Sonnet 5.5 |
| [ ] | Change `createTodoServiceApp` (`services/todo-service/src/lib/create-app.ts`) to take `authProvider` and `resolveRole` as parameters; every procedure goes through authenticate then `createRequireIntent`. `main.ts` passes `createIamSessionAuthProvider({ cacheTtlMs, fetch, getSessionUrl })` (IAM URL from configuration) and a `resolveRole` backed by `createWorkspaceDomainRepository(...).findMemberRole` on the shared connection (read-only use). The delete handler loads the todo, returns `RESOURCE_NOT_FOUND` when absent and `USER_UNAUTHORIZED` `insufficient_role` when `membership.role` is `member` and `ownerId` is not the caller. Rewrite `__tests__/app.spec.ts` with a fake `resolveRole`. | Sonnet 5.5 |
| [ ] | In todo-ui, drop the dev bearer in `src/lib/orpc.ts` and make the todo-service calls send cookies (`credentials: "include"`), add credentialed CORS with the todo-ui origin list on todo-service, and pass the active `workspaceId` to every todo call in `src/features/todos/todo-list.tsx`, with an empty state when no workspace is active. Update `todo-list.spec.tsx`. | Sonnet 5.5 |
| [ ] | Docs: `models/todo-model`, `domains/todo-domain`, `contracts/todo-contracts`, `services/todo-service` READMEs (new fields, intents, injected `authProvider` and `resolveRole`, IAM session provider and the same-site requirement), and a `docs/learnings.md` entry that old todos without `workspaceId` are no longer listed. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 4: Invitations

**Value:** An admin or owner creates a copy-paste invite link for an email and a role; the invited user, signed in with
that email, accepts it once within 7 days and joins the workspace; admins list and revoke pending invites.
**Done when:** `pnpm nx test workspace-domain` and `pnpm nx test iam-service` pass, covering: only the hash is stored;
accept with a wrong email fails (`email_mismatch`), after `expiresAt` fails (`invite_expired`), a second accept fails
(`invite_used`), a revoked invite fails, an existing member gets `already_member`, and a failed member push leaves the
invite unused (transaction rollback, replica-set memory server). `pnpm verify` passes.

| Done | Task | Model |
|---|---|---|
| [ ] | In `models/workspace-model` add `invitationSchema` (public, no token: `createdAt`, `email`, `expiresAt`, `id`, `invitedBy`, `role`, `workspaceId`) and `invitableRoleSchema` (`admin`, `member`, `viewer`). | Haiku 5.5 |
| [ ] | In `domains/workspace-domain` add `invitation.schema.ts` (collection `workspaceInvitations`: `email` lowercased, `expiresAt`, `invitedBy`, `revokedAt`, `role`, `tokenHash` unique, `usedAt`, `usedBy`, `workspaceId`) and `invitation.repository.ts` with `create`, `listPending(workspaceId)`, `revoke({ id, workspaceId })`. Tests per skill `domain-repository-tests`. | Sonnet 5.5 |
| [ ] | Add `acceptInvitation({ email, now, tokenHash, userId })` using `createRunInTransaction` from `@gentlemans-stack/mongodb-connector/transaction`: find the invite by hash, map unknown to not found, used or revoked to `invite_used`, past `expiresAt` to `invite_expired`, a different email to `email_mismatch`; then, in the same transaction, mark it used with a filter on `usedAt: null` and push `{ role, userId }` into `members` with a filter that `members.userId` does not already hold the user (`already_member`). Test every refusal and the rollback on the replica-set memory server. | Opus 5.5 |
| [ ] | Extend `contracts/workspace-contracts` with `invitations.create` (`member:invite`, input `email`, `role` from `invitableRoleSchema`, `workspaceId`; output the invitation plus the plaintext `token` once; `rateLimit` meta), `invitations.list` and `invitations.revoke` (`member:invite`), and `invitations.accept` (sign-in only, input `token`, `rateLimit` meta). | Sonnet 5.5 |
| [ ] | Write `services/iam-service/src/lib/handlers/invitations.ts`: create generates 32 random bytes (`node:crypto`, base64url), stores the SHA-256 hash, sets `expiresAt` to now plus 7 days; accept hashes the input and passes the session user's id and email. Never log the token. Tests per skill `service-handler-tests`. | Sonnet 5.5 |
| [ ] | Docs: `domains/workspace-domain/README.md` and `contracts/workspace-contracts/README.md` for the invitation methods and procedures. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 5: Workspace settings page and invite acceptance

**Value:** In the dashboard an admin or owner renames the workspace, sees members, changes roles, removes members,
creates and copies invite links and revokes them; owners transfer ownership or delete; an invited user opens the link,
signs in if needed, and joins.
**Done when:** `pnpm nx test todo-ui` passes with specs for the settings page (controls hidden or disabled by role using
`isRoleAllowed`, server errors such as `last_owner` shown as messages) and the accept page (success, expired, wrong
email); en and de messages exist for every new string; `pnpm verify` passes. Manual check: invite a second account by
email, open the copied link signed out, log in, land back on the accept page, join, and see the workspace in the profile menu's Workspace submenu.

| Done | Task | Model |
|---|---|---|
| [ ] | Add `apps/todo-ui/src/routes/dashboard/workspace.tsx` (one route file) with feature components under `src/features/workspace-settings/`: name form (`workspaces.update`), members table with role select and remove (`members.*`), transfer ownership and delete (owner only, through the existing `components/confirm-dialog.tsx`). Add the nav entry in `features/dashboard/dashboard-nav.ts`. | Sonnet 5.5 |
| [ ] | Add the invites section on the same page: create form (email, role among admin, member, viewer), a copy-to-clipboard field with the link `${origin}/dashboard/invite/<token>` shown once, and a pending list with revoke. | Sonnet 5.5 |
| [ ] | Add `apps/todo-ui/src/routes/dashboard/invite.$token.tsx`: calls `invitations.accept`, then sets the joined workspace active and navigates to todos; maps each refusal cause to a message. The dashboard guard already redirects signed-out users to login and back. | Sonnet 5.5 |
| [ ] | Add every new string to `apps/todo-ui/messages/en.json` and `de.json` and write the specs in `src/features/workspace-settings/*.spec.tsx` following `features/admin/*.spec.tsx`. | Sonnet 5.5 |

## Phase 6: Docs and cleanup

**Value:** The docs describe the shipped workspace model and RBAC, the backlog no longer carries the tenancy design it
replaced, and the plan file is gone.
**Done when:** `node scripts/docs-lint.mjs` and `pnpm verify` pass; `docs/workspace-rbac-plan.md` no longer exists;
`docs/backlog.md` has no "When tenants arrive", "Tenant roles in libs/auth", "Tenancy packages and handlers" or
"Membership resolver for other services" sections.

| Done | Task | Model |
|---|---|---|
| [ ] | `CLAUDE.md`: in "Adding an endpoint" step 4, workspace-scoped procedures declare `intent` meta and use `createRequireIntent`; mention `services/iam-service` now serves the workspace contract and the `workspace-*` packages in Architecture. | Haiku 5.5 |
| [ ] | `docs/opinions.md` (Auth and Identity sections): replace the "until tenants arrive" line with intent-based RBAC, `ROLE_INTENTS` in the model, embedded members, and the todo-service dev-bearer stopgap. `README.md`: project layout gains the new packages. | Haiku 5.5 |
| [ ] | `docs/backlog.md`: delete "When tenants arrive" through "Membership resolver for other services"; keep the `--auth` flag, JWT and "Don't read Better Auth's session collection directly" items, and replace "Real auth in todo-service" with a note that `createIamSessionAuthProvider` exists and `resolveRole` reads the workspace collection. Delete this plan file. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Out of scope

- Email delivery of invites (`libs/email`, `apps/email-templates`); invites are copy-paste links only.
- Custom roles or permissions, per-resource ACLs, and Better Auth's organization plugin.
- An IAM-backed HTTP membership resolver, the deployable-service `--auth` flag, and JWT service-to-service auth.
- Todo-mobile changes, and auto-creating a personal workspace at sign-up.
- A migration for existing todos without `workspaceId` (local dev data; they stop being listed).
- A `todos.update` procedure (the `todo:update` intent exists in the table for later, with no procedure).

## Decisions log

| Date | Decision |
|---|---|
| 2026-11-28 | Branching: one branch for the whole plan, one commit per phase after its Done when checks pass. The coordinator asks before creating it and never pushes unless asked. |
| 2026-11-28 | A user belongs to many workspaces with one role each; the workspace document embeds `members: [{ role, userId }]` with a multikey index on `members.userId`. Platform roles (Better Auth admin/user) stay separate and only manage users. |
| 2026-11-28 | Intent table in `ROLE_INTENTS`: `todo:read` viewer and up; `todo:create`, `todo:update`, `todo:complete`, `todo:delete` member and up (member deletes only own todos, checked in the handler by `ownerId`); `member:list` all roles; `member:invite`, `member:setRole`, `member:remove`, `workspace:update` admin and owner; `workspace:delete`, `workspace:transferOwner` owner only. |
| 2026-11-28 | `ROLE_INTENTS` and the role and intent schemas live in `models/workspace-model` (opinions: RBAC policy stays in the product); `libs/auth` gets only the generic `createRequireIntent` with injected `resolveRole` and `isIntentAllowed`. |
| 2026-11-28 | The active `workspaceId` travels as an input field on every workspace-scoped procedure (visible in OpenAPI), read by the guard's default `getWorkspaceId`. |
| 2026-11-28 | Sign-in-only procedures (`workspaces.create`, `workspaces.listMine`, `invitations.accept`) sit on an implementer without the intent guard; the guard itself throws when a procedure it guards has no intent, so a forgotten meta fails loudly. |
| 2026-11-28 | Workspace and invitation procedures live in iam-service (in-process `auth.api.getSession`, cookie or bearer), which also closes the known gap of `createDevAuthProvider` on IAM's router. Package names are `workspace-model`, `workspace-contracts`, `workspace-domain`, following the resource-named Todo packages. |
| 2026-11-28 | Sessions only. Caller identity is the shared `createIamSessionAuthProvider` in `libs/auth` (cookie or bearer forwarded to IAM get-session, cached briefly), injected into every service, so new services reuse it. todo-service no longer uses the dev bearer. JWT is kept only for possible service-to-service calls later. |
| 2026-11-28 | todo-service `resolveRole` reads the `workspaces` collection read-only through `workspace-domain` on the shared database, not over HTTP, to keep one call to IAM per request (identity) instead of two; an HTTP membership resolver stays in the backlog. IAM remains the only writer of workspace data. |
| 2026-11-28 | Escalation limits: `members.setRole` never grants `owner`, and an admin cannot change or remove an owner; ownership changes only through `workspaces.transferOwner` (target becomes owner, caller becomes admin). Invites name admin, member or viewer, never owner. |
| 2026-11-28 | Last-owner and one-entry-per-user rules are conditional update filters (a unique index cannot enforce uniqueness inside one document's array); invite accept marks the invite used and pushes the member in one `createRunInTransaction`. |
| 2026-11-28 | Invites: own collection `workspaceInvitations` in `workspace-domain` (same package as workspaces so accept can write both in one transaction), only a SHA-256 token hash stored, single use, 7-day expiry, bound to an email and a role. Listing and revoking invites use `member:invite`. |
| 2026-11-28 | Errors: `USER_UNAUTHORIZED` gains causes `not_a_member` and `email_mismatch`; `RESOURCE_CONFLICT` causes `last_owner`, `invite_expired`, `invite_used`, `already_member`; unknown token or another workspace's resource is `RESOURCE_NOT_FOUND`. |
| 2026-11-28 | Existing todos without `workspaceId` or `ownerId` are dropped from view, not migrated (local dev data); recorded in `docs/learnings.md`. |
| 2026-11-28 | UI: a user with no workspace sees a create-workspace prompt (no automatic personal workspace). The settings page is one route file, `routes/dashboard/workspace.tsx`; the invite accept page is a second, `routes/dashboard/invite.$token.tsx`, so the existing dashboard guard sends signed-out users to login and back. |
