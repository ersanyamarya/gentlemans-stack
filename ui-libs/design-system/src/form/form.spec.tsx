import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { useAppForm } from "./use-app-form";

afterEach(cleanup);

const schema = z.object({
	accepted: z.boolean().refine((value) => value, "Accept the terms"),
	age: z.number({ error: "Age is required" }).min(18, "Must be 18 or older"),
	email: z.email("Enter a valid email"),
	password: z.string().min(8, "At least 8 characters"),
	role: z.string().min(1, "Pick a role"),
});

type Values = { accepted: boolean; age: number | undefined; email: string; password: string; role: string };

const defaultValues: Values = { accepted: false, age: undefined, email: "", password: "", role: "member" };
const roles = [
	{ label: "Admin", value: "admin" },
	{ label: "Member", value: "member" },
];

const SignUp = ({ onSubmit }: { onSubmit: (values: Values) => Promise<void> | void }) => {
	const form = useAppForm({ defaultValues, onSubmit: ({ value }) => onSubmit(value), validators: { onChange: schema } });

	return (
		<form.AppForm>
			<form.Form>
				<form.AppField name="email">{(field) => <field.Text label="Email" type="email" />}</form.AppField>
				<form.AppField name="password">
					{(field) => <field.Password label="Password" visibilityLabels={{ hide: "Hide", show: "Show" }} />}
				</form.AppField>
				<form.AppField name="age">{(field) => <field.Number label="Age" />}</form.AppField>
				<form.AppField name="role">{(field) => <field.Select label="Role" options={roles} />}</form.AppField>
				<form.AppField name="accepted">{(field) => <field.Toggle label="Accept the terms" />}</form.AppField>
				<form.SubmitButton>Create account</form.SubmitButton>
			</form.Form>
		</form.AppForm>
	);
};

const fillValid = () => {
	fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
	fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct horse" } });
	fireEvent.change(screen.getByLabelText("Age"), { target: { value: "36" } });
	fireEvent.click(screen.getByRole("checkbox", { name: "Accept the terms" }));
};

