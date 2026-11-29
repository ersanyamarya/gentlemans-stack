# Form system in ui-libs/design-system

A form system for every web app, built in `ui-libs/design-system`. It has shadcn Field primitives, props-only field
components (Text, Password, Number, Select, Toggle, Date, DateTime), and a TanStack Form `createFormHook` registry
shipped as the subpath export `@gentlemans-stack/design-system/form`. When every phase is done, the forms and dialogs in
`apps/todo-ui` use `useAppForm` with app-side Zod 4 schemas whose messages are localized through Paraglide. The app's
`components/native-select.tsx` is gone, and a `FormDialog` removes the duplicated dialog skeleton. Estimated total: about
7 hours.

## How to use this plan

- One phase per coordinator session, in order. Tick a task's box (`[ ]` → `[x]`) in the commit that finishes it.
- Branching: commit every phase straight to the current branch, `main`, once its Done when checks pass. No branches or
  worktrees. Never push unless asked.
- **Model column:** claude-haiku-5-5 is for mechanical rows and claude-sonnet-5-5 for normal implementation.
  claude-opus-5-5 is used only for:
  - Phase 4, the `createFormHook` registry. Its typing is cross-cutting design that Phases 5 to 7 build on. A wrong
    generic shape (field components not typed against `useFieldContext`, an `AppField` render prop that loses the
    value type) compiles in a toy test but breaks every form later, and it is expensive to redo once seven forms use it.
  - Phase 5, the localized Zod schema pattern. It is a spec that Phase 6 copies into seven forms. A Zod 4 error message
    that is evaluated once at module load still passes the English tests but stays in the startup locale after a
    language switch. That error spreads silently and is hard to catch in review.
- **The coordinator runs on claude-sonnet-5-5 and never switches model** (the prompt cache is per model).
  claude-sonnet-5-5 rows run inline.
- **claude-haiku-5-5 and claude-opus-5-5 rows run as subagents** with the Agent tool's `model` set. The brief must stand
  alone: task row, files, "Done when" check and, for claude-opus-5-5, its reason. The coordinator reviews the diff, runs
  `pnpm nx run-many -t typecheck,test -p design-system todo-ui`, then ticks the box.
- **Batch:** consecutive claude-haiku-5-5 rows on nearby files go to one subagent. A lone one-file claude-haiku-5-5 row
  runs inline. Subagents on the same files run one after another.
- A task runs in its own session (`start_session` with `model`, or `claude --model <id>`) only if the user wants to
  steer it.
- Ask before going beyond a phase's tasks. Log decisions and surprises in "Decisions log".

## Ground rules

- **Stack:** Nx and pnpm monorepo, React 19, Tailwind v4, shadcn new-york on `radix-ui` (`ui-libs/design-system/components.json`), Zod 4 (`zod` already in the pnpm catalog and root `package.json`).
  `@gentlemans-stack/design-system` is source-only: `exports` point at `./src/*.ts`, with no build step.
- **Layout:**
  - shadcn output goes to `ui-libs/design-system/src/components/ui/`, added only with
    `pnpm dlx shadcn@latest add <item> -c ui-libs/design-system`. Answer `n` to overwrite prompts.
  - Custom field components go to `ui-libs/design-system/src/components/fields/<name>-field.tsx`, each with a
    `<name>-field.stories.tsx` and a `<name>-field.spec.tsx` beside it. Export them from `src/index.ts`.
  - The TanStack Form registry goes to `ui-libs/design-system/src/form/`, exported only through the `./form` entry in
    `ui-libs/design-system/package.json` `exports`. Nothing reachable from `src/index.ts` may import
    `@tanstack/react-form`.
  - App-side schemas go to `apps/todo-ui/src/lib/` (Phase 5 sets the exact file).
- **Design-system boundary:** components take props only. They use no i18n, no oRPC and no TanStack Query. The only
  TanStack import allowed is `@tanstack/react-form`, and only under `src/form/`. Every user-facing string (labels,
  placeholders, "show password", "no results") is a prop. Stories take props only too, and go under the `Inputs/`
  category (`.storybook/preview.tsx` sorts Inputs, Overlays, Display alphabetically).
- **Dependencies:** every external dependency goes in three places: the catalog in `pnpm-workspace.yaml`, the owning
  package's `package.json` as `catalog:`, and root `package.json` `devDependencies` as `catalog:`. The shadcn CLI writes
  concrete versions into `ui-libs/design-system/package.json`, so every `shadcn add` that pulls in a package (cmdk,
  react-day-picker, date-fns and the like) is followed by moving it to the catalog. Then run `pnpm install`.
