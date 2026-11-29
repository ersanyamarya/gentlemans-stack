# Form system follow-up

Follow-up work after the form system in `ui-libs/design-system` and its `apps/todo-ui` migration (commits up to
553b6bc). The live forms get checked in a browser first. Then the plan removes the dialog boilerplate in todo-ui, adds
validation modes and drag-to-reorder to the form registry, and ships new design-system components: MultiSelect, Tags,
ConfirmDialog, EmptyState, DataTable and FormWizard. It ends with a Playwright suite for the main form flows. When every
phase is done, todo-ui dialogs share one submit hook, its lists render through `DataTable` and `EmptyState`, and
`pnpm nx run todo-ui:e2e` covers login, create workspace, bulk invite and account password.

## How to use this plan

- One phase per coordinator session, in order. Tick a task's box (`[ ]` → `[x]`) when its check passes.
- Branching: work directly on the current branch, `main`. No branches or worktrees. A phase ends at **verified**: its
  Done when checks pass and the boxes are ticked. Then the coordinator stops and asks the user. The user triggers the
  commit (one commit per phase). Never commit or push unless the user says so.
- **Model column:** claude-haiku-5-5 is for mechanical rows and claude-sonnet-5-5 for normal implementation.
  claude-opus-5-5 is used only for:
  - Phase 3, validation modes in the form registry. It changes the error gate in `useFieldError`, which every bound
    field uses. Phase 7's FormWizard builds its per-step validation on it. If the default changes by accident (errors
    showing before touch, or not after a failed submit), every existing form regresses quietly. That is cross-cutting
    design that is expensive to redo.
  - Phase 8, the Playwright auth setup. It handles a test password and session cookies: it reads them from env vars,
    creates a throwaway user and writes a `storageState` file. A mistake leaks a credential into the repo or a log, or
    lets the password test lock out the shared login. That is security-sensitive and hard to catch in review.
- **The coordinator runs on claude-sonnet-5-5 and never switches model** (the prompt cache is per model).
  claude-sonnet-5-5 rows run inline.
- **claude-haiku-5-5 and claude-opus-5-5 rows run as subagents** with the Agent tool's `model` set. The brief must stand
  alone: task row, files, "Done when" check and, for claude-opus-5-5, its reason. The coordinator reviews the diff, runs
  `pnpm nx run-many -t typecheck,test,build-storybook -p design-system todo-ui`, then ticks the box.
- **Batch:** consecutive claude-haiku-5-5 rows on nearby files go to one subagent. A lone one-file claude-haiku-5-5 row
  runs inline. Subagents on the same files run one after another.
- A task runs in its own session (`start_session` with `model`, or `claude --model <id>`) only if the user wants to
  steer it.
- Ask before going beyond a phase's tasks. Log decisions and surprises in "Decisions log".

## Ground rules

- **Stack:**
  - Nx and pnpm monorepo, React 19, Tailwind v4, shadcn new-york on `radix-ui`, Zod 4 and TanStack Form
    (`@tanstack/react-form` ^1.33.6 in the catalog).
  - `@gentlemans-stack/design-system` is source-only: `exports` point at `./src/*.ts`, and the `./form` subpath is
    `src/form/index.ts`.
- **Layout:**
  - shadcn output goes to `ui-libs/design-system/src/components/ui/`, added only with
    `pnpm dlx shadcn@latest add <item> -c ui-libs/design-system`. Answer `n` to overwrite prompts.
  - Field components go to `src/components/fields/<name>-field.tsx`. Other components go to `src/components/ui/<name>.tsx`.
    Each gets a `.stories.tsx` and a `.spec.tsx` beside it and is exported from `src/index.ts`.
  - Form-library code goes to `src/form/`. App hooks and schemas go to `apps/todo-ui/src/lib/`.
- **Design-system boundary:**
  - Components take props only: no i18n, no oRPC, no TanStack Query. Every user-facing string is a prop.
  - Only files under `src/form/` may import `@tanstack/react-form`.
  - New headless libraries (`@tanstack/react-table`, a drag library) need a placement decision logged in Decisions log.
    The choice is the root export or their own subpath, following the "vendor SDK behind its own subpath" rule in
    `CLAUDE.md`.
  - Stories go under `Inputs/`, `Overlays/` or `Display/`.
