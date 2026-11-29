import {
	ActionButton,
	Button,
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
	Input,
	Label,
	toast,
} from "@gentlemans-stack/design-system";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { NativeSelect } from "../../components/native-select";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { m } from "../../paraglide/messages.js";
import { USERS_KEY } from "./use-admin-action";

export const CreateUserDialog = () => {
	const queryClient = useQueryClient();
	const [open, setOpen] = useState(false);
	const create = useMutation({
		mutationFn: (values: { email: string; name: string; password: string; role: "admin" | "user" }) =>
			unwrap(authClient.admin.createUser(values)),
		onSuccess: async () => {
			toast.success(m.admin_create_done());
			setOpen(false);
			await queryClient.invalidateQueries({ queryKey: USERS_KEY });
		},
	});

	// Closing unmounts the form, which clears the password field; the failed attempt is dropped too.
	const handleOpenChange = useCallback(
		(next: boolean) => {
			setOpen(next);
			create.reset();
		},
		[create]
	);
	const handleSubmit = useCallback(
		(event: React.FormEvent<HTMLFormElement>) => {
			event.preventDefault();
			const form = new FormData(event.currentTarget);
			create.mutate({
				email: String(form.get("email")),
				name: String(form.get("name")),
				password: String(form.get("password")),
				role: form.get("role") === "admin" ? "admin" : "user",
			});
		},
		[create]
	);

	return (
		<Dialog onOpenChange={handleOpenChange} open={open}>
			<DialogTrigger asChild>
				<Button>{m.admin_create_open()}</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{m.admin_create_title()}</DialogTitle>
				</DialogHeader>
				<form className="flex flex-col gap-4" onSubmit={handleSubmit}>
					<div className="flex flex-col gap-2">
						<Label htmlFor="create-name">{m.admin_users_name()}</Label>
						<Input id="create-name" name="name" required />
					</div>
					<div className="flex flex-col gap-2">
						<Label htmlFor="create-email">{m.admin_users_email()}</Label>
						<Input id="create-email" name="email" required type="email" />
					</div>
					<div className="flex flex-col gap-2">
						<Label htmlFor="create-password">{m.admin_create_password()}</Label>
						<Input autoComplete="new-password" id="create-password" minLength={8} name="password" required type="password" />
					</div>
					<div className="flex flex-col gap-2">
						<Label htmlFor="create-role">{m.admin_users_role()}</Label>
						<NativeSelect defaultValue="user" id="create-role" name="role">
							<option value="user">user</option>
							<option value="admin">admin</option>
						</NativeSelect>
					</div>
					{create.isError ? (
						<p className="text-destructive text-sm" role="alert">
							{m.admin_create_error()}
						</p>
					) : null}
					<DialogFooter>
						<ActionButton pending={create.isPending} type="submit">
							{m.admin_create_submit()}
						</ActionButton>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
};
