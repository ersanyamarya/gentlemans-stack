# todo-ui

Generated TanStack Start SSR application with Paraglide URL localization, Tailwind CSS v4, Vitest, and Nitro's standalone Node server output.

- Locales: en, de (base: en)
- Design system: design-system

## Routes

| Path | Page |
| --- | --- |
| `/` | Public landing page. Signed out it links to `/login` and `/login?mode=sign-up`; signed in it links to `/dashboard`. |
| `/login` | Sign in and sign-up (`?mode=sign-up`). `?redirect=` is honoured only for same-origin paths (`src/lib/safe-redirect.ts`). |
| `/forgot-password` | Asks IAM for a reset mail. It shows the same answer for every address. |
| `/reset-password`, `/verify-email` | Opened from a mail, with the token in `#token=`, which the page removes from the address bar. Verifying needs a click, so a mail scanner that opens the link changes nothing (`src/features/recovery/`). |
| `/design` | Design tokens and a Sidebar sample. |
| `/dashboard` | Protected layout route (signed-out visitors go to `/login?redirect=…`, in the same locale): shadcn Sidebar, header with the theme toggle, and an `<Outlet />`. Its index redirects to `/dashboard/todos`. |
| `/dashboard/todos` | The todos of the active workspace, each with who added it (the owner id resolved to a name from the workspace members; "you" for the caller, "a former member" when the member is gone) (`src/features/todos/todo-list.tsx`). |
| `/dashboard/settings` | Settings, in parts chosen with tabs. **Account** (everyone, `/account`): five sections with `SectionNav` (`?section=`): profile (name, email, image), security (password, two-factor with an authenticator app, passkeys), sessions (list and revoke), linked accounts (GitHub, Discord) and delete account (`src/features/account/`). **Workspace** (`/workspace`, shown only to a workspace owner or admin, or to someone with no workspace yet): a Create workspace button, then Members (role and remove), Invites (create a copy-paste link, shown once, and revoke) and General (rename, transfer ownership, delete), each control shown by the caller's role through `isRoleAllowed` (`src/features/workspace-settings/`). Reached from the profile menu. The workspace switcher is at the top of the sidebar (`src/features/workspaces/`), under the app name, which links to the landing page. Invitations addressed to the signed-in email show as a banner at the top of the dashboard with a Join button (`invitations.listMine`, `acceptMine`), and as Pending rows in Members for people who can invite. `/dashboard/account` and `/dashboard/workspace` redirect here. |
| `/dashboard/admin` | Admins only: a users table (search by email, role or banned filter, sort, paging) with create user and a per-row menu for role, ban or unban, a user's sessions, set password and remove (`src/features/admin/`). Not offered for your own row: ban, remove and role change. |
| `/dashboard/invite#token=` | Accepts a workspace invite: a Join button calls `invitations.accept`, then makes that workspace active. The token is in the fragment, which no server sees, and the page takes it out of the address bar. A signed-out visitor is sent to login by the dashboard guard and comes back with the fragment. |

Every path also exists under `/de/`.

## Login

The browser talks to iam-service through Better Auth's client (`src/lib/auth-client.ts`). The session is an httpOnly cookie set by IAM, so it never appears in `document.cookie`; requests use `credentials: "include"`.

The cookie reaches IAM only when both are on the same site (same registrable domain, or one reverse proxy; `localhost` ports count as one site). IAM must list this app's origin in `IAM_SERVICE_TRUSTED_ORIGINS`, which also drives its CORS allow-list. todo-service calls send the same cookie (`credentials: "include"`).

**The guard** is `beforeLoad` on `src/routes/dashboard.tsx`: it calls the `getSession` server function (`src/lib/session.ts`), which forwards the request's `Cookie` header to iam-service's `GET /api/auth/get-session` and treats an error as signed out, except a 429, which shows the error screen with a retry. Every sub-route inherits it, on SSR and on client navigation. It is UX only; it protects nothing on the server.

**Admin-only pages.** set `roles: ["admin"]` in `staticData.nav` to hide the sidebar entry from other roles, and add a `beforeLoad` that redirects when `context.user.role !== "admin"` (see `src/routes/dashboard/admin.tsx`). Both are UX only: iam-service's admin endpoints refuse a non-admin, and refuse self-ban, self-remove and changing your own role (`services/iam-service/README.md`). A ban, a revoked session or a role change reaches a browser that still holds its cookie only after `IAM_SERVICE_SESSION_COOKIE_CACHE_SECONDS`.

**Add a dashboard page.** create one route file `src/routes/dashboard/<name>.tsx` with `staticData: { nav: { icon, label: () => m.<key>(), order } }`. The sidebar builds its menu from the routes that carry `staticData.nav` (see `src/features/dashboard/dashboard-nav.ts`), so nothing else changes. Add the label to `messages/en.json` and `messages/de.json`.

## Configuration

