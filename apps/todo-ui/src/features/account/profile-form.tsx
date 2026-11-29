import { toast } from "@gentlemans-stack/design-system";
import { useAppForm } from "@gentlemans-stack/design-system/form";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { optionalUrl, requiredText } from "../../lib/form-schemas";
import { m } from "../../paraglide/messages.js";

const NAME_MAX_LENGTH = 100;

const profileSchema = z.object({ image: optionalUrl(), name: requiredText({ max: NAME_MAX_LENGTH }) });

const ProfileFields = ({ image, name }: { image: string; name: string }) => {
	const save = useMutation({
		mutationFn: (values: { image: string; name: string }) =>
			unwrap(authClient.updateUser({ image: values.image || null, name: values.name })),
		onError: () => toast.error(m.account_profile_error()),
		onSuccess: () => toast.success(m.account_profile_saved()),
	});
	const form = useAppForm({
		defaultValues: { image, name },
		onSubmit: async ({ value }) => {
			try {
				await save.mutateAsync({ image: value.image.trim(), name: value.name.trim() });
			} catch {
				// `onError` above already toasted the failure; the form keeps the typed values.
			}
		},
		validators: { onChange: profileSchema },
	});

	return (
		<form.AppForm>
			<form.Form className="flex flex-col gap-4">
				<form.AppField name="name">
					{(field) => <field.Text label={m.account_profile_name()} maxLength={NAME_MAX_LENGTH} />}
				</form.AppField>
				<form.AppField name="image">{(field) => <field.Text label={m.account_profile_image()} type="url" />}</form.AppField>
				<form.SubmitButton>{m.account_profile_save()}</form.SubmitButton>
			</form.Form>
		</form.AppForm>
	);
};

export const ProfileForm = () => {
	const { data } = authClient.useSession();

	if (!data) {
		return null;
	}

	return <ProfileFields image={data.user.image ?? ""} key={data.user.id} name={data.user.name} />;
};