- **Code style:**
  - Factory functions, never classes.
  - Sorted object keys, tabs, 132-character lines, Biome via ultracite. `pnpm fix` reorders keys; the lefthook
    pre-commit hook runs it.
  - `noJsxPropsBind`: extract handlers into `useCallback`. `noUnnecessaryConditions`: no redundant `?.` or `??`.
  - Logging only through `evlog`, never `console.log`.
- **Testing:**
  - Vitest with jsdom and `@testing-library/react`. Each spec calls `afterEach(cleanup)` and uses no jest-dom matchers:
    assert with `.disabled`, `getAttribute`, `textContent`, `findByText`.
    `ui-libs/design-system/src/components/ui/action-button.spec.tsx` is the pattern.
  - Neither `vitest.config.mts` has `setupFiles` today. Add a setup file only when a Radix or cmdk test fails in jsdom,
    and add only the polyfills that failing test names.
- **Checks per phase:**
  - `pnpm nx run-many -t typecheck,test -p design-system todo-ui`. Neither project has an Nx `lint` target, so lint runs
    as `pnpm check` (ultracite).
  - `pnpm nx run design-system:build-storybook` on any phase that adds or changes stories.
  - `pnpm verify` and `node scripts/docs-lint.mjs` before each phase's commit.
- **Docs in the same change:**
  - `ui-libs/design-system/README.md`: new components, the `form` subpath, the Storybook note.
  - Root `README.md` layout line (`ui-libs/design-system`) if it no longer describes the package.
  - `docs/opinions.md` "Frontend: TanStack, end to end": TanStack Form + Zod 4 + shadcn Field.
  - `docs/backlog.md`: delete entries this work finishes.
  - `CLAUDE.md` only if a convention changes.
- **Safety:** the user's local test login is for the browser check only. Ask the user for it at run time. Never write a
  password into any file, doc, spec fixture or commit message. Server errors keep their current handling (toast or
  inline alert); only client validation shows inline field errors.
- **Facts to verify before coding:**
  - Look up the TanStack Form `createFormHook`, `createFormHookContexts`, `AppField` and Standard Schema validators with
    Context7 (`/tanstack/form`).
  - Look up Zod 4 custom error messages with Context7 (`/colinhacks/zod`): the `error` param as a function, evaluated
    per issue.
  - Look up the shadcn items `field`, `combobox`, `calendar` and the `field-choice-card` example with the shadcn MCP
    (`view_items_in_registries`, `get_item_examples_from_registries`).

## Phase 1: Field primitives, Text, Password and Number

**Value:** apps can render labelled, described, error-aware text, password and number inputs from the design system,
with props only, outside any form library.
**Done when:**
- `pnpm nx run-many -t typecheck,test -p design-system todo-ui` passes, with new specs for all three fields.
- `pnpm nx run design-system:build-storybook` builds, with stories under Inputs for TextField, PasswordField and
  NumberField.
- `pnpm check`, `pnpm verify` and `node scripts/docs-lint.mjs` pass.
- One commit on `main`.

| Done | Task | Model |
|---|---|---|
| [x] | Run `pnpm dlx shadcn@latest add @shadcn/field textarea -c ui-libs/design-system` (answer `n` to overwrites). Move any dependency it wrote into the catalog, then `catalog:` in `ui-libs/design-system/package.json`, then root `devDependencies`. Run `pnpm install`. Add `field.stories.tsx` and `textarea.stories.tsx` under Inputs, following `input.stories.tsx`. | claude-haiku-5-5 |
| [x] | Define the shared field props in `src/components/fields/field-props.ts`: `label`, `description?`, `error?`, `hideLabel?` (label rendered `sr-only`, so `getByLabelText` still finds it), `value`, `onChange(value)`, `onBlur?`, `disabled?`, `id?`, `name?`. Add a small `FieldShell` (shadcn `Field`, `FieldLabel`, `FieldDescription`, `FieldError`) that wires `useId`, `aria-invalid`, `aria-describedby` and `data-invalid` when `error` is set. | claude-sonnet-5-5 |
| [x] | `src/components/fields/text-field.tsx`: `TextField` takes the shared props plus the Input's own props. It renders a Textarea when `maxLength` is above 200, and `multiline` forces it either way. `value` is a string. Spec: label association, error text and `aria-invalid`, the textarea switch at `maxLength` 201, the `multiline` override, `onChange` and `onBlur` calls. | claude-sonnet-5-5 |
| [x] | `src/components/fields/password-field.tsx`: `PasswordField` is an Input with an eye toggle button (lucide `Eye`/`EyeOff`). The toggle's `aria-label` comes from a `visibilityLabels: { hide, show }` prop, and it switches `type` between `password` and `text`. Default `autoComplete` is `current-password`. Spec: the toggle flips `type` and its `aria-label`, and `value` never leaves the input. | claude-sonnet-5-5 |
| [x] | `src/components/fields/number-field.tsx`: `NumberField` value is a number or undefined, never a string. An empty input calls `onChange(undefined)`, not 0. It passes `min`, `max` and `step` through. Spec: typing "7" gives 7, clearing gives undefined, and the error renders. | claude-sonnet-5-5 |
| [x] | Stories `text-field.stories.tsx`, `password-field.stories.tsx` and `number-field.stories.tsx` under `Inputs/` (Default, WithDescription, Invalid, Disabled; plus Multiline for Text). Each story holds `value` in local `useState` through a `render` function. Export the three fields and their props types from `src/index.ts`. | claude-haiku-5-5 |
| [x] | Update `ui-libs/design-system/README.md` API section: Field primitives, the three fields, `hideLabel`, and the props-only rule. | claude-haiku-5-5 |

