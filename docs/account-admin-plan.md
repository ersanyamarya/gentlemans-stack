# Account and admin tabs in todo-ui

Two new dashboard pages in `apps/todo-ui` built on Better Auth's account, session and admin APIs. Account (any signed-in
user) covers the profile, password and active sessions. Admin (role `admin` only) covers user management: list, create,
role, ban, sessions, password and remove. When every phase is done, a dev admin can manage users from the browser, a
normal user never sees the Admin tab, and IAM tests prove the server refuses non-admins whatever the UI does.

## How to use this plan

- One phase per coordinator session, in order. Tick a task's box (`[ ]` → `[x]`) in the commit that finishes it.
- Branching: stay on `feat/todo-ui-i18n-and-iam-plan`, one commit per phase once its Done when checks pass, nothing
  pushed.
- **Model column:** Haiku 5.5 mechanical, Sonnet 5.5 normal implementation, Opus 5.5 only for:
  - Phase 1, IAM server side (tests and guards): a permission boundary. A wrong assumption about what Better Auth enforces
    would leave the UI's admin guard as the only protection, and a review of UI code would not catch that.
- **The coordinator runs on Sonnet 5.5 and never switches model** (the prompt cache is per model). Sonnet 5.5 rows run inline.
- **Haiku 5.5 and Opus 5.5 rows run as subagents** with the Agent tool's `model` set. The brief must stand alone: task
  row, files, "Done when" check and, for Opus 5.5, its reason. The coordinator reviews the diff, runs
  `pnpm nx run todo-ui:test` and `pnpm nx run iam-service:test`, then ticks the box.
- **Batch:** consecutive Haiku 5.5 rows on nearby files go to one subagent; a lone one-file Haiku 5.5 row runs inline.
  Subagents on the same files run one after another.
- A task runs in its own session (`start_session` with `model`, or `claude --model <id>`) only if the user wants to
  steer it.
- Ask before going beyond a phase's tasks. Log decisions and surprises in "Decisions log".

## Ground rules

- Stack: Nx + pnpm, TypeScript, TanStack Start + Router + Query in `apps/todo-ui`, Better Auth 1.7.28 in
  `services/iam-service`. Conventions from `CLAUDE.md`: factory functions, sorted keys, tabs, `pnpm fix` formats, docs
  change in the same commit.
- Layout: pages are one route file each under `apps/todo-ui/src/routes/dashboard/` (`account.tsx`, `admin.tsx`) with
  `staticData.nav`. Components go in `apps/todo-ui/src/features/account/` and `apps/todo-ui/src/features/admin/`.
  shadcn components go in `ui-libs/design-system` only, via `pnpm dlx shadcn@latest add -c ui-libs/design-system <names>`.
  Answer `n` to overwrite prompts, drop the bogus `cn` dependency it adds, and remove any hard-coded `--sidebar-*`
  colours it writes. Export new components from `ui-libs/design-system/src/index.ts`.
- All Better Auth calls go through `authClient` (`apps/todo-ui/src/lib/auth-client.ts`), wrapped in TanStack Query
  `useQuery`/`useMutation` as `features/todos/todo-list.tsx` does. Every user-facing string goes in both
  `apps/todo-ui/messages/en.json` and `de.json`.
- Testing: vitest + jsdom, specs next to the code. Mock `../lib/auth-client` (pattern in `src/routes/app.spec.tsx`), stub
  `window.matchMedia`, and cover each screen in en and de. IAM tests in `services/iam-service/__tests__/app.spec.ts` use
  `MongoMemoryReplSet` and must keep 80% branch coverage. Test users use `example.com` addresses.
- Safety: the UI guard is UX only; Better Auth's admin endpoints enforce the role. Passwords, session tokens and
  `set-auth-token` values are never logged, rendered or put in a URL. A session's token is used only as the argument to
  revoke it. Destructive actions (remove user, ban, set password, revoke one or all sessions) open a confirmation
  dialog. An admin cannot ban, remove or demote themselves, on the server and in the UI.
- Verify before coding (Context7, `/better-auth/better-auth`): `adminClient` import path, the `admin.listUsers` query
  fields (search, filter, sort, limit, offset), `listSessions` and `revokeSession` arguments, `changePassword`'s
  `revokeOtherSessions`, `banUser`'s `banExpiresIn` unit, and which self-actions the admin plugin already refuses.
