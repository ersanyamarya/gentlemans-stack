---
name: form-builder
argument-hint: "[form to add or change]"
description: Write or change a form in this repo with the schema-driven form builder (Zod 4 schema annotated with ui.*, defineLayout, SchemaFields, useAppForm({ schema })). Use when the user asks to "add a form", "add a field", "make a dialog form", "add validation to a form", "make a wizard / multi-step form", "show a field only when...", or edits any *-form.tsx or *-dialog.tsx under apps/*.
---

# Form builder

One `*-form.tsx` file per form: schema + optional layout + a short component. Reference implementation:
`ui-libs/design-system/src/form/profile-form.fixture.ts` (schema and layouts) with `profile-form.spec.tsx` beside it (the component). Full API: `ui-libs/design-system/README.md` ("Schema-driven forms").

1. **Choose the style**
   - Schema-driven (default): fields come from the Zod schema. Use for any form made of text, number, select, switch, date, tags, multi-select, array of rows or nested groups.
   - Hand-built: `useAppForm({ defaultValues, validators })` with `field.Text|Password|Number|Select|Toggle|Date|DateTime|MultiSelect|Tags|Array` in JSX. Use only for custom layout between fields or a one-off widget. A single-field form stays on `useState`.

2. **Write the file**
   - Read `references/form-template.md` and copy it. Rules several forms share (`email()`, `password()`, `requiredText()`) live in the app's `apps/<app>/src/lib/form-schemas.ts`; reuse them, or start that file.
   - Wrap a model rule instead of redefining it: `ui.text(userModel.shape.name, { label })`.
   - Keep object keys sorted alphabetically (Biome enforces it). Row order comes from `defineLayout({ rows })`, not key order.

3. **Pick the widget**
   - Read `references/widgets.md` for the `ui.*` table, meta keys, layout options and conditional or stepped forms.

4. **Add messages**
   - Every label, hint, option label and error is a function: `label: () => m.some_key()`, `z.string().min(1, { error: () => m.form_required() })`. A plain string is frozen at load and ignores a language switch.
   - Add each new key to `apps/<app>/messages/en.json` and `de.json`, keys sorted. Words around array, date, multi-select, password, tags and wizard widgets already come from the app's `schemaFieldsLabels()` (`apps/<app>/src/lib/form-labels.ts`, typed `SchemaFieldsLabels`).

5. **Test**
   - Write a spec beside the form with Testing Library (see `ui-libs/design-system/src/form/profile-form.spec.tsx`). Cover validation messages, a conditional field, and submit.
   - Run `pnpm nx run-many -t typecheck,test -p <app> design-system` and `pnpm check`.
   - A new widget or a design-system change also needs a story in `ui-libs/design-system/src/form/schema-fields.stories.tsx`.

## Gotchas

- Put `ui.*` outermost. `.optional()`, `.default()` and `.nullable()` on the outside drop the meta; `.min()` and `.max()` keep it. Write `ui.select(z.enum([...]).optional(), {...})`, never `ui.select(...).optional()`.
- The help-text key is `hint`. Zod's own `description` is a string and is ignored.
- Required-if rules stay plain Zod: make the conditional field `.optional()` and add `.superRefine` on the object, as `profile-form.fixture.ts` does for `company`. `visibleWhen` only shows or hides; hiding unmounts the field and resets it to its default.
- Never use `ui.*` or labels in `models/*`, even when asked to: backend services import those packages. Do not write the model version, not even as an option. Give the form version instead and say why: `ui.text(<model>Schema.shape.<field>, { label })` in the form file, or in `apps/<app>/src/lib/form-schemas.ts` when several forms share it.
- Only `ui-libs/design-system/src/form/` may import `@tanstack/react-form`. Apps import from `@gentlemans-stack/design-system/form`.
- A number or date field is `undefined` when empty. Required checks use `z.number({ error })` / `z.date({ error })`.
- A dialog's `onSubmit` comes from the app's `useFormDialog` hook (source in `references/form-template.md`); render the fields inside `form.Dialog`, a page form inside `form.Form`.
- New widget type: add it to `ui` in `form-meta.ts`, to `describeSchema` (`describe-schema.ts`) and to `LEAF_CONTROLS` (`schema-controls.tsx`), then a spec and a story.
- Update docs in the same change (README of design-system if the API changed; `docs/learnings.md` for a new quirk).

Source of truth when this skill and the code disagree: `ui-libs/design-system/src/form/` (start at `form-meta.ts`, `define-layout.ts`, `schema-fields.tsx`).
