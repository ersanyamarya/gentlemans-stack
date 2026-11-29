# Schema-driven form builder plan

The goal: "I will provide a big Zod object and it will just render a form." This plan adds three things to
`@gentlemans-stack/design-system/form`: typed `ui.*` meta helpers, a `<SchemaFields>` builder and a `defineLayout` for
conditional fields, rows and wizard steps. It also adds a `useAppForm({ schema })` overload that derives default values
and validators. When every phase is done, one `*-form.tsx` file holds a Zod object annotated with `ui.*`, an optional
layout and a short component, and that is enough to render a whole form. This covers scalars, selects, nested groups,
arrays, tags, multi-selects, conditional fields and wizard steps. `create-user-dialog` and a full profile example (a
Storybook story plus specs) both run on it.

## How to use this plan

- One phase per coordinator session, in order. Tick a task's box (`[ ]` → `[x]`) in the working tree when its phase's
  Done when checks pass. Nothing is committed unless the user asks.
- Branching: work on the current branch (`main`). Create no branches and no worktrees, and make no commits unless the
  user asks. Never push.
- **Model column:** Haiku 5.5 (`claude-haiku-5-5`) mechanical, Sonnet 5.5 (`claude-sonnet-5-5`) normal implementation,
  Opus 5.5 (`claude-opus-5-5`) only for:
  - Phase 1, "Zod meta facts spec": spec other tasks build on. Every later phase assumes these Zod 4.5.4 behaviours
    (meta survives or is lost across wrappers, non-mutation, inherited `id`), and a wrong fact silently breaks every
    builder and every form.
  - Phase 1, "schema walker (`describeSchema`)": spec other tasks build on. Phases 2 to 6 all read the walker's output
    (base type, meta, checks, enum options, email format), so a wrong unwrap rule spreads into every widget.
- **The coordinator runs on Sonnet 5.5 and never switches model** (the prompt cache is per model). Sonnet 5.5 rows run
  inline.
- **Haiku 5.5 and Opus 5.5 rows run as subagents** with the Agent tool's `model` set. The brief must stand alone: task
  row, files, "Done when" check and, for Opus 5.5, its reason. The coordinator reviews the diff, runs
  `pnpm nx run-many -t typecheck,test,build-storybook -p design-system todo-ui`, then ticks the box.
- **Batch:** consecutive Haiku 5.5 rows on nearby files go to one subagent; a lone one-file Haiku 5.5 row runs inline.
  Subagents on the same files run one after another.
- A task runs in its own session (`start_session` with `model`, or `claude --model <id>`) only if the user wants to
  steer it.
- Ask before going beyond a phase's tasks. Log decisions and surprises in "Decisions log".

## Ground rules

- **Stack:** TypeScript, React, TanStack Form (`createFormHook` in `ui-libs/design-system/src/form/use-app-form.ts`), and
  Zod `^4.5.4`, which is already in the `pnpm-workspace.yaml` catalog, the root `devDependencies` and design-system's
  `devDependencies`. pnpm and Nx only. Use `pnpm nx run ...`, never the underlying tools.
- **Layout:** all new builder code goes in `ui-libs/design-system/src/form/`. That is the only folder that may import
  `@tanstack/react-form`. Suggested files are `form-meta.ts` (meta types and `ui`), `describe-schema.ts` (the walker),
  `schema-defaults.ts`, `schema-fields.tsx` and `define-layout.ts`. Export them from `src/form/index.ts`. Field components
  in `src/components/fields/` stay props-only and never import Zod or TanStack Form.
- **Conventions:** factory functions, no classes. Object keys are sorted alphabetically. Tabs and 132-character lines.
  Biome/ultracite rules include noJsxPropsBind, noUnnecessaryConditions, noLeakedRender, useAwait, useTopLevelRegex and
  useDestructuring. `pnpm fix` reorders keys and formats, so don't hand-format. Log with `evlog`, never `console.log`.
- **Labels and i18n:** labels in meta are functions (`label: () => m.key()`) that are called at render time. design-system
  cannot import paraglide, so its stories and specs use functions that return plain strings. Never use Zod's own string
  `description` or `title` for form text.
