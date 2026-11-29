import { ActionButton, Input, Label, toast } from "@gentlemans-stack/design-system";
import { useMutation } from "@tanstack/react-query";
import { useCallback } from "react";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { m } from "../../paraglide/messages.js";

export const ProfileForm = () => {
	const { data } = authClient.useSession();
	const save = useMutation({
		mutationFn: (values: { image: string; name: string }) =>
			unwrap(authClient.updateUser({ image: values.image || null, name: values.name })),
		onError: () => toast.error(m.account_profile_error()),
		onSuccess: () => toast.success(m.account_profile_saved()),
	});

	const handleSubmit = useCallback(
		(event: React.FormEvent<HTMLFormElement>) => {
			event.preventDefault();
			const form = new FormData(event.currentTarget);
			save.mutate({ image: String(form.get("image")), name: String(form.get("name")) });
		},
		[save]
	);

	if (!data) {
		return null;
	}

	return (
		<form className="flex flex-col gap-4" key={data.user.id} onSubmit={handleSubmit}>
			<div className="flex flex-col gap-2">
				<Label htmlFor="profile-name">{m.account_profile_name()}</Label>
				<Input defaultValue={data.user.name} id="profile-name" name="name" required />
			</div>
			<div className="flex flex-col gap-2">
				<Label htmlFor="profile-image">{m.account_profile_image()}</Label>
				<Input defaultValue={data.user.image ?? ""} id="profile-image" name="image" type="url" />
			</div>
			<ActionButton pending={save.isPending} type="submit">
				{m.account_profile_save()}
			</ActionButton>
		</form>
	);
};