## Phase 2: Select family and Combobox

**Value:** one `SelectField` picks the right control for the option count: RadioGroup for 1 to 3 options, Select for 4
or 5, Combobox for 6 or more. Apps can stop hand-rolling native selects.
**Done when:**
- `pnpm nx run-many -t typecheck,test -p design-system todo-ui` passes, with specs for each variant and the auto
  thresholds.
- `pnpm nx run design-system:build-storybook` builds, with Combobox and SelectField stories under Inputs.
- `pnpm check`, `pnpm verify` and `node scripts/docs-lint.mjs` pass.
- One commit on `main`.

| Done | Task | Model |
|---|---|---|
| [x] | Confirm with `pnpm dlx shadcn@latest add --help` and the shadcn MCP that the radix new-york registry has `radio-group`, `select`, `popover` and `command`, and that its `combobox` item is the base-ui one (not used). Run `pnpm dlx shadcn@latest add radio-group select popover command -c ui-libs/design-system`. Move cmdk and any other new package to the catalog, then `catalog:`, then root `devDependencies`. Run `pnpm install`. Add one story per new primitive under Inputs (Popover under Overlays). | claude-haiku-5-5 |
| [x] | `src/components/ui/combobox.tsx`: `Combobox` built from Popover + Command (Radix-style, the shadcn combobox docs pattern). Props: `options: { label, value }[]`, `value`, `onValueChange`, `placeholder`, `searchPlaceholder`, `emptyText`, `disabled`, `id`, `aria-*` passthrough. The trigger is a `Button` with `role="combobox"` and `aria-expanded`. Spec: open, filter, pick, closes, `onValueChange` called. Add `ui-libs/design-system/src/test-setup.ts` with only the jsdom polyfills the failing test names, and register it in `vitest.config.mts` `setupFiles`. | claude-sonnet-5-5 |
| [x] | `src/components/fields/select-field.tsx`: `SelectField` takes the shared field props plus `options`, `placeholder?`, `searchPlaceholder?`, `emptyText?` and `variant` (auto, radio, select, combobox; default auto). Auto picks radio for 1 to 3 options, select for 4 or 5, combobox for 6 or more. Radio renders a `FieldSet`/`FieldLegend` group, so `getByRole("radiogroup", { name })` works. An empty `value` shows `placeholder`, because Radix Select items cannot have an empty-string value. Spec: each threshold, the variant override, `onChange` per variant, error rendering. | claude-sonnet-5-5 |
| [x] | Stories `combobox.stories.tsx` and `select-field.stories.tsx` under Inputs (Radio, Select, Combobox, Auto with 3/5/8 options, Invalid, HiddenLabel). Export `Combobox`, `SelectField`, the new shadcn parts (RadioGroup, Select pieces, Popover, Command) and their props types from `src/index.ts`. | claude-haiku-5-5 |
| [x] | Update `ui-libs/design-system/README.md`: SelectField variants and thresholds, Combobox, the jsdom setup file. | claude-haiku-5-5 |

## Phase 3: Toggle, Date and DateTime

**Value:** the design system covers booleans (Checkbox, Switch, choice card) and dates, so every first-batch field
exists, still props-only.
**Done when:**
- `pnpm nx run-many -t typecheck,test -p design-system todo-ui` passes, with specs for ToggleField, DateField and
  DateTimeField.
