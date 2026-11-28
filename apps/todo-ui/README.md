# @gentlemans-stack/todo-ui

Generated TanStack Start SSR application with Paraglide URL localization, Tailwind CSS v4, Vitest, and Nitro's standalone Node server output.

- Locales: en, de (base: en)
- Design system: @gentlemans-stack/design-system

## Routes

| Path | Page |
| --- | --- |
| `/` | Public landing page. Signed out it links to `/login` and `/login?mode=sign-up`; signed in it links to `/dashboard`. |
| `/login` | Sign in and sign-up (`?mode=sign-up`). `?redirect=` is honoured only for same-origin paths (`src/lib/safe-redirect.ts`). |
| `/design` | Design tokens and a Sidebar sample. |
| `/dashboard` | Layout route: shadcn Sidebar, header with the theme toggle, and an `<Outlet />`. Its index redirects to `/dashboard/todos`. |
| `/dashboard/todos` | The todo list (`src/features/todos/todo-list.tsx`). |

Every path also exists under `/de/`.

## Login

The browser talks to iam-service through Better Auth's client (`src/lib/auth-client.ts`). The session is an httpOnly cookie set by IAM, so it never appears in `document.cookie`; requests use `credentials: "include"`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_IAM_SERVICE_URL` | `http://localhost:3001` | Origin of iam-service. |

The cookie reaches IAM only when both are on the same site (same registrable domain, or one reverse proxy; `localhost` ports count as one site). IAM must list this app's origin in `IAM_SERVICE_TRUSTED_ORIGINS`, which also drives its CORS allow-list. Todo calls still send the dev bearer until tenants arrive.

**Add a dashboard page:** create one route file `src/routes/dashboard/<name>.tsx` with `staticData: { nav: { icon, label: () => m.<key>(), order } }`. The sidebar builds its menu from the routes that carry `staticData.nav` (see `src/features/dashboard/dashboard-nav.ts`), so nothing else changes. Add the label to `messages/en.json` and `messages/de.json`.

## Commands

- `pnpm nx dev todo-ui` — run locally.
- `pnpm nx test todo-ui` — run tests.
- `pnpm nx typecheck todo-ui` — type-check the app.
- `pnpm nx build todo-ui` — build the Nitro output.
- `pnpm nx docker:build todo-ui` — build the runtime image.
