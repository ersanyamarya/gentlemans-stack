# Widgets, meta and layout

All from `@gentlemans-stack/design-system/form`. Meta values that show text are functions (`() => m.key()`).

## `ui.*` helpers (each takes `(schema, meta)`)

| Helper | Zod schema it accepts | Renders |
| --- | --- | --- |
| `ui.text` | string (`z.email()` gives type=email) | `field.Text` |
| `ui.textarea` | string; `counter: true` shows length / max | `field.Text multiline` |
| `ui.password` | string | `field.Password` |
| `ui.number` | number (empty is `undefined`) | `field.Number` |
| `ui.select` | enum, literal; optional enum allows empty; 3 or fewer options radios, 4-5 native select, 6+ combobox | `field.Select` |
| `ui.switch` | boolean | `field.Toggle` |
| `ui.date`, `ui.datetime` | date | `field.Date`, `field.DateTime` |
| `ui.tags` | array of string; `suggestions` | `field.Tags` |
| `ui.multiSelect` | array of enum | `field.MultiSelect` |
| `ui.array` | array of object (rows: add, remove, drag); `addLabel` | `field.Array` |
| `ui.group` | object (titled fieldset) or discriminated union (picks the branch) | nested fields, dotted paths |

Meta keys: `label`, `hint`, `placeholder`, `autoComplete`, `showErrors` (`"blur" | "change" | "submit"`), `step`, `suggestions`, `options` (`{ label: () => string, value }[]`), `counter`, `addLabel`. Limits (min, max, maxLength) and required come from the schema, never from meta. An un-annotated field gets a widget inferred from its Zod type (string text, number, boolean switch, enum select, date, array of enum multi-select, other arrays tags, array of object array) with no label, so annotate every field.

## `defineLayout(schema, layout)`

Typed against the schema: unknown paths and wrong `values` fields fail typecheck.

- `rows: [["name", "age"], "email"]` puts fields on one row; unlisted fields follow in schema order. Nested paths are dotted (`"address.city"`).
- `fields: { "address.state": { visibleWhen: (values) => Boolean(values.address.country) } }`. `values` is `z.input` of the schema. A hidden field unmounts and resets to its default.
- `steps: [{ id, title: () => ..., description?: () => ..., fields: ["name", "address"] }]` renders `FormWizard` (Next validates just that step; a group name covers its leaves). Do not wrap steps in `form.Form`; the wizard has its own submit. Pass wizard words through `labels.wizard` (already in `schemaFieldsLabels()`).

## Schema defaults

`useAppForm({ schema })` derives `defaultValues` (`""`, `false`, `[]`, the `.default()` value, first union branch) and `validators: { onChange: schema }`. Pass `defaultValues` to override some (edit forms).