- **Dependencies:** every external dependency goes in three places: the catalog in `pnpm-workspace.yaml`, the owning
  package's `package.json` as `catalog:`, and root `package.json` `devDependencies` as `catalog:`. Then run
  `pnpm install`. After any `shadcn add`, move the versions it wrote into the catalog.
- **Code style:**
  - Factory functions, never classes. Sorted object keys, tabs, 132-character lines.
  - Biome via ultracite. Rules that bite: `noJsxPropsBind` (extract handlers into `useCallback`, objects into
    constants or `useMemo`), `noUnnecessaryConditions`, `noLeakedRender` (ternary with `null`, never `&&`), `useAwait`
    and `noIncrementDecrement`.
  - `pnpm fix` reorders keys, and the Write/Edit hook runs it.
- **App strings:** every todo-ui string is a Paraglide message (`m.*`) added to both `apps/todo-ui/messages/en.json` and
  `apps/todo-ui/messages/de.json`. Zod messages stay `error` functions (`apps/todo-ui/src/lib/form-schemas.ts` has the
  pattern).
- **Testing:**
  - Vitest with jsdom and `@testing-library/react`. Each spec calls `afterEach(cleanup)` and uses no jest-dom matchers.
    `ui-libs/design-system/src/components/ui/action-button.spec.tsx` is the pattern, and
    `src/form/form.spec.tsx` is the pattern for registry tests.
  - Existing todo-ui specs must keep passing unchanged unless a task says otherwise.
- **Checks per phase:**
  - `pnpm nx run-many -t typecheck,test,build-storybook -p design-system todo-ui`
  - `pnpm exec biome check ui-libs/design-system apps/todo-ui` and `pnpm check` (ultracite, type-aware rules)
  - `node scripts/docs-lint.mjs`
- **Docs in the same change:**
  - `ui-libs/design-system/README.md`: every new component, prop or subpath.
  - `CLAUDE.md` "Conventions" Forms line: new `field.*` names, `useFormDialog`, validation modes.
  - `docs/forms-plan.md` Decisions log: one line per finished phase pointing at this plan.
  - Root `README.md`: commands and env vars (Phase 8).
  - `docs/learnings.md`: tool quirks hit along the way.
- **Safety:**
  - The local test login is used only for browser checks. Ask the user for it at run time.
  - Never write a password into any file, doc, spec, fixture, commit message or log. Playwright reads it from an env var.
  - The two test invites are revoked only in the local workspace "Form pilot check". Confirm with the user before
    revoking.
- **Facts to verify before coding:**
  - Context7 `/tanstack/form`: field-level `validators` (`onBlur`, `onChange`, `onSubmit`) and
    `field.state.meta.isBlurred` versus `isTouched`.
  - Context7 `/tanstack/table` (DataTable), dnd-kit docs (Phase 3), and Playwright `webServer`, `globalSetup` and
    `storageState`.
  - shadcn MCP: `data-table` example, `table`, `command`, `popover`, `badge`.

## Phase 1: Browser check of the live forms

**Value:** the migrated forms are confirmed working against real services. Any bug found is logged before refactors
start, so later regressions are easy to tell apart.
**Done when:**
- Every form below has been submitted in the browser, both valid and invalid, and the result is noted in Decisions log.
- The invite partial-failure path has been observed: only the failed rows stay, and the created links show after a retry.
- The two test invites are revoked.
- `pnpm check` and `pnpm exec biome check ui-libs/design-system` report no issues.

