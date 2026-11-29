import { withFieldGroup } from "@gentlemans-stack/design-system/form";
import { m } from "../paraglide/messages.js";
import { passwordVisibilityLabels } from "./form-labels";

/** Maps the group onto form fields of the same names. */
export const NEW_PASSWORD_FIELDS = { confirmPassword: "confirmPassword", newPassword: "newPassword" } as const;

/**
 * The "new password" and "confirm" fields shared by the account password form and the admin set-password dialog.
 * Use it as `<NewPasswordFields fields={NEW_PASSWORD_FIELDS} form={form} />`.
 */
export const NewPasswordFields = withFieldGroup({
	defaultValues: { confirmPassword: "", newPassword: "" },
	render({ group }) {
		return (
			<>
				<group.AppField name="newPassword">
					{(field) => (
						<field.Password
							autoComplete="new-password"
							label={m.account_password_new()}
							visibilityLabels={passwordVisibilityLabels()}
						/>
					)}
				</group.AppField>
				<group.AppField name="confirmPassword">
					{(field) => (
						<field.Password
							autoComplete="new-password"
							label={m.account_password_confirm()}
							visibilityLabels={passwordVisibilityLabels()}
						/>
					)}
				</group.AppField>
			</>
		);
	},
});
