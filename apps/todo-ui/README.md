# @gentlemans-stack/todo-ui

Generated TanStack Start SSR application with Paraglide URL localization, Tailwind CSS v4, Vitest, and Nitro's standalone Node server output.

- Locales: en, de (base: en)
- Design system: @gentlemans-stack/design-system

## Routes

| Path | Page |
| --- | --- |
| `/` | Public landing page with sign-in and sign-up calls to action (they go to `/dashboard` until login exists). |
| `/design` | Design tokens and a Sidebar sample. |
| `/dashboard` | Layout route: shadcn Sidebar, header with the theme toggle, and an `<Outlet />`. Its index redirects to `/dashboard/todos`. |
| `/dashboard/todos` | The todo list (`src/features/todos/todo-list.tsx`). |

Every path also exists under `/de/`.

**Add a dashboard page:** create one route file `src/routes/dashboard/<name>.tsx` with `staticData: { nav: { icon, label: () => m.<key>(), order } }`. The sidebar builds its menu from the routes that carry `staticData.nav` (see `src/features/dashboard/dashboard-nav.ts`), so nothing else changes. Add the label to `messages/en.json` and `messages/de.json`.

## Commands

- `pnpm nx dev todo-ui` — run locally.
- `pnpm nx test todo-ui` — run tests.
- `pnpm nx typecheck todo-ui` — type-check the app.
- `pnpm nx build todo-ui` — build the Nitro output.
- `pnpm nx docker:build todo-ui` — build the runtime image.
