# `*-form.tsx` template

```tsx
import { defineLayout, SchemaFields, ui, useAppForm } from "@gentlemans-stack/design-system/form";
import { z } from "zod";
import { schemaFieldsLabels } from "../../lib/form-labels";
import { email, requiredText } from "../../lib/form-schemas";
import { m } from "../../paraglide/messages.js";

// Keys sorted alphabetically. `ui.*` is the outermost call of every field.
const inviteSchema = z.object({
	email: ui.text(email(), { autoComplete: "email", label: () => m.invite_email() }),
	message: ui.textarea(z.string().max(280), { counter: true, hint: () => m.invite_message_hint(), label: () => m.invite_message() }),
	name: ui.text(requiredText({ max: 100 }), { label: () => m.invite_name() }),
	role: ui.select(z.enum(["admin", "user"]).default("user"), {
		label: () => m.invite_role(),
		options: [
			{ label: () => m.role_user(), value: "user" },
			{ label: () => m.role_admin(), value: "admin" },
		],
	}),
});

type InviteInput = z.input<typeof inviteSchema>;

// Optional: row order, conditional fields, steps. Omit it to render in schema order.
const inviteLayout = defineLayout(inviteSchema, { rows: [["name", "email"], "role", "message"] });

export const InviteForm = ({ onInvite }: { onInvite: (value: InviteInput) => Promise<void> }) => {
	const form = useAppForm({ onSubmit: ({ value }) => onInvite(value), schema: inviteSchema });

	return (
		<form.AppForm>
			<form.Form className="flex flex-col gap-5">
				<SchemaFields labels={schemaFieldsLabels()} layout={inviteLayout} />
				<form.SubmitButton>{m.invite_submit()}</form.SubmitButton>
			</form.Form>
		</form.AppForm>
	);
};
```

The two `../../lib/` imports are app files: `form-schemas.ts` holds the shared Zod builders, and `form-labels.ts` returns the
`SchemaFieldsLabels` object from the app's messages. Create them if the app has none.

## Dialog form

Swap `form.Form` for `form.Dialog` (props `open`, `onOpenChange`, `title`, `submitLabel`, `trigger`) and build `onSubmit` with
the app's `useFormDialog`. It awaits the mutation and keeps the dialog filled when it fails. If the app has no such hook, add
`src/lib/use-form-dialog.ts`:

```ts
import { useCallback } from "react";

export const useFormDialog = <V>({ onDone, submit }: { onDone?: () => void; submit: (value: V) => Promise<unknown> }) =>
	useCallback(
		async ({ formApi, value }: { formApi: { reset: () => void }; value: V }) => {
			try {
				await submit(value);
			} catch {
				// The mutation's own error handling reports it.
				return;
			}
			formApi.reset();
			onDone?.();
		},
		[onDone, submit]
	);
```