- `pnpm nx run design-system:build-storybook` builds.
- `pnpm check`, `pnpm verify` and `node scripts/docs-lint.mjs` pass.
- One commit on `main`.

| Done | Task | Model |
|---|---|---|
| [x] | Run `pnpm dlx shadcn@latest add checkbox calendar -c ui-libs/design-system`. Move react-day-picker, date-fns and anything else new to the catalog, then `catalog:`, then root `devDependencies`. Run `pnpm install`. Add `checkbox.stories.tsx` and `calendar.stories.tsx` under Inputs. | claude-haiku-5-5 |
| [x] | `src/components/fields/toggle-field.tsx`: `ToggleField` value is a boolean. `control` is checkbox or switch (default checkbox). `card` renders the shadcn `field-choice-card` layout: fetch the example with the shadcn MCP and rebuild it from `Field` + `FieldLabel`, with no new registry item. Spec: click flips the value for both controls, `description` and error render, and `card` keeps the label clickable. | claude-sonnet-5-5 |
| [x] | `src/components/fields/date-field.tsx`: `DateField` value is a Date or undefined, using Popover + Calendar (`mode="single"`). It takes `placeholder`, `formatDate?` (default `Intl.DateTimeFormat` of the browser locale), and `fromDate`/`toDate` passed to Calendar. Spec: the trigger shows the placeholder, then the formatted date after picking a day, and `onChange` receives a Date. | claude-sonnet-5-5 |
| [x] | `src/components/fields/date-time-field.tsx`: `DateTimeField` is DateField plus a native `<Input type="time">`. Changing either part emits one combined Date. Picking a day keeps the chosen time, and the time defaults to `00:00`. Spec: date then time gives the right hours and minutes, and clearing gives undefined. | claude-sonnet-5-5 |
| [x] | Stories for ToggleField (Checkbox, Switch, Card, Invalid), DateField and DateTimeField under Inputs. Export the three fields, Checkbox and Calendar from `src/index.ts`. Update the README API section. | claude-haiku-5-5 |

## Phase 4: The design-system/form subpath

**Value:** an app writes `const form = useAppForm({ defaultValues, validators: { onChange: schema }, onSubmit })` and
`<form.AppField name="email">{(field) => <field.Text label="Email" />}</form.AppField>`. It gets bound inputs, inline
first-error messages and a pending submit button. Only importers of `@gentlemans-stack/design-system/form` load
TanStack Form.
**Done when:**
- `pnpm nx run-many -t typecheck,test -p design-system todo-ui` passes, including `src/form/form.spec.tsx`. That spec
  mounts a real form with a Zod schema and asserts:
  - no errors before interaction
  - inline error after blur or submit
  - `onSubmit` not called while invalid
  - `onSubmit` called with typed values once valid
  - the submit button's `.disabled` and `aria-busy` while submitting
- `grep -rn "@tanstack/react-form" ui-libs/design-system/src` lists only files under `src/form/`, and `src/index.ts`
  does not import `./form`.
- `pnpm nx run design-system:build-storybook` builds with a "Inputs/Form" story.
- `pnpm check`, `pnpm verify` and `node scripts/docs-lint.mjs` pass.
- One commit on `main`.

| Done | Task | Model |
|---|---|---|
| [x] | Add `@tanstack/react-form` to the catalog in `pnpm-workspace.yaml` (current stable, checked with `pnpm view`), as `catalog:` in `ui-libs/design-system/package.json` `dependencies`, and in root `devDependencies`. Add `zod: catalog:` to the design-system `devDependencies` for specs and stories. Add the `"./form"` entry (types, import and default pointing at `./src/form/index.ts`) to `exports`. Run `pnpm install`. | claude-haiku-5-5 |
| [x] | `src/form/` registry: `createFormHookContexts()` gives `fieldContext`, `formContext`, `useFieldContext` and `useFormContext`; `createFormHook` gives `useAppForm` and `withForm`. `fieldComponents` are `Text`, `Password`, `Number`, `Select`, `Toggle`, `Date` and `DateTime`. Each is a thin binding that reads `useFieldContext<T>()` and passes the design-system field `value` (`field.state.value`), `onChange` (`field.handleChange`), `onBlur` (`field.handleBlur`), `name` and `error`. The error is the first entry of `field.state.meta.errors` as a message (Standard Schema issues carry `.message`), shown only once the field is touched or a submit was attempted. `formComponents` has `SubmitButton`: `ActionButton type="submit"` with `pending` from `form.Subscribe` on `isSubmitting`. Zod 4 goes through Standard Schema with no resolver. Export the hook, contexts and binding prop types from `src/form/index.ts`. Verify the API with Context7 `/tanstack/form` first. | claude-opus-5-5 |
| [x] | `src/form/form.spec.tsx`: a sign-up-style form (Text email, Password, Number, Select, Toggle) with a Zod schema that covers the Done when assertions. Await the submit promise so `isSubmitting` is observable. | claude-sonnet-5-5 |
| [x] | `src/form/form.stories.tsx` "Inputs/Form": a whole form using every field with a Zod schema. It shows inline errors, and `onSubmit` resolves after a short delay so the pending button shows. Props only, English literals. | claude-sonnet-5-5 |
| [x] | README: a "Forms" section with the `form` subpath, the `useAppForm` and `AppField` usage, the `field.*` names, error display timing, the rule that the root export never loads TanStack Form, and Zod via Standard Schema. `docs/opinions.md` "Frontend: TanStack, end to end": add TanStack Form + Zod 4 (Standard Schema) + shadcn Field, and why (one schema library, typed fields, no resolver). | claude-haiku-5-5 |