- Known gap (backlog): `cookieCacheSeconds` delays bans, revocations and role changes on cookie requests until the
  cached cookie expires. Bearer requests see them at once.

## Phase 1: Foundations

**Value:** The UI knows the user's role, admin-only pages can be added and hidden, the needed shadcn components exist,
and IAM tests prove that non-admins are refused, that self-actions are blocked and that sensitive paths are rate limited.
**Done when:** `pnpm nx run iam-service:test` passes with new 403, self-action and 429 cases. `pnpm nx run todo-ui:test`
and `pnpm nx run todo-ui:typecheck` pass, including a spec showing the sidebar hides an admin-only entry for a `user` and
shows it for an `admin`. `pnpm check` is clean.

| Done | Task | Model |
|---|---|---|
| [x] | Add `adminClient()` from `better-auth/client/plugins` to `authClient` in `apps/todo-ui/src/lib/auth-client.ts`. Add `admin.*`, `listSessions`, `revokeSession`, `revokeOtherSessions`, `updateUser` and `changePassword` stubs to the auth-client mock in `src/routes/app.spec.tsx` so later specs can reuse it. | Sonnet 5.5 |
| [x] | Add `role` to `SessionUser` and to the parsed return in `apps/todo-ui/src/lib/session.ts`, so the `/dashboard` route context carries it. Extend the existing session spec or `app.spec.tsx` mock to include it. | Haiku 5.5 |
| [x] | Nav visibility: add optional `roles?: string[]` to `DashboardNav` in `features/dashboard/dashboard-nav.ts`. `useDashboardNav` reads the user from the `/dashboard` route context (`useRouteContext({ from: "/dashboard" })`) and drops entries whose `roles` exclude the user's role. Spec covers both roles. | Sonnet 5.5 |
| [x] | IAM server side in `services/iam-service`. Use Context7 to check which of self-ban, self-remove and self-demote (`set-role` on your own id) Better Auth 1.7.28 already refuses. For any it allows, add a `hooks.before` guard in `src/lib/auth.ts` that returns 400 with a clear code. Add `customRules` (no `/api/auth` prefix, like the existing keys) for `/change-password`, `/admin/set-user-password`, `/admin/ban-user`, `/admin/remove-user` and `/admin/create-user`. In `__tests__/app.spec.ts`, turn the set-role test (line 121) into a table that asserts exactly 403 for a non-admin on `list-users`, `create-user`, `set-role`, `ban-user`, `set-user-password`, `remove-user`, `list-user-sessions` and `revoke-user-sessions`. Add one test per self-action and one 429 test per new rule, following the sign-in test. Record the findings in the Decisions log. | Opus 5.5 |
| [x] | Add shadcn components to `ui-libs/design-system`: `table dialog alert-dialog select tabs switch label dropdown-menu pagination sonner avatar`. Apply the CLI quirk fixes from Ground rules, export them from `src/index.ts`, and mount `Toaster` once in `apps/todo-ui/src/routes/__root.tsx`. Run `pnpm nx run todo-ui:build`. | Haiku 5.5 |

## Phase 2: Account tab

**Value:** Any signed-in user can edit their name and image, change their password (optionally signing out other
sessions), and see and revoke their active sessions.
**Done when:** `pnpm nx run todo-ui:test` passes with specs for profile save, change password (with and without
revoking other sessions, plus a wrong current password error), session list, revoke one (after confirmation) and revoke
all others, in en and de. Manual check: with `pnpm nx run iam-service:serve` and `pnpm nx run todo-ui:dev`, sign in as the
local dev user in two browsers, revoke the other session from the first, and see the second one signed out once its
cookie cache expires.

