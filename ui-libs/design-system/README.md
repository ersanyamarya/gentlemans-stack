# @gentlemans-stack/design-system

shadcn components, theme provider and generated design tokens shared by every web app (`apps/todo-ui` consumes it as a `workspace:*` dependency).

## API

Exported from `src/index.ts`: `Accordion`, `ArrayField` (a list of rows with add, remove and move up/down; the caller renders each row, keys are internal), `ActionButton` (a `Button` that runs an async `onAction`: pending state, `onDone`/`onError`, optional `confirm` dialog, or an external `pending` for submit buttons; props only, no toast or Query), `Badge`, `Button`, `Card`, the shadcn `Field` primitives (`Field`, `FieldLabel`, `FieldDescription`, `FieldError`, `FieldGroup`, `FieldSet`, ...), `TextField` (an Input, or a Textarea when `maxLength` is above 200 or `multiline` is set), `PasswordField` (show/hide toggle), `NumberField` (value is a number or `undefined`, never a string), `SelectField` (radio for 1 to 3 options, a native `<select>` for 4 to 5, searchable combobox for 6 or more; `variant` overrides), `FormDialog` (a dialog around a form: title, description, fields, pending submit; the caller closes it on success), `ToggleField` (checkbox or switch, optionally a clickable card), `DateField` (Calendar in a Popover; `fromDate`/`toDate` limit the days), `DateTimeField` (adds a native time input, one combined `Date`), `Combobox`, `RadioGroup`, `Checkbox`, `Calendar`, `Select`, `Popover`, `Command`, `Input`, `Textarea`, `Separator`, `Sheet`, `Sidebar` (provider, content, groups, menu, trigger, inset, `useSidebar`), `Skeleton`, `ThemeToggle`, `Tooltip`, `TokenShowcase`, plus `ThemeProvider`, `cn` and the localized-router helpers.

Add components with the shadcn CLI, always pointed at this package: `pnpm dlx shadcn@latest add <name> -c ui-libs/design-system`. Answer `n` when it asks to overwrite an existing component.

Tests: `pnpm nx run design-system:test` (Vitest + jsdom, specs beside the components). `src/test-setup.ts` holds the jsdom polyfills Radix and cmdk need (`ResizeObserver`, `scrollIntoView`); add one only when a failing test names it.

## Forms

`@gentlemans-stack/design-system/form` is a separate entry point, so only apps that import it load `@tanstack/react-form`; the root export never does. It exports `useAppForm` (TanStack Form's `useForm` plus the fields below), `withForm`, `useFieldContext`, `useFormContext` and `useFieldError`.

```tsx
const form = useAppForm({ defaultValues, onSubmit: async ({ value }) => save(value), validators: { onChange: schema } });

<form.AppForm>
	<form.Form>
		<form.AppField name="email">{(field) => <field.Text label="Email" type="email" />}</form.AppField>
		<form.SubmitButton>Save</form.SubmitButton>
	</form.Form>
</form.AppForm>;
```

- **Fields:** `field.Array` (inside `<form.AppField name="items" mode="array">`; `newItem` is the value a new row starts with, rows render `form.AppField name={`items[${index}].email`}`; object rows work the same), `field.Text`, `field.Password`, `field.Number`, `field.Select`, `field.Toggle`, `field.Date`, `field.DateTime`. Each is the props-only component of the same name bound to the field's value, change, blur, name and error, so every label, placeholder and hint stays a prop.
- **Validation:** pass any Standard Schema (a Zod 4 object works as is, no resolver) as `validators`. The first error message of a field shows once the field is touched or a submit was attempted.
- **Submit:** `form.Form` runs `handleSubmit` and turns native validation off. `form.SubmitButton` is an `ActionButton type="submit"` that is pending while `onSubmit` runs, so return its promise.
- **Dialogs:** `form.Dialog` is a `FormDialog` wired to the form (submit and pending), so a form dialog is `<form.AppForm><form.Dialog ...>fields</form.Dialog></form.AppForm>`.
- **Native select:** the 4-to-5-option control is shadcn's `native-select`, not the Radix `Select`: it works on phones and in jsdom (the Radix one hung a long jsdom test sequence, see `docs/learnings.md`).

## Storybook

`pnpm nx run design-system:storybook` serves every component at http://localhost:6006 with the real tokens, light and dark. `pnpm nx run design-system:build-storybook` builds it to `dist/storybook/design-system`. Telemetry is off.

Each component has a `*.stories.tsx` beside it; add one in the same change as any new component. Stories take props only: no i18n, oRPC or TanStack Query. Docs pages come from the `autodocs` tag in `.storybook/preview.tsx`.

## Sidebar tokens

The sidebar's `--sidebar-*` variables live in `src/styles/globals.css` and alias existing tokens (`--card`, `--accent`, `--border`, `--primary`, `--ring`), so light and dark follow the generated `tokens.css`. Never add them to `tokens.css`; it is generated from `ui-libs/design-tokens`.

`src/components/ui/sidebar.tsx` and `src/hooks/use-mobile.ts` are shadcn output. `biome.jsonc` switches off a few lint rules for those two files so they stay regenerable.