## Phase 5: Pilot in todo-ui (create-workspace dialog)

**Value:** the first real form runs on the system end to end: the create-workspace dialog validates inline in the
user's language, submits with a pending button and still toasts server errors. The localized-schema pattern is set
for the roll-out.
**Done when:**
- `pnpm nx run-many -t typecheck,test -p design-system todo-ui` passes. `workspaces.spec.tsx` or a new
  `create-workspace-dialog.spec.tsx` covers:
  - an empty name shows the localized required message and does not call create
  - a 101-character name shows the too-long message
  - a valid name submits, closes and sets the active workspace
- Browser check, run with `pnpm nx run todo-ui:dev` and the user signing in with their local test account (ask for it;
  write it nowhere), checking:
  - an inline error in English and in German after a locale switch
  - pending state on submit
  - the new workspace becomes active
  - a server failure still toasts `m.workspace_create_error()`
- `pnpm check`, `pnpm verify` and `node scripts/docs-lint.mjs` pass.
- One commit on `main`.

| Done | Task | Model |
|---|---|---|
| [x] | Add `zod: catalog:` to `apps/todo-ui/package.json` `dependencies` (already in the catalog and root). Run `pnpm install`. | claude-haiku-5-5 |
| [x] | Export `WORKSPACE_NAME_MAX_LENGTH = 100` and `INVITE_EMAIL_MAX_LENGTH = 254` from `models/workspace-model/src/workspace-model.ts`. Use them in `contracts/workspace-contracts/src/workspace.contract.ts` (lines 47, 50, 65) so the contract and the UI share one number. Update `models/workspace-model/README.md` if it lists exports. | claude-haiku-5-5 |
| [x] | Localized schema pattern. Add generic messages to `apps/todo-ui/messages/en.json` and `apps/todo-ui/messages/de.json`: `form_required`, `form_too_long` with `{max}`, `form_email_invalid`, `form_too_short` with `{min}`. Create `apps/todo-ui/src/lib/form-schemas.ts` with small builders (`requiredText({ max })`, `email({ max })`, `password({ min })`) that pass messages as Zod 4 `error` functions (`error: () => m.form_required()`), so each message is read at validation time in the current locale. Confirm with Context7 that the function form is evaluated per issue. Add `workspaceNameSchema` from `WORKSPACE_NAME_MAX_LENGTH`. Spec `form-schemas.spec.ts`: messages follow a `setLocale` change without rebuilding the schema. Write the pattern as a short comment at the top of the file for Phase 6 to copy. | claude-opus-5-5 |
| [x] | Migrate `apps/todo-ui/src/features/workspaces/create-workspace-dialog.tsx` to `useAppForm` from `@gentlemans-stack/design-system/form`. Use `<form.AppField name="name">{(field) => <field.Text label={m.workspace_name_label()} maxLength={WORKSPACE_NAME_MAX_LENGTH} />}</form.AppField>` and `form.SubmitButton`. `onSubmit` awaits `create.mutateAsync({ name: value.name.trim() })` inside try/catch, because `onError` already toasts. Reset the form on success. Drop the manual `useState`, `handleChange` and `disabled={!name.trim()}`. Add or adjust the spec cases in Done when. | claude-sonnet-5-5 |
| [x] | Browser check of the pilot as listed in Done when (Claude Browser pane or chrome-devtools MCP). Record any surprise in the Decisions log. If the user wants the convention recorded, add a CLAUDE.md line under Conventions: forms use `useAppForm`, schemas in `apps/todo-ui/src/lib/form-schemas.ts`. | claude-sonnet-5-5 |