- **Models stay portable:** no `ui.*` meta or labels in `models/*`. A form wraps a model rule instead, for example
  `ui.text(workspaceSchema.shape.name, { label })`.
- **Testing:** Vitest and Testing Library specs sit next to their sources (see `src/form/form.spec.tsx` and
  `src/form/form-wizard.spec.tsx`). Stories sit next to their sources (see `src/form/form.stories.tsx`). Fixtures are
  made-up values only. Local test credentials stay local, and passwords are never written into files.
- **Verify every phase:** run `pnpm nx run-many -t typecheck,test,build-storybook -p design-system todo-ui`, then
  `pnpm check`. In any phase that touches docs, also run `node scripts/docs-lint.mjs`.
- **Docs ship with the code** (CLAUDE.md rule): each phase that adds public API adds its line to
  `ui-libs/design-system/README.md` "## Forms". Phase 7 tidies the docs and covers the rest.
- **Facts to verify before coding:** use Context7 (`/colinhacks/zod`, plus TanStack Form for `createFormHook` and the
  overload typing). Prove each fact with the phase 1 spec, not with a doc quote alone.

## Phase 1: Zod meta facts, meta types, `ui.*` helpers and the schema walker

**Value:** a form schema can be annotated with typed `ui.*` meta, and the Zod behaviour the builder depends on is pinned
by specs. Any author can call `describeSchema(schema)` and see the widget, label, checks and options each field will get.
**Done when:** `pnpm nx run design-system:test` passes `form-meta.spec.ts` and `describe-schema.spec.ts`, which cover every
fact listed in row 1. `pnpm nx run design-system:typecheck` passes. A `// @ts-expect-error` line in the spec proves that
`ui.number(z.string())` and `ui.select(z.number())` are rejected.

| Done | Task | Model |
|---|---|---|
| [x] | Zod meta facts spec (`src/form/zod-meta-facts.spec.ts`), checked against Zod 4.5.4. It pins down five facts. (a) `.meta(x)` returns a new schema and leaves the original's `.meta()` unchanged. (b) `.meta(x).optional()` loses the meta on the outer schema, while `.meta(x).min(n)` keeps it. (c) `.meta()` called on a clone of a schema that has `.meta({ id })`: is `id` inherited? (d) Calling `.meta({ ...existing, widget })` on a schema with an `id` re-registers that `id`: does it throw? (e) A function stored in meta comes back as the same function. Write the observed results into the Decisions log. | Opus 5.5 |
| [x] | Meta types and `ui` namespace in `src/form/form-meta.ts`. `FormMeta` keys are `addLabel`, `autoComplete`, `counter`, `description` (function), `label` (function), `options`, `placeholder`, `showErrors`, `step`, `suggestions` and `widget`. `ui.text`, `ui.password`, `ui.textarea`, `ui.number`, `ui.select`, `ui.switch`, `ui.date`, `ui.datetime`, `ui.tags`, `ui.multiSelect`, `ui.array` and `ui.group` are each `schema.meta({ widget, ...meta })`. Generics restrict which schema each one accepts (string-like, number, enum or string, boolean, date, string array, array, object). The helpers never spread existing meta (fact d). `readFormMeta(schema)` returns only our keys and ignores `id`. Export `ui`, `FormMeta` and `readFormMeta` from `src/form/index.ts`. | Sonnet 5.5 |
| [x] | Spec `src/form/form-meta.spec.ts`. Each `ui.*` helper sets `widget`, and the source schema is not mutated (use `workspaceSchema.shape.name` from `@gentlemans-stack/workspace-model` only if design-system may depend on it; otherwise use a local stand-in and record which in the log). Wrong schemas fail with `// @ts-expect-error`. Label functions are stored, not called. | Sonnet 5.5 |
| [x] | Schema walker `src/form/describe-schema.ts`. `describeSchema(schema)` unwraps optional, default, nullable and pipe and returns `{ base, checks, defaultValue, format, meta, optional, options, widget }`. Meta is read from the outermost schema that has it. For a pipe, the value type comes from the `in` side and `format` (for example `email`) from the `out` side, which matches `email()` in `apps/todo-ui/src/lib/form-schemas.ts`. `checks` carry `min`, `max`, `minLength` and `maxLength` from Zod's checks. `options` come from an enum's `.options`. When `widget` is unset it is inferred: string → text, number → number, boolean → switch, date → date, enum → select, array(string) → tags, array(object) → array, object → group. | Opus 5.5 |
| [x] | Spec `src/form/describe-schema.spec.ts`. Cover each base type, `email()`-style pipes (type email plus maxLength), `.optional()`, `.default()` and `.nullable()` wrappers, meta precedence, enum options, inferred widgets and check extraction. | Sonnet 5.5 |
| [x] | Add `"peerDependencies": { "zod": "catalog:" }` to `ui-libs/design-system/package.json` and keep the existing devDependency, then run `pnpm install`. The catalog and root `devDependencies` already list zod. | Haiku 5.5 |