| Done | Task | Model |
|---|---|---|
| [x] | Route `apps/todo-ui/src/routes/dashboard/account.tsx` (`staticData.nav` with `UserRound` icon, `m.nav_account`, order 80) with a page header and `Tabs` for Profile, Password and Sessions. Add en and de messages. | Sonnet 5.5 |
| [x] | `features/account/profile-form.tsx`: name and image URL inputs prefilled from `authClient.useSession()`, saved with `authClient.updateUser`, toast on success, inline error on failure. Spec. | Sonnet 5.5 |
| [x] | `features/account/password-form.tsx`: current, new and confirm inputs (`type="password"`, `autoComplete` set), a `Switch` for "sign out other sessions" passed as `revokeOtherSessions` to `authClient.changePassword`. Client-side match check, form cleared after success, the values never logged. Spec. | Sonnet 5.5 |
| [x] | `features/account/session-list.tsx`: `authClient.listSessions` in a `Table` (device from user agent, IP, created, expires, a "this device" badge on the current one). Revoke one with `revokeSession` and "sign out all others" with `revokeOtherSessions`, both behind an `AlertDialog`. The token is never rendered. Spec. | Sonnet 5.5 |

## Phase 3: Admin users list and create

**Value:** An admin sees an Admin tab with a searchable, filterable, sortable and paginated users table, and can create a
user with a role. A normal user never sees the tab and is redirected away from its URL.
**Done when:** `pnpm nx run todo-ui:test` passes with specs for the redirect of a `user`, the table (search, role and
banned filters, sort, next and previous page wired to `admin.listUsers` query arguments) and create user, in en and de.
Manual check: as the local dev admin the Admin tab lists users and creates one. As the local dev user the tab is absent
and `/dashboard/admin` redirects to `/dashboard`.

| Done | Task | Model |
|---|---|---|
| [x] | Route `apps/todo-ui/src/routes/dashboard/admin.tsx`: `beforeLoad` redirects to `/dashboard` unless `context.user.role === "admin"`, and `staticData.nav` has `Shield` icon, `m.nav_admin`, order 90 and `roles: ["admin"]`. Add en and de messages. Spec for the redirect. | Sonnet 5.5 |
| [x] | `features/admin/users-table.tsx`: `authClient.admin.listUsers` through `useQuery` keyed on its arguments. Debounced search on email or name, role and banned filters (`Select`), sortable name, email and created columns, `Pagination` using `limit`, `offset` and the returned `total`. Columns: name, email, role badge, banned badge, created. Empty and error states. Spec. | Sonnet 5.5 |
| [x] | `features/admin/create-user-dialog.tsx`: `Dialog` with name, email, password and role (`user` or `admin`) calling `authClient.admin.createUser`, then invalidating the users query. The password field is cleared on close and never logged. Spec. | Sonnet 5.5 |

## Phase 4: Admin per-user actions

**Value:** From each row an admin can change the role, ban (reason, optional expiry) or unban, view and revoke the
user's sessions, set a new password, and remove the user. The admin's own row offers none of the self-actions.
**Done when:** `pnpm nx run todo-ui:test` passes with a spec for each action (confirmation shown, the right `authClient.admin`
call made, the list refreshed) and one for the admin's own row with ban, remove and role change disabled, in en and de.
`pnpm nx run iam-service:test` still passes. Manual check with both servers running: as the dev admin, ban a test user
created in Phase 3 with a reason and expiry, see sign-in refused for it, unban, set its password and sign in with the new
one, list and revoke its sessions, then remove it. An already signed-in banned or revoked user is only signed out once its
cookie cache expires; that is the known gap, not a bug.