## Phase 6: Roll-out and removal of native-select

**Value:** every multi-field form and dialog in todo-ui validates inline and localized, uses the design-system Select
family, and `components/native-select.tsx` is deleted.
**Done when:**
- `pnpm nx run-many -t typecheck,test -p design-system todo-ui` passes with the rewritten specs.
- `grep -rn "NativeSelect\|native-select" apps/todo-ui/src` returns nothing.
- A browser spot check (same local login rule as Phase 5) of:
  - the ban dialog
  - the create-user dialog
  - the invite dialog
  - the members role picker
  - the users filter
  - the password form
- `pnpm check`, `pnpm verify` and `node scripts/docs-lint.mjs` pass.
- One commit on `main`.

| Done | Task | Model |
|---|---|---|
| [x] | Admin role and create-user. In `apps/todo-ui/src/features/admin/role-dialog.tsx` and `create-user-dialog.tsx`, the role field becomes `field.Select` with 2 options (auto picks radio); create-user also gets `field.Text` name, `field.Text` email (`type="email"`, schema `email`) and `field.Password` (min 8). Keep create-user's inline `m.admin_create_error()` alert for server errors. In `admin/admin.spec.tsx:131` and `admin/actions.spec.tsx:59`, replace `fireEvent.change(getByLabelText("Role"))` with a click on `getByRole("radio", { name: "admin" })`. Add `apps/todo-ui/src/test-setup.ts` polyfills only if a test asks for them. | claude-sonnet-5-5 |
| [x] | Ban and set-password. In `admin/ban-dialog.tsx` the ban form uses `field.Text` reason (optional) and `field.Number` days (optional, min 1; empty means undefined, so permanent). The unban branch stays as is. In `admin/set-password-dialog.tsx`, two `field.Password` fields; the mismatch becomes a schema `refine` on `confirmPassword` with `m.account_password_mismatch()`, replacing the `mismatch` state. The specs at `actions.spec.tsx:79-80` and `:121` still pass by label and text; adjust only if the labels changed. | claude-sonnet-5-5 |
| [x] | Account forms. In `features/account/profile-form.tsx`, use `field.Text` name (required) and `field.Text` image (`type="url"`, optional; empty sends `null`), keeping its toasts. In `features/account/password-form.tsx`, use three `field.Password` fields, a mismatch refine, and `field.Toggle control="switch"` for revoke-other-sessions instead of the `useState` switch. Keep the inline `m.account_password_error()` alert, and reset the form on success. `account.spec.tsx` (lines 76, 97-99, 129) keeps passing. | claude-sonnet-5-5 |
| [x] | Invite dialog. In `features/workspace-settings/invite-dialog.tsx`, the form state uses `field.Text` email (`INVITE_EMAIL_MAX_LENGTH`) and `field.Select` role over `INVITABLE_ROLES` with `roleLabel` (3 options, so auto picks radio), default `member`. Keep the two-stage created/link view and `showWorkspaceError`. Update `workspace-settings.spec.tsx` if it drives the role. | claude-sonnet-5-5 |
| [x] | Standalone pickers. In `workspace-settings/members-tab.tsx`, the role picker becomes `SelectField variant="select" hideLabel label={m.ws_members_role_of({ name })}`, so the spec's `getByLabelText("Role of Mia Member")` still works. In `workspace-settings/general-tab.tsx`, the transfer-owner picker becomes `SelectField variant="select"` with `placeholder={m.ws_transfer_placeholder()}` and `hideLabel`. NameCard stays on `useState`. In `admin/users-table.tsx`, the filter becomes `SelectField hideLabel label={m.admin_users_filter()}` (4 options, so auto picks select); rewrite `admin.spec.tsx:72,75` to open the Select and click the option. | claude-sonnet-5-5 |
| [x] | Delete `apps/todo-ui/src/components/native-select.tsx`, and the folder if it is then empty. Update `apps/todo-ui/README.md` if it mentions it. Delete any `docs/backlog.md` entry this finishes. | claude-haiku-5-5 |

## Phase 7: FormDialog and docs wrap-up

**Value:** the migrated dialogs share one `FormDialog` (Dialog, title, description, form body and pending submit), so
a new form dialog is a schema plus fields. The docs describe the finished system.
**Done when:**
- `pnpm nx run-many -t typecheck,test -p design-system todo-ui` passes, with `form-dialog.spec.tsx` asserting:
  - title and description render
  - submit calls `onSubmit`
  - the submit button is disabled and `aria-busy` while `pending`
  - `onOpenChange(false)` from the close button