The browser reads `VITE_IAM_SERVICE_URL`; the server-side guard reads `IAM_SERVICE_URL`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_IAM_SERVICE_URL` | `http://localhost:33001` | Origin of iam-service. |
| `VITE_TODO_SERVICE_URL` | `http://localhost:33002` | Origin of todo-service. |
| `VITE_OTEL_COLLECTOR_URL` | `http://localhost:4318` in development, unset otherwise | OpenTelemetry Collector for browser traces, errors and Web Vitals. Unset in a production build sends nothing. |
| `IAM_SERVICE_URL` | `VITE_IAM_SERVICE_URL`, else `http://localhost:33001` | Server-side origin of iam-service that `getSession` asks (see The guard). |

In production the `VITE_` URLs are built into the image. [`cloud-run.config.sh`](cloud-run.config.sh) requires them as https
URLs; [the Cloud Run guide](../../platforms/gcp/cloud-run/README.md#the-three-services-of-the-stack) has the addresses.

## Tests

The `test` target runs the Vitest suite under `src/` (jsdom, no services).

The `e2e` target runs the Playwright specs in `e2e/` (chromium only) against real services. CI runs it on every pull
request (see [CI and CD](../../docs/ci-cd.md)). It is not cached and is not part of `test` or `pnpm verify`.

1. Once per machine: `pnpm exec playwright install chromium`.
2. Set `E2E_PASSWORD` (at least 8 characters) in the root `.env` (gitignored) or the shell. Never commit it.
3. Start Mongo, Redis and Mailpit (the recovery specs read its mail) with `pnpm infra:up`. Running `iam-service` (port 33001), `todo-service` (port 33002) and `todo-ui`
   (port 4200) servers are reused; missing ones are started by Playwright.

`e2e/global-setup.ts` signs up a throwaway `e2e-<timestamp>@example.com` user through IAM's `/api/auth/sign-up/email` and
saves its session cookies to `e2e/.auth/` (gitignored). The account password spec signs up its own user, so no shared
login is ever changed. Traces, videos and the HTML report are off because they record typed password values. IAM allows
5 sign-ins, 3 reset requests and 3 resets per minute per IP, so wait a minute between back-to-back runs. Creating a
workspace and creating a todo are each limited to 30 per minute per IP, so a todo spec is one flow over one workspace, not one
workspace per assertion.

After the run, `e2e/global-teardown.ts` deletes every account it created, with its todos and workspaces, through the same API the
app uses (a session file per account is kept under `e2e/.auth/created/` until then). A spec that changes its user's password
deletes that user itself, because the change ends the session the teardown holds. IAM's `/delete-user` limit (3 a minute) is raised
for the server Playwright starts, like the sign-up limit; a server you started yourself keeps the default and may answer 429.
Teardown problems are printed as a warning and do not fail the run.

## Accessibility, size budget and Content-Security-Policy

- **Accessibility.** `e2e/accessibility.spec.ts` scans the login and recovery pages and the todo list with axe (WCAG 2 A and AA tags) and
  fails on serious or critical violations. A sidebar button keeps the visible name (its `aria-label` was dropped), because
  an accessible name that does not contain the visible text fails `label-content-name-mismatch`.
- **Size.** `budget.json` caps the gzip size of the built JavaScript and CSS under `.output/public`. `pnpm nx build todo-ui`
  then `node scripts/checks/check-bundle-size.mjs todo-ui` prints each budget and exits non-zero over one. To raise a budget on
  purpose, edit the number and say why in the pull request. `lighthouserc.json` sets the Lighthouse floors CI enforces on
  the landing page (accessibility, best practices and SEO at 0.9; performance warns below 0.5).
- **Content-Security-Policy.** The root route's `headers` send a per-request nonce policy (`src/lib/csp.ts`) plus
  `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` and `X-Content-Type-Options`. The router's
  `ssr.nonce` puts the same nonce on every inline script. Scripts allow only `self`, the nonce and `strict-dynamic`; styles
  allow `unsafe-inline` because React renders `style` attributes and sonner injects a `<style>` element. Zod's code
  generation would need `eval`, so an inline script sets Zod's `jitless` flag before the app loads. The dev server sends no
  policy (Vite's error page uses `eval`), so `e2e/csp.spec.ts` runs only with `E2E_CSP=1` against the production build:
  `pnpm nx build todo-ui`, then `PORT=4200 node apps/todo-ui/.output/server/index.mjs`, then
  `cd apps/todo-ui && E2E_CSP=1 pnpm exec playwright test csp.spec.ts`. CI does this in the `e2e` job. A new third-party
  origin the browser calls must be added to `connect-src` in `src/routes/__root.tsx`.

## Commands

```bash
pnpm nx run todo-ui:typecheck       # type-check the app and the e2e specs
pnpm nx run todo-ui:test            # run the Vitest suite
pnpm nx run todo-ui:dev             # run locally
node tools/capture/src/cli.ts run --app todo-ui  # screenshots and a clip on made-up data (docs/capture.md)
pnpm nx run todo-ui:build           # build the Nitro output
pnpm nx run todo-ui:e2e             # run the Playwright end-to-end tests (see Tests)
pnpm nx run todo-ui:generate-i18n   # compile the Paraglide messages
pnpm nx run todo-ui:docker:build    # build the runtime image
pnpm nx run todo-ui:docker:run      # run the runtime image
```