| Done | Task | Model |
|---|---|---|
| [x] | `features/admin/user-actions-menu.tsx`: a `DropdownMenu` per row that opens the dialogs below. Ban, remove and role change are disabled on the signed-in admin's own row, matching the server guard from Phase 1. | Sonnet 5.5 |
| [x] | `features/admin/role-dialog.tsx` (`admin.setRole` with a `Select`) and `features/admin/ban-dialog.tsx` (`admin.banUser` with reason and an optional expiry in days converted to `banExpiresIn`, or `admin.unbanUser` for a banned user). Both use a confirmation step, invalidate the users query and show a toast. Specs. | Sonnet 5.5 |
| [x] | `features/admin/user-sessions-dialog.tsx`: `admin.listUserSessions` in a `Table`, revoke one with `admin.revokeUserSession` and all with `admin.revokeUserSessions`, each behind an `AlertDialog`. Tokens are never rendered. Spec. | Sonnet 5.5 |
| [x] | `features/admin/set-password-dialog.tsx` (`admin.setUserPassword`, new and confirm fields, cleared on close) and `features/admin/remove-user-dialog.tsx` (`admin.removeUser`, the user's email must be typed to confirm). Specs. | Sonnet 5.5 |

## Phase 5: Review and docs

**Value:** The change is reviewed for security and drift, and the docs describe what shipped.
**Done when:** `pnpm verify` and `pnpm nx run-many -t test --all` pass, `node scripts/docs-lint.mjs` is clean, and
`git grep` finds no password or personal email address in the diff.

| Done | Task | Model |
|---|---|---|
| [x] | Review the branch diff with `/code-review` and `/security-review` (logging of secrets, token rendering, confirmation dialogs, self-action guards, rate-limit keys), then fix what they find. | Sonnet 5.5 |
| [x] | Docs: document the Account and Admin pages, the `roles` nav field and the admin redirect in `apps/todo-ui/README.md`. Update the root `README.md` only if commands or layout changed. In `docs/backlog.md` "Not planned", delete "An admin UI", reword "Dashboard pages beyond Todos (tenants, settings, profile)" to drop profile, and reword the shadcn components line. Add tool quirks found on the way to `docs/learnings.md` (newest first). Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Out of scope

- Impersonation (`admin.impersonateUser`, stop impersonating).
- Deleting your own account, changing email, email verification and resend (mail callbacks only log).
- Linked social accounts, two-factor, passkeys.
- Custom roles and permissions (Better Auth access control), roles beyond `user` and `admin`.
- Tenancy and organizations.
- `@tanstack/react-table` or a generic data-table abstraction; the plain shadcn `Table` with server-side paging is enough.
- Closing the cookie-cache delay on bans and revocations (stays in the backlog's known gaps).
- An image upload; the profile takes an image URL.

## Decisions log

| Date | Decision |
|---|---|
| 2026-11-28 | Scope is option 1 as agreed: Account tab (profile, password, sessions) and Admin tab (users table, create, role, ban, sessions, password, remove). Everything else is in Out of scope. |
| 2026-11-28 | Branching: one commit per phase on `feat/todo-ui-i18n-and-iam-plan`, nothing pushed. |
| 2026-11-28 | Self-ban, self-remove and self-demote are refused on the server (Better Auth's own check or a `hooks.before` guard) and disabled in the UI. The Phase 1 IAM task records which of the two applies to each. |
| 2026-11-28 | Admin visibility is a `roles` field on `staticData.nav` plus a `beforeLoad` redirect in the admin route. Both are UX only; Better Auth enforces the role and IAM tests prove it. |
| 2026-11-28 | Sensitive paths get their own `customRules`: change password, set user password, ban, remove, create user. |
| 2026-11-28 | The plan names no account email or password; manual checks use the local dev admin and dev user accounts. |
| 2026-11-28 | Self-action findings (Phase 1): Better Auth already refuses self-ban and self-remove (400 `YOU_CANNOT_BAN_YOURSELF`, `YOU_CANNOT_REMOVE_YOURSELF`). It allows changing your own role, so a `hooks.before` guard returns 400 `CANNOT_CHANGE_OWN_ROLE` on `set-role` and `update-user`. The guard resolves the session through `auth.api.getSession` so bearer clients are covered. |
| 2026-11-28 | The Phase 1 sidebar spec for an admin-only entry lands in Phase 3, because the admin route is the first entry that uses `roles`. |
| 2026-11-28 | shadcn quirks this time: the CLI wrote a `cn` package import (repointed to `lib/utils`) and `next-themes` in `sonner.tsx` (switched to the design system's `useTheme`). `sonner` is in the pnpm catalog. `dialog.tsx` and `pagination.tsx` join the biome override for generated files. |
| 2026-11-28 | Role and banned filters share one select, because Better Auth's `list-users` takes a single filter per query. Selects are native `<select>` (`components/native-select.tsx`), not Radix, so they are accessible and testable in jsdom; the unused shadcn `select` and `pagination` files were removed and paging uses Previous and Next buttons. The users query keeps the previous page while the next loads. |
| 2026-11-28 | Phase 5 review (secrets, tokens, dialogs, guards, rate limits) found nothing to fix: no password, session token or cookie is logged or rendered (a token is only compared and passed to the revoke call), every destructive action confirms, and the manual API check against the rebuilt IAM showed create, ban (sign-in refused as `BANNED_USER`), unban, set password, remove, and the self-ban and self-role refusals. |