| Done | Task | Model |
|---|---|---|
| [x] | Run `pnpm check` and `pnpm exec biome check ui-libs/design-system`. At 553b6bc both are expected to be clean: `ui/field.tsx` already uses `uniqueErrors.length === 1`, and its error list is a ternary, not `&&`. If either reports an issue in `field.tsx`, apply the smallest edit Biome suggests (shadcn file), with no reshaping. Otherwise change nothing and log "clean". | claude-haiku-5-5 |
| [x] | Start `pnpm nx serve iam-service` (port 3001) and `pnpm nx dev todo-ui` (port 4200) with `preview_start`, and sign in with the local test login the user gives at run time. For each of the ban (`admin/ban-dialog.tsx`), role, set-password, account password (`account/password-form.tsx`) and create-user dialogs: submit empty or invalid values (inline errors appear only after touch or submit, and the dialog stays open), then valid values (success toast, dialog closes, list refreshes). Switch to `/de` once and check that one validation message is German. Log each result. Fix nothing in this phase: log bugs as new rows for Phase 2. | claude-sonnet-5-5 |
| [ ] | In workspace "Form pilot check", open the invite dialog (`workspace-settings/invite-dialog.tsx`). Add one row whose invite fails on the server (an email that already has a pending invite, such as `grace@example.com`) and one that succeeds. Check four things: only the failed row stays, the error toast shows, the created row's link is kept, and a retry after fixing the row reaches the "ready" view with both links. Then, after the user confirms, revoke the invites for `grace@example.com` and `ada@example.com` in the Invites tab. Log the result. | claude-sonnet-5-5 |

## Phase 2: useFormDialog and shared invite schema

**Value:** a todo-ui dialog submit is one hook call instead of a hand-written try/catch, and the invite email and role
rules live with the other schema builders.
**Done when:**
- `apps/todo-ui/src/lib/use-form-dialog.spec.ts` passes. It covers four cases: success resets and closes, failure keeps
  the values and stays open, `reset: false` skips the reset, and the error is not rethrown.
- No dialog listed below still contains `try {` around a mutation.
- The checks per phase pass.