describe("useAppForm", () => {
	it("shows no errors before interaction", () => {
		render(<SignUp onSubmit={vi.fn()} />);
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("shows the inline error once a field is touched", async () => {
		render(<SignUp onSubmit={vi.fn()} />);
		const email = screen.getByLabelText("Email");
		fireEvent.change(email, { target: { value: "nope" } });
		fireEvent.blur(email);
		expect(await screen.findByText("Enter a valid email")).toBeTruthy();
		expect(email.getAttribute("aria-invalid")).toBe("true");
	});

	it("does not call onSubmit while invalid and shows every error after the attempt", async () => {
		const onSubmit = vi.fn();
		render(<SignUp onSubmit={onSubmit} />);
		fireEvent.click(screen.getByRole("button", { name: "Create account" }));
		expect(await screen.findByText("At least 8 characters")).toBeTruthy();
		expect(screen.getByText("Age is required")).toBeTruthy();
		expect(screen.getByText("Accept the terms", { selector: "[role=alert]" })).toBeTruthy();
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it("calls onSubmit with the typed values once valid", async () => {
		const onSubmit = vi.fn();
		render(<SignUp onSubmit={onSubmit} />);
		fillValid();
		fireEvent.click(screen.getByRole("button", { name: "Create account" }));
		await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
		expect(onSubmit).toHaveBeenCalledWith({
			accepted: true,
			age: 36,
			email: "ada@example.com",
			password: "correct horse",
			role: "member",
		});
	});

	it("disables the submit button and marks it busy while submitting", async () => {
		let finish: () => void = () => undefined;
		const onSubmit = vi.fn(
			() =>
				new Promise<void>((resolve) => {
					finish = resolve;
				})
		);
		render(<SignUp onSubmit={onSubmit} />);
		fillValid();
		const button = screen.getByRole("button", { name: "Create account" }) as HTMLButtonElement;
		fireEvent.click(button);
		await waitFor(() => expect(button.disabled).toBe(true));
		expect(button.getAttribute("aria-busy")).toBe("true");
		finish();
		await waitFor(() => expect(button.disabled).toBe(false));
	});
});

describe("field.Array", () => {
	const inviteSchema = z.object({
		invites: z
			.array(z.object({ email: z.email("Enter a valid email"), role: z.string() }))
			.min(1, "Add at least one invite")
			.max(3),
	});
	type Invites = { invites: { email: string; role: string }[] };
	const newInvite = { email: "", role: "member" };

	const Invite = ({ initial, onSubmit }: { initial: Invites["invites"]; onSubmit: (values: Invites) => void }) => {
		const form = useAppForm({
			defaultValues: { invites: initial },
			onSubmit: ({ value }) => onSubmit(value),
			validators: { onChange: inviteSchema },
		});

		return (
			<form.AppForm>
				<form.Form>
					<form.AppField mode="array" name="invites">
						{(field) => (
							<field.Array
								addLabel="Add invite"
								label="Invites"
								max={3}
								moveDownLabel="Move down"
								moveUpLabel="Move up"
								newItem={newInvite}
								removeLabel="Remove"
							>
								{(index) => (
									<>
										<form.AppField name={`invites[${index}].email`}>
											{(f) => <f.Text hideLabel label={`Email ${index + 1}`} />}
										</form.AppField>
										<form.AppField name={`invites[${index}].role`}>
											{(f) => <f.Select hideLabel label={`Role ${index + 1}`} options={roles} variant="select" />}
										</form.AppField>
									</>
								)}
							</field.Array>
						)}
					</form.AppField>
					<form.SubmitButton>Send</form.SubmitButton>
				</form.Form>
			</form.AppForm>
		);
	};

	it("adds object rows, edits them, reorders and submits the values in order", async () => {
		const onSubmit = vi.fn();
		render(<Invite initial={[{ email: "a@example.com", role: "member" }]} onSubmit={onSubmit} />);
		fireEvent.click(screen.getByRole("button", { name: "Add invite" }));
		fireEvent.change(screen.getByLabelText("Email 2"), { target: { value: "b@example.com" } });
		fireEvent.change(screen.getByLabelText("Role 2"), { target: { value: "admin" } });
		fireEvent.click(screen.getByRole("button", { name: "Move up 2" }));
		fireEvent.click(screen.getByRole("button", { name: "Send" }));
		await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
		expect(onSubmit).toHaveBeenCalledWith({
			invites: [
				{ email: "b@example.com", role: "admin" },
				{ email: "a@example.com", role: "member" },
			],
		});
	});

	it("shows a row error on its field and the array error once submit was attempted", async () => {
		const onSubmit = vi.fn();
		const { unmount } = render(<Invite initial={[{ email: "nope", role: "member" }]} onSubmit={onSubmit} />);
		fireEvent.click(screen.getByRole("button", { name: "Send" }));
		expect(await screen.findByText("Enter a valid email")).toBeTruthy();
		unmount();
		render(<Invite initial={[]} onSubmit={onSubmit} />);
		fireEvent.click(screen.getByRole("button", { name: "Send" }));
		expect(await screen.findByText("Add at least one invite")).toBeTruthy();
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it("removes a row and never shares the new-row object between rows", () => {
		render(<Invite initial={[]} onSubmit={vi.fn()} />);
		fireEvent.click(screen.getByRole("button", { name: "Add invite" }));
		fireEvent.click(screen.getByRole("button", { name: "Add invite" }));
		fireEvent.change(screen.getByLabelText("Email 1"), { target: { value: "x@example.com" } });
		expect((screen.getByLabelText("Email 2") as HTMLInputElement).value).toBe("");
		fireEvent.click(screen.getByRole("button", { name: "Remove 1" }));
		expect(screen.queryByLabelText("Email 2")).toBeNull();
		expect((screen.getByLabelText("Email 1") as HTMLInputElement).value).toBe("");
	});
});