- `pnpm nx run design-system:build-storybook` builds with an Overlays/FormDialog story.
- The migrated dialogs no longer repeat the `DialogContent` > form > `DialogHeader` > `DialogFooter` skeleton.
- `pnpm check`, `pnpm verify` and `node scripts/docs-lint.mjs` pass.
- One commit on `main`.

| Done | Task | Model |
|---|---|---|
| [x] | `ui-libs/design-system/src/components/ui/form-dialog.tsx`, exported from the root, props only, no TanStack import. It renders the Dialog with `DialogHeader`/`DialogTitle`/`DialogDescription?`, a `<form onSubmit>` around `children`, and `DialogFooter` with `ActionButton type="submit" pending={pending}` labelled `submitLabel`. Props: `open`, `onOpenChange`, `title`, `description?`, `submitLabel`, `submitVariant?`, `pending`, `onSubmit(event)`, `trigger?`. The caller closes on success, as the dialogs already do in their mutation `onSuccess`. Spec as in Done when, plus `form-dialog.stories.tsx` under Overlays. | claude-sonnet-5-5 |
| [x] | Move these todo-ui dialogs onto `FormDialog`, passing `pending` from `form.Subscribe` on `isSubmitting` and `onSubmit` calling `form.handleSubmit()`: `create-workspace-dialog.tsx`, `admin/role-dialog.tsx`, `admin/set-password-dialog.tsx`, `admin/create-user-dialog.tsx` (uses `trigger`), and the ban branch of `admin/ban-dialog.tsx`. Leave `invite-dialog.tsx` on plain Dialog if its two-stage view does not fit without new props. Existing specs keep passing. | claude-sonnet-5-5 |
| [x] | Final docs: `ui-libs/design-system/README.md` (FormDialog, full fields list, `form` subpath, Storybook categories), root `README.md` layout line for `ui-libs/design-system` (mention the `form` subpath), `docs/backlog.md` (delete finished entries), `docs/learnings.md` (any jsdom or shadcn CLI quirk hit along the way). Run `node scripts/docs-lint.mjs`. | claude-haiku-5-5 |

## Out of scope

- MultiSelect, tag inputs, file uploads, rich-text fields.
- The base-ui `combobox` registry item, and any switch away from `radix-ui`.
- Moving single-field forms (the workspace rename NameCard in `general-tab.tsx`, todo creation in `todo-list.tsx`, the
  delete-confirm typing) onto `useAppForm`.
- Turning server errors into inline field errors. They stay toasts or the existing inline alerts.
- Forms in `apps/todo-mobile` or any Flutter app.
- A generator for form dialogs, or form scaffolding in `deployable-web-app`.
- Localizing design-system strings inside the library. Every string stays a prop.

## Decisions log

