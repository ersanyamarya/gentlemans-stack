import { useAppForm } from "@gentlemans-stack/design-system/form";
import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { authClient } from "../../lib/auth-client";
import { password } from "../../lib/form-schemas";
import { NEW_PASSWORD_FIELDS, NewPasswordFields } from "../../lib/new-password-fields";
import { useFormDialog } from "../../lib/use-form-dialog";
import { useHashToken } from "../../lib/use-hash-token";
import { m } from "../../paraglide/messages.js";
import { recoveryErrorMessage } from "./recovery-error";
import { RecoveryPage } from "./recovery-page";

const resetSchema = z
	.object({ confirmPassword: z.string(), newPassword: password() })
	.refine((values) => values.newPassword === values.confirmPassword, {
		error: () => m.account_password_mismatch(),
		path: ["confirmPassword"],
	});

const defaultValues = { confirmPassword: "", newPassword: "" };

const LinkProblem = () => (
	<>
		<p role="alert">{m.reset_link_invalid()}</p>
		<Link className="text-sm underline" to="/forgot-password">
			{m.reset_request_new()}
		</Link>
	</>
);

const ResetForm = ({ token }: { token: string }) => {
	const navigate = useNavigate();
	const reset = useMutation({
		mutationFn: async (newPassword: string) => {
			const { error } = await authClient.resetPassword({ newPassword, token });
			if (error) {
				throw error;
			}
		},
		onSuccess: () => navigate({ search: { reset: "done" }, to: "/login" }),
	});
	const onSubmit = useFormDialog({
		reset: false,
		submit: (value: typeof defaultValues) => reset.mutateAsync(value.newPassword),
	});
	const form = useAppForm({ defaultValues, onSubmit, validators: { onChange: resetSchema } });

	// A used or expired token cannot be retried; anything else can.
	if ((reset.error as { code?: string } | null)?.code === "INVALID_TOKEN") {
		return <LinkProblem />;
	}

	return (
		<form.AppForm>
			<form.Form className="flex flex-col gap-4">
				<NewPasswordFields fields={NEW_PASSWORD_FIELDS} form={form} />
				{reset.isError ? (
					<p className="text-destructive text-sm" role="alert">
						{recoveryErrorMessage(reset.error)}
					</p>
				) : null}
				<form.SubmitButton>{m.reset_submit()}</form.SubmitButton>
			</form.Form>
		</form.AppForm>
	);
};

export const ResetPassword = () => {
	const token = useHashToken();

	return (
		<RecoveryPage title={m.reset_title()}>
			{token ? <ResetForm token={token} /> : null}
			{token === null ? <LinkProblem /> : null}
		</RecoveryPage>
	);
};