## Phase 2: `<SchemaFields>` for scalars and selects

**Value:** a flat `z.object` of text, password, textarea, number, select, switch, date and datetime fields renders as a
working form with one `<SchemaFields form={form} />`, using meta labels and the limits derived from the schema.
**Done when:** the `schema-fields.spec.tsx` specs pass. They render a flat schema, check labels, `type="email"`, `maxLength`
and `min`, type values, and see Zod errors appear. An emptied number field and an emptied optional select both submit
`undefined`. A new "SchemaFields / Flat" story builds in `pnpm nx run design-system:build-storybook`.

| Done | Task | Model |
|---|---|---|
| [x] | Add a `counter?: boolean` prop to `TextField` (`src/components/fields/text-field.tsx`). With `maxLength` set it shows the current length out of the maximum under the input and links it with `aria-describedby`. Add a story to `text-field.stories.tsx` and a case to `text-field.spec.tsx`. | Sonnet 5.5 |
| [x] | Pure `schemaDefaults(schema)` in `src/form/schema-defaults.ts`, built on `describeSchema`. A string gives `""`, a boolean `false`, an array `[]`, an object recurses, and `.default(v)` gives `v`. Number, date and optional enum give `undefined`. Specs go in `schema-defaults.spec.ts`. Specs and stories use it instead of hand-written `defaultValues`. | Sonnet 5.5 |
| [x] | `src/form/schema-fields.tsx`. `<SchemaFields form={form} labels={labels} />` walks a `z.object` (taken from the form's schema, or from a `schema` prop until phase 5) and renders `form.AppField` plus the matching `field.Text`, `Password`, `Number`, `Select`, `Toggle`, `Date` or `DateTime`. It calls meta `label` and `description` at render time. `ui.textarea` becomes `field.Text multiline`. `z.email()` or the email format gives `type="email"`. `maxLength`, `min`, `max`, `step`, `placeholder`, `autoComplete`, `counter` and `showErrors` are passed through. Enum options use meta `options` (label functions) and fall back to the raw values. | Sonnet 5.5 |
| [x] | `labels` prop on `SchemaFields` for widget chrome that meta does not cover. Its type is `SchemaFieldsLabels` with `array: { drag, moveDown, moveUp, remove }`, `date: { placeholder }`, `multiSelect: { empty, placeholder, remove, search }`, `password: { hide, show }` and `tags: { remove }`. Per-field meta (`placeholder`, `addLabel`) overrides it. Export the type. | Sonnet 5.5 |
| [x] | Empty-value mapping in `SchemaFields`. An optional enum select turns `""` into `undefined` on change and shows `""` for `undefined`. Number fields keep `NumberField`'s `undefined` for an empty input, matching `optionalNumber` in `apps/todo-ui/src/lib/form-schemas.ts`. Add spec cases for both. | Sonnet 5.5 |
| [x] | Spec `src/form/schema-fields.spec.tsx` and story `src/form/schema-fields.stories.tsx` ("Flat"), following the patterns in `form.spec.tsx` and `form.stories.tsx`. One line in the README "## Forms" section introduces `ui` and `SchemaFields`. | Sonnet 5.5 |

## Phase 3: nested groups, arrays, tags and multi-select

**Value:** nested objects render as titled fieldsets with dotted paths (`address.city`). Arrays of objects render as
reorderable `field.Array` rows whose fields are themselves built from the row schema. String arrays render as tags or
as a multi-select.
**Done when:** `schema-fields.spec.tsx` passes new cases. A group renders a legend and its fields under `address.*`
names. An array of objects can add, remove and reorder rows, with Add disabled at `.max(n)`. Tags add and remove values.
A multi-select picks enum values. The "SchemaFields / Nested" story builds.

| Done | Task | Model |
|---|---|---|
| [x] | Group rendering in `schema-fields.tsx`: an object (or `ui.group`) renders a `FieldSet` and `FieldLegend` (from `src/components/ui/field.tsx`) with the meta label, then recurses with the dotted prefix `parent.child`. | Sonnet 5.5 |
| [x] | Array rendering. `z.array(z.object(...))` (or `ui.array`) renders `<form.AppField mode="array">` with `field.Array`. `newItem` comes from `schemaDefaults(element)`. `min` and `max` come from the array checks, and `reorderable` is on. Each row recurses with `name[index].key` paths and `hideLabel` unset. `addLabel` comes from meta and the move, remove and drag labels from `labels.array`. | Sonnet 5.5 |
| [x] | Tags and multi-select. `z.array(z.string())` defaults to `field.Tags`, with `suggestions`, `maxLength` from the element and `max` from the array. `ui.multiSelect` over `z.array(z.enum(...))` renders `field.MultiSelect` with options from the element enum and `labels.multiSelect`. | Sonnet 5.5 |
| [x] | Spec cases for group, array (add, remove, move, max), tags and multi-select in `schema-fields.spec.tsx`, plus a "Nested" story in `schema-fields.stories.tsx`. Add a README line on groups and arrays. | Sonnet 5.5 |

## Phase 4: `defineLayout` (visibleWhen, rows, steps)

**Value:** a form can show a field only when another value allows it (hidden fields unmount and reset), place fields
side by side in rows, and split into wizard steps, all typed against the schema.
**Done when:** `define-layout.spec.ts` and new `schema-fields.spec.tsx` cases pass. Hiding a field removes it from the DOM
and resets its value to its default. A `superRefine` required-if error appears only while the field is shown. Rows render
side by side. A steps layout renders `form.Wizard`, and Next validates a step that holds a group through its leaf paths.
`// @ts-expect-error` proves that an unknown path and a wrong `v` property are rejected. The "SchemaFields / Layout" and
"SchemaFields / Steps" stories build.

| Done | Task | Model |
|---|---|---|
| [x] | `src/form/define-layout.ts`. `defineLayout(schema, layout)` returns the layout unchanged but typed. Keys are the dotted leaf and group paths of `z.input<typeof schema>` (one recursive path type). The `visibleWhen` argument `v` is `z.input<typeof schema>`. `rows` is an array of paths or arrays of paths. `steps` is an array of `{ fields, id, title, description? }`, where `fields` are paths and `title` and `description` are functions. | Sonnet 5.5 |
| [x] | `visibleWhen` in `SchemaFields`. Subscribe to the form values (`form.Subscribe` or `useStore`), unmount hidden fields, and reset a hidden field to its `schemaDefaults` value when it becomes hidden. Specs cover the company field (visible when employed) and the frequency field (visible when newsletter is on), each with a `.superRefine` required-if rule. | Sonnet 5.5 |
| [x] | `rows`: render each inner array as a responsive grid row (stacked at phone width). Fields not named in `rows` render after the rows in schema order. | Sonnet 5.5 |
| [x] | `steps`: `SchemaFields` with a steps layout renders `form.Wizard` (from `form-wizard.tsx`, unchanged). Each step's content is the `SchemaFields` subset for its paths. `WizardStep.fields` is expanded to leaf paths: a group becomes `address.line`, `address.city` and so on, and an array stays as the array path, because Next validates by exact name. The wizard `labels` are passed through. | Sonnet 5.5 |
| [x] | Spec `src/form/define-layout.spec.ts` (types and leaf-path expansion), new cases in `schema-fields.spec.tsx`, and "Layout" and "Steps" stories. Add a README line on `defineLayout`. | Sonnet 5.5 |

## Phase 5: `useAppForm({ schema })` overload

**Value:** a form needs only `useAppForm({ schema, onSubmit })`. Default values and `validators: { onChange: schema }`
are derived, and `SchemaFields` reads the schema from the form, so a schema plus one component renders and validates.
**Done when:** a new spec renders a form built with `useAppForm({ schema, onSubmit })` and checks the derived defaults,
validation and a typed `value` in `onSubmit`. Overriding a default with `defaultValues` works. The existing `form.spec.tsx`
and `form-wizard.spec.tsx` pass unchanged, and `pnpm nx run todo-ui:typecheck` passes, which proves every current
`useAppForm({ defaultValues, ... })` caller still compiles.

| Done | Task | Model |
|---|---|---|
| [x] | Overload in `src/form/use-app-form.ts`: wrap the `useAppForm` from `createFormHook` so that `{ schema, defaultValues?, onSubmit, ...rest }` becomes `{ defaultValues: { ...schemaDefaults(schema), ...defaultValues }, validators: { onChange: schema }, ...rest }`. The schema is stored where `SchemaFields` can read it (a form-level context, or the form instance). Calls without `schema` pass through untouched. Keep `withForm` and `withFieldGroup` exported as they are. | Sonnet 5.5 |
| [x] | Make the `schema` prop of `SchemaFields` optional once the form carries it. Specs go in `form.spec.tsx` (overload) and `schema-fields.spec.tsx` (no `schema` prop). Update the README "## Forms" example to show the schema-first form. | Sonnet 5.5 |

## Phase 6: migrate `create-user-dialog` and build the profile acceptance example

**Value:** a real app dialog runs on the builder, and the full profile form from the brief proves the goal end to end
in Storybook and in specs.
**Done when:** `apps/todo-ui/src/features/admin/admin.spec.tsx` (the `CreateUserDialog` tests) passes unchanged. The
dialog still shows `maxLength` on name, `type="email"` on email, `autoComplete="new-password"` on password and a role
select that defaults to `user`. `profile-form.spec.tsx` passes every acceptance check below, the "Profile" story builds in
`pnpm nx run design-system:build-storybook`, and `pnpm nx run todo-ui:e2e` still passes.

| Done | Task | Model |
|---|---|---|
| [x] | Migrate `apps/todo-ui/src/features/admin/create-user-dialog.tsx`. Its schema becomes `ui.text(requiredText({ max }), { label })`, `ui.text(email(), ...)`, `ui.password(password(), { autoComplete: "new-password", label })` and `ui.select(z.enum(["admin", "user"]).default("user"), ...)`, with `m.*` label functions. Use `useAppForm({ schema, onSubmit })` and `<SchemaFields labels={...} />` inside the existing `form.Dialog`. Keep `useFormDialog`, the inline error alert and `handleOpenChange`. Add a `schemaFieldsLabels()` helper next to `passwordVisibilityLabels` in `apps/todo-ui/src/lib/form-labels.ts`. | Sonnet 5.5 |
| [x] | Profile story `src/form/profile-form.stories.tsx` with plain-string label functions. Fields: name (text); age (number, min 18); email (`z.email()`); birthDate (date); bio (textarea, counter, max 500); `address` group with line, country select, state (visible when country is set), city and postalCode; `languages` array (max 10, reorderable) of `{ language, level }` selects, with levels A1, A2, B1, B2, C1, C2 and native; skills (tags); interests (multiSelect); employment select with company (visible when employed, required-if through `.superRefine`); newsletter switch with frequency (visible when newsletter is on, required-if through `.superRefine`). Add a second story with a three-step layout. | Sonnet 5.5 |
| [x] | Spec `src/form/profile-form.spec.tsx`, based on the story's schema (export the schema and layout from a shared `profile-form.fixture.ts` if the story and spec both need it). It checks that every field renders with its label, the age-under-18 and invalid-email errors, the state and company and frequency fields showing and hiding with their values reset, both required-if errors, languages add and reorder with Add disabled at 10, tags and multiSelect values, and a submit whose `value` matches the schema output. | Sonnet 5.5 |

## Phase 7: docs

**Value:** the next developer learns the schema-first form from the docs, not by reading the builder's source.
**Done when:** `node scripts/docs-lint.mjs` passes. README, CLAUDE.md and (if changed) opinions and learnings describe only
what shipped, and no line contradicts the code.

| Done | Task | Model |
|---|---|---|
| [x] | Tidy `ui-libs/design-system/README.md` "## Forms" into one schema-first section covering `ui.*`, `SchemaFields` with `labels`, `defineLayout` (visibleWhen, rows, steps), the `useAppForm({ schema })` overload, and the rule that `ui.*` is the outermost call. Keep the existing `field.*` JSX docs. | Haiku 5.5 |
| [x] | Edit the CLAUDE.md Conventions **Forms** line. A form is one `*-form.tsx` holding schema (with `ui.*`), layout and component. Write `useAppForm({ schema, onSubmit })` with `<SchemaFields />`. `field.*` JSX stays for hand-built forms. `models/*` never carry `ui.*`. `form-schemas.ts` keeps only shared builders. | Haiku 5.5 |
| [x] | `docs/opinions.md`: next to the TanStack Form and Zod 4 bullet, add one bullet saying form UI meta lives in the form's Zod schema (`ui.*`), never in `models/*`. `docs/learnings.md`: add a newest-first `2026-11-29 — ` entry for each Zod quirk confirmed in phase 1 (meta lost on `.optional()`, kept on `.min()`, plus the `id` behaviour if it surprises). Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |
| [x] | Trim the "Form schema pattern" comment in `apps/todo-ui/src/lib/form-schemas.ts` so it describes shared builders only and points to the `*-form.tsx` pattern. Leave the builder functions unchanged. | Haiku 5.5 |

## Phase 8 (optional): `z.discriminatedUnion`

**Value:** a form can switch whole field sets on a discriminator (for example contact method email versus phone)
without `visibleWhen` rules.
**Done when:** a `schema-fields.spec.tsx` case renders a discriminated union. It shows the discriminator as a select,
renders only the active branch's fields, and drops the other branch's values on switch. A "Union" story builds, and the
README gains one line.

| Done | Task | Model |
|---|---|---|
| [x] | Teach `describeSchema` and `schemaDefaults` about `z.discriminatedUnion`. The discriminator's options come from the branches' literals, and the defaults come from the first branch. Add spec cases in `describe-schema.spec.ts`. | Sonnet 5.5 |
| [x] | Render the union in `SchemaFields`: the discriminator select, then the active branch's other fields. On a switch, reset the fields to the new branch's defaults. Add a spec, a story and a README line. | Sonnet 5.5 |

## Out of scope

- Renaming or removing `field.*`, `form.Dialog`, `form.Wizard` or `useFormDialog`.
- Generating forms from contracts or OpenAPI, and putting `ui.*` meta in `models/*`.
- A JSON or string form definition (meta stays typed Zod meta and is never serialized).
- Migrating forms other than `create-user-dialog` (for example `invite-dialog.tsx`, `profile-form.tsx` and
  `general-tab.tsx` in `apps/todo-ui`).
- Flutter or mobile form builders.
- New field widgets beyond the `counter` prop on `TextField`.
- Async or server-side field validation and field-level `validators` generated from the schema.

## Decisions log

| Date | Decision |
|---|---|
| 2026-11-29 | Typed form meta lives in Zod 4.5.4 `.meta()` with no JSON stringify or parse. Functions are allowed, so labels are `label: () => m.key()`. The meta keys are our own and Zod's string `description` and `title` are never used. |
| 2026-11-29 | The `ui` namespace is exported from `@gentlemans-stack/design-system/form`, with `ui.text`, `password`, `textarea`, `number`, `select`, `switch`, `date`, `datetime`, `tags`, `multiSelect`, `array` and `group`. Each is `schema.meta({ widget, ...meta })` with typed input restrictions. `field.*` stays JSX-only and is never renamed. `ui.textarea` maps to `field.Text multiline`. `ui.group` is new and renders a titled fieldset with dotted paths. `ui.switch` renders `field.Toggle`. |
| 2026-11-29 | `SchemaFields` maps schema entries onto the existing `form.AppField` and `field.*`. It unwraps optional, default, nullable and pipe, and reads meta from the outermost schema that has it, so authors put `ui.*` as the outermost call (`.meta(x).optional()` loses meta, `.meta(x).min(n)` keeps it). |
| 2026-11-29 | `useAppForm({ schema, defaultValues?, onSubmit })` is a new overload that derives defaults and `validators: { onChange: schema }`. The old call shape keeps working. |
| 2026-11-29 | `defineLayout(schema, { path: { visibleWhen }, rows, steps })` is typed against the schema. A hidden field is unmounted and reset to its default. Required-if rules stay plain `.superRefine`, and conditional fields are `.optional()`. `z.discriminatedUnion` is the optional last phase. |
| 2026-11-29 | Each form is one `*-form.tsx` file with its schema, layout, component and `m.*` labels. `apps/todo-ui/src/lib/form-schemas.ts` keeps only shared builders. `models/*` carry no `ui.*`. No user model exists in `models/`, so the composition example is `workspaceSchema.shape.name` from `@gentlemans-stack/workspace-model`. |
| 2026-11-29 | zod becomes a peer dependency of design-system (`catalog:`). The catalog and root `devDependencies` already list it, so only `peerDependencies` is new. |
| 2026-11-29 | Gap, decided here: some fields require chrome labels that the brief's meta keys do not cover. These are the MultiSelect `emptyLabel`, `placeholder`, `removeLabel` and `searchPlaceholder`; the Tags `removeLabel`; the Array move, remove and drag labels; the Password `visibilityLabels`; and the Date `placeholder`. They come from one `labels` prop on `SchemaFields` (filled in by an app helper, `schemaFieldsLabels()`), and per-field meta overrides them. This keeps meta free of repeated UI chrome. |
| 2026-11-29 | Gap, decided here: `TextField` has no character counter, so the meta key `counter` needs a new `counter` prop on `TextField` (phase 2, first row). |
| 2026-11-29 | Gap, decided here: `SelectField` emits `""`, which `z.enum().optional()` rejects. `SchemaFields` maps `""` to `undefined` for optional enums, as `NumberField` already does for numbers. |
| 2026-11-29 | Gap, decided here: `email()` in `form-schemas.ts` is `string().pipe(z.email())`. The walker takes the value type and checks from the pipe's `in` side and the format from its `out` side, so the migrated dialog keeps `maxLength` and `type="email"`. |
| 2026-11-29 | Gap, decided here: models already use `.meta({ id })` for OpenAPI. Phase 1 checks whether `id` carries over to clones and whether re-registering it throws. `ui.*` never spreads existing meta, and `readFormMeta` ignores `id`. |
| 2026-11-29 | Gap, decided here: `form.Wizard` validates step `fields` by exact name, so `defineLayout` steps are expanded to leaf paths before they reach the wizard. |
| 2026-11-29 | Gap, decided here: design-system cannot import paraglide, so its stories and specs use label functions that return plain strings. |
| 2026-11-29 | Tooling: Opus 5.5 handles only the phase 1 Zod facts spec and the schema walker (spec other tasks build on). Typed dotted paths are Sonnet 5.5 work, since `tsc` catches mistakes there. Docs that describe shipped code are Haiku 5.5 work. |
| 2026-11-29 | Branching: work on the current branch (`main`), with no branches, no worktrees and no commits unless the user asks. |
| 2026-11-29 | Done (all 8 phases, on `main`, uncommitted). Deviations from the plan: (1) the help-text key is `hint`, not `description`, because Zod types `description` as a string so a locale function does not compile; (2) `SchemaFields` has no `form` prop, it reads the form from context like `form.Wizard` and takes the schema from `useAppForm({ schema })` (a WeakMap keyed by the form) or a `schema` prop; (3) layout conditions live under `fields: { path: { visibleWhen } }`, so a field named `rows` or `steps` cannot clash; `rows` also works for dotted paths inside a group; (4) `SchemaFieldsLabels.array.add` is required and `date.time` was added (DateTimeField needs `timeLabel`); (5) stories are Flat, Profile (nested, array, rows, conditionals), Steps and Union instead of separate Nested and Layout; (6) the profile spec does not drive the multi-select (a second Radix popover cannot open after the Level combobox, see learnings), `schema-fields.spec.tsx` covers it alone; (7) the two Opus rows were done inline by the Sonnet coordinator. Zod facts a to f are pinned in `zod-meta-facts.spec.ts`. |