| Done | Task | Model |
|---|---|---|
| [x] | `apps/todo-ui/src/lib/use-form-dialog.ts`: `useFormDialog({ onDone?, reset?, submit })` returns an `onSubmit` for `useAppForm`. `submit(value)` returns a Promise, `reset` defaults to true, and `onDone` is for callers whose mutation does not close the dialog itself. The returned handler takes `{ formApi, value }`, typed structurally as `{ formApi: { reset: () => void }; value: V }` so it fits any `useAppForm`. It awaits `submit`, then resets if asked, then calls `onDone`. It swallows the rejection (the mutation's `onError` or the inline alert already reports it), so the form stays filled for a retry. Spec as in Done when. | claude-sonnet-5-5 |
| [x] | Move these onto `useFormDialog`, keeping each one's error reporting: `workspaces/create-workspace-dialog.tsx` (reset on), `account/password-form.tsx` (reset on, inline alert stays), and `account/profile-form.tsx`. Also move `admin/role-dialog.tsx`, `admin/ban-dialog.tsx`, `admin/set-password-dialog.tsx` and `admin/create-user-dialog.tsx`. Those four keep `useAdminAction`, which toasts and closes, so pass `submit: setRole.mutateAsync`-style and no `onDone`. Leave `invite-dialog.tsx` alone: its partial-failure flow keeps only failed rows. Existing specs keep passing. | claude-sonnet-5-5 |
| [x] | Move the invite row schema out of `workspace-settings/invite-dialog.tsx` into `apps/todo-ui/src/lib/form-schemas.ts`. `inviteEmail()` wraps `email({ max: INVITE_EMAIL_MAX_LENGTH })`, `invitableRole()` wraps `z.enum(INVITABLE_ROLES)`, and `inviteRowsSchema({ max })` holds the array plus the duplicate-email `superRefine`. Turn its `message: m.ws_invite_duplicate()` into a message evaluated per issue if Zod allows, or keep it inside `superRefine`, which already runs per validation. `members-tab.tsx` role options may reuse the `invitableRole` values. Invite dialog specs keep passing. | claude-sonnet-5-5 |
| [x] | Docs: `CLAUDE.md` Forms convention (dialog submits use `useFormDialog` from `apps/todo-ui/src/lib/use-form-dialog.ts`) and the schema-pattern comment at the top of `form-schemas.ts` (the invite builders). Add a line to the `docs/forms-plan.md` Decisions log. Run `node scripts/docs-lint.mjs`. | claude-haiku-5-5 |

## Phase 3: Validation modes and drag-to-reorder

**Value:** a form or field can validate on blur, change or submit, without changing any current form. Array rows can
be dragged as well as moved with the arrow buttons.
**Done when:**
- `src/form/form.spec.tsx` has cases for each mode: blur (no error while typing, error after blur), change, and submit
  (no error until submit). A default case proves the current behaviour is unchanged.
- `array-field.spec.tsx` covers the drag reorder calling `onMove(from, to)`, and the up/down buttons still work.
- Stories `Form/ValidationModes` and `ArrayField/Draggable` exist.
- The checks per phase pass.

| Done | Task | Model |
|---|---|---|
| [x] | Validation modes in `ui-libs/design-system/src/form/`. Verify first with Context7: TanStack Form field-level `validators` on `form.AppField` already run on blur, change or submit, and `meta.isBlurred` differs from `isTouched`. Add an optional `showErrors` prop, `"blur"` or `"change"` or `"submit"`, read by `useFieldError` in `field-error.ts`. Blur shows errors once `isBlurred` is set, change once `isTouched` is set, submit once `submissionAttempts` is above 0. With no prop, keep the current rule: touched or submission attempted. Thread the prop through every `Bound*` field in `bound-fields.tsx` without widening the `Bound<P>` omit list for callers. Document the pairing with field-level `validators` in the `use-app-form.ts` doc comment. Specs as in Done when, plus a `form.stories.tsx` `ValidationModes` story. | claude-opus-5-5 |
| [x] | Decide the drag mechanism for `src/components/fields/array-field.tsx`. Compare native HTML5 drag events with dnd-kit (Context7: current package, sortable list, React 19 support, size). Criteria: pointer and touch support, no new dependency if native is good enough, and the up/down buttons stay as the keyboard path. Log the choice and its placement (root export or subpath) in Decisions log. If dnd-kit wins, add it through the catalog, the package and root `devDependencies`. | claude-sonnet-5-5 |
| [x] | Implement drag reorder in `ArrayField`. Add a grip handle per row (lucide `GripVertical`, `aria-hidden`; the buttons remain the accessible control), shown when `reorderable` is set. A drop calls the existing `onMove(from, to)`, so the keys held inside the shell move with the row and `BoundArrayField` needs no change. Add an optional `dragLabel` prop for the handle's `title`, props only. Spec and `Draggable` story as in Done when. | claude-sonnet-5-5 |
| [x] | Docs: `ui-libs/design-system/README.md` (the `showErrors` prop and field-level validators, ArrayField drag), the `CLAUDE.md` Forms line, and a line in the `docs/forms-plan.md` Decisions log. Run `node scripts/docs-lint.mjs`. | claude-haiku-5-5 |

## Phase 4: MultiSelect and Tags fields

**Value:** forms can pick several options from a list, or enter free-form tags, through `field.MultiSelect` and
`field.Tags`.
**Done when:**
- `multi-select-field.spec.tsx` and `tags-field.spec.tsx` pass.
- `form.spec.tsx` has one case per new bound field.
- Stories under `Inputs/` build.
- The checks per phase pass.

| Done | Task | Model |
|---|---|---|
| [x] | `src/components/fields/multi-select-field.tsx`: `MultiSelectField`. Its value is a string array and it takes the shared `FieldBaseProps`. It renders a Popover trigger that shows the selected labels as `Badge`s, and a `Command` list with a check per selected option, following `ui/combobox.tsx`. Props: `options`, `placeholder`, `searchPlaceholder`, `emptyLabel`, `removeLabel` (the `aria-label` of each badge's remove button), `max?`. Spec: toggling options, removing a badge, `max` disables unselected options, and the error renders. Stories: Default, WithDescription, Invalid, Disabled. | claude-sonnet-5-5 |
| [x] | `src/components/fields/tags-field.tsx`: `TagsField`. Its value is a string array. It is an Input where Enter or comma adds the trimmed text as a tag, Backspace on an empty input removes the last tag, and duplicates are ignored. `suggestions?` opens a Popover+Command list filtered by the typed text. Props: `placeholder`, `removeLabel`, `max?`, `maxLength?`, `suggestions?`, `emptyLabel?`. Spec: add with Enter and with comma, the Backspace remove, duplicates, picking a suggestion, and `max`. Stories as above plus WithSuggestions. | claude-sonnet-5-5 |
| [x] | Register `BoundMultiSelectField` and `BoundTagsField` in `src/form/bound-fields.tsx` (`useFieldContext<string[]>()`) and in `src/form/use-app-form.ts` as `MultiSelect` and `Tags`, updating its doc comment. Export both fields and their props types from `src/index.ts`. Add one `form.spec.tsx` case each. | claude-haiku-5-5 |
| [x] | Docs: `ui-libs/design-system/README.md` fields list, the `CLAUDE.md` Forms line (`field.MultiSelect` and `field.Tags`), and a line in the `docs/forms-plan.md` Decisions log. Run `node scripts/docs-lint.mjs`. | claude-haiku-5-5 |

## Phase 5: ConfirmDialog and EmptyState

**Value:** the destructive dialogs where the user types the name to confirm, and the empty-list text, each become one
design-system component instead of copies in todo-ui.
**Done when:**
- `confirm-dialog.spec.tsx` and `empty-state.spec.tsx` pass.
- `remove-user-dialog.tsx` and the delete dialog in `general-tab.tsx` use `ConfirmDialog`.
- The five empty-list spots render `EmptyState`.
- The checks per phase pass.

| Done | Task | Model |
|---|---|---|
| [x] | `src/components/ui/confirm-dialog.tsx`: `ConfirmDialog` is a controlled Dialog. Props: `open`, `onOpenChange`, `title`, `description?`, `confirmLabel`, `onConfirm` (async, shown pending through `ActionButton`), `variant?` (default `destructive`), and an optional `typeToConfirm: { label, value }`. That last prop renders a labelled Input, and the confirm button stays disabled until the typed text equals `value`; the typed text resets when the dialog closes. Do not duplicate `ActionButton`'s `confirm` prop, which stays the one-click confirm. Spec: disabled until typed, `onConfirm` runs once, pending state. Stories under `Overlays/`. Export from `src/index.ts`. | claude-sonnet-5-5 |
| [x] | `src/components/ui/empty-state.tsx`: `EmptyState` with `title`, `description?`, `icon?` (a ReactNode) and `action?` (a ReactNode). A muted, centred plain block with no `role`, so screen readers read it as content. Spec: renders title, description and action. Stories under `Display/`. Export from `src/index.ts`. | claude-sonnet-5-5 |
| [x] | Adopt in todo-ui. Use `ConfirmDialog` with `typeToConfirm` in `admin/remove-user-dialog.tsx` (the user's email) and the delete dialog in `workspace-settings/general-tab.tsx` (the workspace name). Use `EmptyState` in `workspace-settings/invites-tab.tsx`, `admin/users-table.tsx`, `admin/user-sessions-dialog.tsx`, `account/session-list.tsx` and `todos/todo-list.tsx`, reusing their existing `m.*_empty()` messages. Existing specs keep passing; update queries only where the DOM shape changed. | claude-sonnet-5-5 |
| [x] | Docs: `ui-libs/design-system/README.md` (ConfirmDialog versus `ActionButton` `confirm`, EmptyState), and a line in the `docs/forms-plan.md` Decisions log. Run `node scripts/docs-lint.mjs`. | claude-haiku-5-5 |

## Phase 6: DataTable

**Value:** apps get one table with sorting, filtering and pagination that works on client data or a server query. The
members, invites and users lists use it.
**Done when:**
- `data-table.spec.tsx` covers client mode (sort toggles, the text filter narrows rows, pagination) and manual mode
  (callbacks fire, and no local sorting or slicing happens).
- `members-tab.tsx`, `invites-tab.tsx` and `users-table.tsx` render through `DataTable`, and their specs pass.
- The checks per phase pass. A browser look at `/dashboard/admin` and the workspace settings tabs shows sorting and
  paging working.

| Done | Task | Model |
|---|---|---|
| [x] | Add `@tanstack/react-table` through the catalog, `ui-libs/design-system/package.json` and root `devDependencies`, then run `pnpm install`. Fetch the shadcn `data-table` example with the shadcn MCP for structure; the `table` item is already installed. Log the placement in Decisions log. The default is a `./data-table` subpath (`src/data-table/index.ts`) that re-exports `ColumnDef` and `createColumnHelper`, so apps need no direct `@tanstack/react-table` dependency and the root export never loads it. | claude-haiku-5-5 |
| [x] | `src/data-table/data-table.tsx`: `DataTable<T>` takes props only. Its props are `columns`, `data`, `getRowId`, `emptyState?` (a ReactNode, usually `EmptyState`), `filter?: { label, placeholder, value, onChange }`, `pagination?: { pageSize, labels: { next, previous, page(page, pages, total) } }` and `sortLabels?` for the header button `aria-label`s. A `manual?: { pageIndex, total, sorting, onPageChange, onSortingChange }` prop switches it to server mode, with TanStack's `manualPagination`, `manualSorting` and `manualFiltering` on. Header sort buttons show the direction arrow. Spec as in Done when, plus stories `Display/DataTable` (Client, Manual, Empty). | claude-sonnet-5-5 |
| [x] | Adopt in `workspace-settings/members-tab.tsx` and `workspace-settings/invites-tab.tsx` in client mode. Turn the `<ul>` rows into columns, keep each row's action buttons in a final cell, and add a name or email filter with new `m.*` messages in en.json and de.json. Specs keep passing; update queries only where the DOM shape changed. | claude-sonnet-5-5 |
| [x] | Adopt in `admin/users-table.tsx` in manual mode. Map the Better Auth `listUsers` `sortBy`, `sortDirection`, `offset` and `limit` state to `manual`, and keep the debounced email search and the role or banned `SelectField` as they are (Better Auth takes one filter per query). Delete the local `SortButton` and the hand-written pager. Specs keep passing. | claude-sonnet-5-5 |
| [x] | Docs: `ui-libs/design-system/README.md` (the `data-table` subpath, both modes), the root `README.md` layout line for `ui-libs/design-system` (mention the subpath), and a line in the `docs/forms-plan.md` Decisions log. Run `node scripts/docs-lint.mjs`. | claude-haiku-5-5 |

## Phase 7: FormWizard

**Value:** a long form can be split into steps that validate one at a time, inside the same `useAppForm` instance.
**Done when:**
- `src/form/form-wizard.spec.tsx` covers four cases: Next is blocked while the current step's fields are invalid, Back
  keeps the values, the last step submits the whole form once, and step errors use the Phase 3 error gate.
- A `Form/Wizard` story builds.
- The checks per phase pass.

| Done | Task | Model |
|---|---|---|
| [x] | `src/form/form-wizard.tsx`, registered as `form.Wizard` in `use-app-form.ts` `formComponents`. Props: `steps: { id, title, description?, fields: string[], content: ReactNode }[]`, `labels: { back, next, submit, step(current, total) }`, and optional `onStepChange`. Next validates only that step's `fields` (verify the per-field validate call with Context7 `/tanstack/form`, for example `form.validateField(name, "submit")`), and moves on only when they have no errors. The last step's button is `form.SubmitButton`. It shows a step indicator with `aria-current="step"`. Props only; every string is a prop. Spec and story as in Done when. | claude-sonnet-5-5 |
| [x] | Docs: `ui-libs/design-system/README.md` (`form.Wizard`, per-step fields), the `CLAUDE.md` Forms line, and a line in the `docs/forms-plan.md` Decisions log. Run `node scripts/docs-lint.mjs`. | claude-haiku-5-5 |

## Phase 8: Playwright e2e for the form flows

**Value:** the main form flows are tested end to end against real services with one command. The test login never
appears in the repo.
**Done when:**
- With Mongo, iam-service and todo-ui running, `pnpm nx run todo-ui:e2e` passes four specs: login, create workspace,
  bulk invite and account password.
- `git grep` for the test password finds nothing.
- The `storageState` path is in `.gitignore`.
- `node scripts/docs-lint.mjs` passes with the new README commands.

| Done | Task | Model |
|---|---|---|
| [x] | Add `@playwright/test` through the catalog, matching the `playwright-core` version (^1.62.1), plus `apps/todo-ui/package.json` `devDependencies` and root `devDependencies`, then run `pnpm install`. Add an `e2e` target to the `nx.targets` block in `apps/todo-ui/package.json` (`playwright test`, `cwd` `apps/todo-ui`, not cached, not part of `test` or `pnpm verify`). Add `apps/todo-ui/playwright.config.ts` with `testDir: "e2e"`, a `baseURL` of `http://localhost:4200`, chromium only, and `webServer` entries that reuse running iam-service and todo-ui servers (`reuseExistingServer: true`). Exclude `e2e/` from the Vitest `include` in `vitest.config.mts`. | claude-sonnet-5-5 |
| [x] | `apps/todo-ui/e2e/global-setup.ts` and the auth fixture. Read `E2E_PASSWORD` from the environment and fail with a clear message if it is missing; never log it. Sign up a throwaway user per run through the IAM `/api/auth` sign-up endpoint (a random `e2e-<timestamp>@example.com`), sign in, and save `storageState` to `apps/todo-ui/e2e/.auth/` (add it to `.gitignore`). The password spec changes the password, so it uses its own throwaway user, and no shared login is ever changed. Add `E2E_PASSWORD` (no value) to `.env.example`. | claude-opus-5-5 |
| [x] | Specs in `apps/todo-ui/e2e/`: `login.spec.ts` (sign in through the form, land on the dashboard), `create-workspace.spec.ts` (an invalid name shows the inline error, then a valid one makes it the active workspace), `bulk-invite.spec.ts` (three rows in the throwaway user's new workspace, the ready view lists three links), and `account-password.spec.ts` (a mismatched confirm shows the error, a valid change shows success, signing in with the new password works). Use role and label locators only, and English messages through the `/` locale. | claude-sonnet-5-5 |
| [x] | Docs: root `README.md` Commands (`pnpm nx run todo-ui:e2e`, the services it needs, `pnpm exec playwright install chromium` once) and env section (`E2E_PASSWORD`), `apps/todo-ui/README.md` testing section, and `docs/learnings.md` for any quirk hit. There is no CI pipeline in the repo (`.github` holds no workflows), so note that the e2e target runs locally only. Run `node scripts/docs-lint.mjs`. | claude-haiku-5-5 |

## Out of scope

- The backlog items for mobile IAM docs and password-hash read access.
- A CI workflow file. The repo has none today. Adding one, with a Mongo replica set and both servers, is a separate
  decision for the user.
- Adopting MultiSelect, Tags or FormWizard in todo-ui. No form needs them yet, and stories plus specs are the deliverable.
- Moving `invite-dialog.tsx` onto `useFormDialog` or `FormDialog`.
- Replacing `ActionButton`'s `confirm` prop with `ConfirmDialog`.
- Server-side filtering beyond what Better Auth `listUsers` already takes, and any contract or IAM change.
- Turning server errors into inline field errors.
- Forms in `apps/todo-mobile` or any Flutter app, and form or table generators in `tools/nx-plugin`.
- Localizing design-system strings inside the library. Every string stays a prop.

## Decisions log

| Date | Decision |
|---|---|
| 2026-11-29 | Scope is the 11 follow-ups from the form system (commits up to 553b6bc) plus Playwright e2e. The mobile IAM docs and password-hash read access backlog items are out. |
| 2026-11-29 | Work goes straight on `main` with no branches or worktrees. Each phase ends at verified, and the user triggers its commit. |
| 2026-11-29 | Item 3 (field.tsx lint): at 553b6bc `pnpm exec biome check ui-libs/design-system` is clean. `ui/field.tsx` already compares `uniqueErrors.length === 1` and renders its error list with a ternary. Phase 1 confirms this with `pnpm check` and edits only if an issue shows up. |
| 2026-11-29 | `useFormDialog` composes with `useAdminAction` (admin dialogs) and existing mutation `onError` toasts, rather than replacing them. Reset is optional because only create-workspace and the password form reset today. The invite dialog is excluded because of its partial-failure flow. |
| 2026-11-29 | `ConfirmDialog` covers the dialogs where the user types the name to confirm (remove user, delete workspace). `ActionButton`'s `confirm` prop stays for one-click confirms. |
| 2026-11-29 | DataTable needs a client mode (members, invites) and a manual server mode (users, Better Auth `listUsers`). It defaults to a `./data-table` subpath so the root export never loads `@tanstack/react-table`. Phase 6 confirms or changes this. |
| 2026-11-29 | e2e is a plain `@playwright/test` `e2e` target in `apps/todo-ui/package.json` (`nx:run-commands`, like the other targets), not `@nx/playwright`, which is not installed. Each run creates a throwaway user, so the password spec never changes a shared login. |
| 2026-11-29 | The drag mechanism for ArrayField (native or dnd-kit) is open. Phase 3's first ArrayField row decides it and logs the decision here. |