| Date | Decision |
|---|---|
| 2026-11-29 | shadcn Field primitives plus props-only custom fields in `ui-libs/design-system`, each with story and Vitest spec, stories under Inputs. Given by the user; not reopened. |
| 2026-11-29 | TanStack Form `createFormHook` registry shipped as the subpath `@gentlemans-stack/design-system/form`, source-only, never imported by the root export. Zod 4 via Standard Schema, no resolver. |
| 2026-11-29 | First-batch fields: Text, Password, Number, Select (auto radio 1-3, select 4-5, combobox 6 or more, with an override), Toggle, Date, DateTime. MultiSelect is deferred. |
| 2026-11-29 | Combobox is Popover + Command (cmdk), Radix-style, not the base-ui registry item, because the design system is shadcn new-york on `radix-ui`. |
| 2026-11-29 | Neither project has an Nx `lint` target (`pnpm nx show project` lists typecheck, test, build-storybook and storybook for design-system). The brief's `-t typecheck,lint,test` became `-t typecheck,test` plus `pnpm check` for lint. |
| 2026-11-29 | `apps/todo-ui/src/features/admin/users-table.tsx` also uses `NativeSelect` (the users filter, 4 options). It was not named in the brief, but deleting `native-select.tsx` requires migrating it, so Phase 6 includes it. |
| 2026-11-29 | Server errors keep each form's current handling. `create-user-dialog` and `password-form` show inline `role="alert"` text today (not toasts), and keep it. Only client validation moves to inline field errors. |
| 2026-11-29 | Fields take a `hideLabel` prop (label rendered `sr-only`) so table-row pickers (members role, users filter, transfer owner) keep an accessible name and the existing `getByLabelText` specs keep working. |
| 2026-11-29 | Workspace name max (100) and invite email max (254) live only in `contracts/workspace-contracts` today; `workspace-model` has only `min(1)`. Phase 5 hoists them to exported constants in `models/workspace-model` so the contract and the UI share one number. Password min 8 stays an app-side constant (Better Auth's default; no model owns it). |
| 2026-11-29 | DateField and DateTimeField use a `Date` value inside the UI. Callers serialize at the API boundary, following the "public dates are serialized" rule. No migrated form uses a date yet. |
| 2026-11-29 | FormDialog stays props-only in the root export, with no TanStack import. "Closes on success" is done by the caller's mutation `onSuccess`, as today, because the dialog cannot tell a validation failure from a server success. |
| 2026-11-29 | SelectField auto-switch is claude-sonnet-5-5, not claude-opus-5-5: it is UI structure with easily tested thresholds. claude-opus-5-5 is kept for the registry typing (Phase 4) and the localized schema pattern (Phase 5). |
| 2026-11-29 | Every phase commits straight to `main`; no branches or worktrees. |
| 2026-11-29 | Phase 1: `shadcn add @shadcn/field @shadcn/textarea` wrote `import { cn } from "cn"` (an unrelated npm package) and added `cn` to package.json; both files now import `../../lib/utils` like the other components, the dep was removed, and the lint errors in `field.tsx` were fixed by hand (one `biome-ignore` for the `role="group"` div). Expect the same on every later `shadcn add`. |
| 2026-11-29 | Phase 2/3: the 4-to-5-option `SelectField` control is shadcn's `native-select`, not the Radix `Select` (the Radix one hung `app.spec.tsx` in jsdom, see `docs/learnings.md`). The Radix `Select` stays as a primitive with a story. Specs drive it with `fireEvent.change`. |
| 2026-11-29 | Phase 4: the registry also has `form.Form` (a `<form>` that runs `handleSubmit`) and, in Phase 7, `form.Dialog` (a `FormDialog` wired to the form), so apps need no `useStore` or `handleSubmit` glue. |
| 2026-11-29 | Phase 5/6: `apps/todo-ui/src/test-setup.ts` copies the design-system jsdom polyfills (`ResizeObserver`, `scrollIntoView`) for the Radix radio group. Browser check done by hand (user signed in): create-workspace inline error, creation and activation, create-user inline errors in English and German, the users filter, and the invite dialog render. Not clicked through: the ban dialog, role dialog, set-password dialog, password form (unit-tested). The server failure toast was not exercised. |
| 2026-11-29 | Added after Phase 7 (user request): `ArrayField` and `field.Array` for list values. Add, remove and move up/down (arrows, no drag library), `min`/`max`, object rows via `items[${index}].x` names, row keys held inside the shell (callers never supply keys). Piloted by the workspace invite dialog, now a batch of `{ email, role }` rows with one `invitations.create` call per row; failed rows stay in the form. |
| 2026-11-29 | Follow-up Phase 1/2 ([forms-followup-plan.md](forms-followup-plan.md)): the ban, role, set-password and create-user dialogs and the invite partial-failure path were checked in the browser and behave as the specs say (an invite that fails server-side stays in the dialog, the created rows keep their links). The account password form was not (it needs the signed-in user's own password). Dialog submits now go through `useFormDialog`; the invite email, role and duplicate rules live in `form-schemas.ts`. |
| 2026-11-29 | Follow-up Phase 3 ([forms-followup-plan.md](forms-followup-plan.md)): `showErrors` modes (`blur`, `change`, `submit`; none keeps today's rule). All modes also show an error once a submit was attempted, because TanStack sets `isTouched` but never `isBlurred` on submit. ArrayField drag uses native HTML5 drag and drop on a grip button (shown with `dragLabel`), no library: it works with a mouse, the arrow buttons stay the keyboard and touch path. |
| 2026-11-29 | Follow-up Phase 4/5/7: `field.MultiSelect` and `field.Tags` (suggestions through a native `<datalist>`, not Popover+Command), `ConfirmDialog` (type-to-confirm; `ActionButton`'s `confirm` stays the one-click confirm), `EmptyState`, and `form.Wizard` (Next sets the step's fields touched, runs the form validators and moves on only if those fields have no errors). |
| 2026-11-29 | Follow-up Phase 6: DataTable lives on the `./data-table` subpath and uses `@tanstack/react-table` **v8.21** (v9 is a new `useTable` API; revisit when it settles). Client mode drives the members and invites tabs, manual mode drives the admin users table (Better Auth `listUsers`). |
