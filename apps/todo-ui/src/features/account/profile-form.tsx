import { toast } from "@gentlemans-stack/design-system";
import { useAppForm } from "@gentlemans-stack/design-system/form";
import { USER_NAME_MAX_LENGTH } from "@gentlemans-stack/workspace-model";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { email, optionalUrl, requiredText } from "../../lib/form-schemas";
import { useFormDialog } from "../../lib/use-form-dialog";
import { m } from "../../paraglide/messages.js";

const profileSchema = z.object({ email: email(), image: optionalUrl(), name: requiredText({ max: USER_NAME_MAX_LENGTH }) });

type ProfileValues = { email: string; image: string; name: string };

const ProfileFields = ({ email: current, image, name }: ProfileValues) => {
	const save = useMutation({
		mutationFn: async (values: ProfileValues) => {
			await unwrap(authClient.updateUser({ image: values.image || null, name: values.name }));
			if (values.email !== current) {
				await unwrap(authClient.changeEmail({ newEmail: values.email }));
			}
		},
		onError: () => toast.error(m.account_profile_error()),
		onSuccess: () => toast.success(m.account_profile_saved()),
	});
	const onSubmit = useFormDialog({
		reset: false,
		submit: (value: ProfileValues) =>
			save.mutateAsync({ email: value.email.trim(), image: value.image.trim(), name: value.name.trim() }),
	});
	const form = useAppForm({ defaultValues: { email: current, image, name }, onSubmit, validators: { onChange: profileSchema } });

	return (
		<form.AppForm>
			<form.Form className="flex flex-col gap-4">
				<form.AppField name="name">
					{(field) => <field.Text label={m.account_profile_name()} maxLength={USER_NAME_MAX_LENGTH} />}
				</form.AppField>
				<form.AppField name="email">
					{(field) => (
						<field.Text
							autoComplete="email"
							description={m.account_profile_email_hint()}
							label={m.account_profile_email()}
							type="email"
						/>
					)}
				</form.AppField>
				<form.AppField name="image">{(field) => <field.Text label={m.account_profile_image()} type="url" />}</form.AppField>
				<div>
					<form.SubmitButton>{m.account_profile_save()}</form.SubmitButton>
				</div>
			</form.Form>
		</form.AppForm>
	);
};

export const ProfileForm = () => {
	const { data } = authClient.useSession();

	if (!data) {
		return null;
	}

	return <ProfileFields email={data.user.email} image={data.user.image ?? ""} key={data.user.id} name={data.user.name} />;
};
