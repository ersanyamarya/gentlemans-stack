---
title: Forms
description: How one Zod schema with ui.* hints becomes a validated web form, and why form schemas stay out of models.
---

# Forms

## What it does

A web form is one `*-form.tsx` file. A Zod 4 schema says what the fields are, how they validate and what they start as;
`ui.*` hints say how each one looks. `<SchemaFields />` renders the whole form from that schema.

## How it works

![A Zod schema with ui meta feeds useAppForm and an optional defineLayout, and SchemaFields renders the form](diagrams/schema-driven-form.svg)

```tsx
const schema = z.object({
	email: ui.text(email(), { label: () => m.email() }),
	name: ui.text(requiredText({ max: 100 }), { autoComplete: "name", label: () => m.name() }),
	role: ui.select(z.enum(["admin", "user"]).default("user"), { label: () => m.role() }),
});
const layout = defineLayout(schema, { rows: [["name", "email"], "role"] });
const form = useAppForm({ onSubmit, schema });
```

- `ui.*` attaches typed meta to a schema with `.meta()`, so the schema still validates and infers its type. The widget
  comes from the schema: an enum becomes a select, `z.email()` an email input, `.max()` a `maxLength`.
- `defineLayout` is optional. It places fields in rows or wizard steps, and `visibleWhen` shows a field only when the current values pass a test.
- `useAppForm({ schema })` derives the default values and the validators from the schema.
- Labels and messages are functions such as `() => m.email()`, so they follow the locale when it changes.

## Why it's this way

- One schema holds the shape, the rules and the defaults, so they cannot disagree.
- A form is rarely the API payload, so it keeps its own schema and reuses shared limits from `models/*`, such as
  `WORKSPACE_NAME_MAX_LENGTH`. Models stay free of UI hints and portable to the server and Flutter.
- Only `ui-libs/design-system/src/form/` imports `@tanstack/react-form`, so the form library can change in one package.
- `form.Form` posts with `method="post"`, so a submit before hydration never puts a password in the URL.
- Why TanStack Form was picked is on [the stack page](stack-frontend.md#tanstack-form-and-table).

## In the code

- `ui-libs/design-system/src/form/` holds `ui.*` (`form-meta.ts`), `defineLayout`, `SchemaFields` and `useAppForm`; the
  [design-system README](../ui-libs/design-system/README.md#forms) lists every field widget.
- `apps/todo-ui/src/features/admin/create-user-dialog.tsx` is a complete example of `ui.*` hints; shared rules live in
  `apps/todo-ui/src/lib/form-schemas.ts`.
- The `form-builder` skill in `.claude/skills` has the full recipe and the gotchas.

## Rules

- `ui.*` goes outermost on a field, because `.optional()` and `.default()` drop the meta of the schema they wrap.
- Never put `ui.*` in `models/*`.
- Tables use `DataTable`; a form with one field stays on `useState`.
