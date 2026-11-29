import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { ShowErrors } from "./field-error";
import { ui } from "./form-meta";
import { SchemaFields } from "./schema-fields";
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

describe("showErrors", () => {
	const emailSchema = z.object({ email: z.email("Enter a valid email") });
	const fieldValidators = { onBlur: z.email("Field says invalid") };

	const EmailForm = ({ fieldLevel = false, showErrors }: { fieldLevel?: boolean; showErrors?: ShowErrors }) => {
		const form = useAppForm({
			defaultValues: { email: "" },
			validators: fieldLevel ? undefined : { onChange: emailSchema },
		});

		return (
			<form.AppForm>
				<form.Form>
					<form.AppField name="email" validators={fieldLevel ? fieldValidators : undefined}>
						{(field) => <field.Text label="Email" showErrors={showErrors} />}
					</form.AppField>
					<form.SubmitButton>Save</form.SubmitButton>
				</form.Form>
			</form.AppForm>
		);
	};

	const typeInvalid = () => {
		fireEvent.change(screen.getByLabelText("Email"), { target: { value: "nope" } });
	};
	const submit = () => {
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
	};

	it("keeps the default without a mode: shown once changed, and on submit of an untouched form", async () => {
		const { unmount } = render(<EmailForm />);
		typeInvalid();
		expect(await screen.findByText("Enter a valid email")).toBeTruthy();
		unmount();
		render(<EmailForm />);
		submit();
		expect(await screen.findByText("Enter a valid email")).toBeTruthy();
	});

	it("blur: no error while typing, the error after blur", async () => {
		render(<EmailForm showErrors="blur" />);
		typeInvalid();
		await waitFor(() => expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).not.toBe("true"));
		expect(screen.queryByRole("alert")).toBeNull();
		fireEvent.blur(screen.getByLabelText("Email"));
		expect(await screen.findByText("Enter a valid email")).toBeTruthy();
	});

	it("blur: an untouched form still shows the error on submit", async () => {
		render(<EmailForm showErrors="blur" />);
		submit();
		expect(await screen.findByText("Enter a valid email")).toBeTruthy();
	});

	it("change: the error shows while typing, before any blur", async () => {
		render(<EmailForm showErrors="change" />);
		typeInvalid();
		expect(await screen.findByText("Enter a valid email")).toBeTruthy();
	});

	it("submit: no error after typing and blur, the error once submit was attempted", async () => {
		render(<EmailForm showErrors="submit" />);
		typeInvalid();
		fireEvent.blur(screen.getByLabelText("Email"));
		await waitFor(() => expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).not.toBe("true"));
		expect(screen.queryByRole("alert")).toBeNull();
		submit();
		expect(await screen.findByText("Enter a valid email")).toBeTruthy();
	});

	it("pairs with a field-level onBlur validator", async () => {
		render(<EmailForm fieldLevel showErrors="blur" />);
		typeInvalid();
		expect(screen.queryByRole("alert")).toBeNull();
		fireEvent.blur(screen.getByLabelText("Email"));
		expect(await screen.findByText("Field says invalid")).toBeTruthy();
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

describe("field.MultiSelect and field.Tags", () => {
	const listSchema = z.object({
		labels: z.array(z.string()).min(1, "Add a label"),
		roles: z.array(z.string()).min(1, "Pick a role"),
	});
	const lists = { labels: [] as string[], roles: [] as string[] };

	const Lists = ({ onSubmit }: { onSubmit: (values: typeof lists) => void }) => {
		const form = useAppForm({
			defaultValues: lists,
			onSubmit: ({ value }) => onSubmit(value),
			validators: { onChange: listSchema },
		});

		return (
			<form.AppForm>
				<form.Form>
					<form.AppField name="roles">
						{(field) => (
							<field.MultiSelect
								emptyLabel="None"
								label="Roles"
								options={roles}
								placeholder="Choose roles"
								removeLabel="Remove"
								searchPlaceholder="Search roles"
							/>
						)}
					</form.AppField>
					<form.AppField name="labels">{(field) => <field.Tags label="Labels" removeLabel="Remove tag" />}</form.AppField>
					<form.SubmitButton>Save</form.SubmitButton>
				</form.Form>
			</form.AppForm>
		);
	};

	it("shows both fields' errors on submit, then submits the chosen values", async () => {
		const onSubmit = vi.fn();
		render(<Lists onSubmit={onSubmit} />);
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(await screen.findByText("Pick a role")).toBeTruthy();
		expect(screen.getByText("Add a label")).toBeTruthy();

		fireEvent.click(screen.getByRole("combobox"));
		fireEvent.click(await screen.findByText("Admin"));
		const labels = screen.getByLabelText("Labels");
		fireEvent.change(labels, { target: { value: "bug" } });
		fireEvent.keyDown(labels, { key: "Enter" });
		fireEvent.keyDown(document.body, { key: "Escape" });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ labels: ["bug"], roles: ["admin"] }));
	});
});

const schemaFirst = z.object({
	email: ui.text(z.email("Enter a valid email"), { label: () => "Email" }),
	role: ui.text(z.string().min(1, "Role is required"), { label: () => "Role" }),
});

const schemaLabels = {
	array: { add: "Add", drag: "Drag", moveDown: "Down", moveUp: "Up", remove: "Remove" },
	date: { placeholder: "Pick", time: "Time" },
	multiSelect: { empty: "None", placeholder: "Pick", remove: "Remove", search: "Search" },
	password: { hide: "Hide", show: "Show" },
	tags: { remove: "Remove" },
};

const SchemaFirst = ({ onSubmit }: { onSubmit: (value: { email: string; role: string }) => void }) => {
	const form = useAppForm({
		defaultValues: { role: "member" },
		onSubmit: ({ value }) => onSubmit(value),
		schema: schemaFirst,
	});

	return (
		<form.AppForm>
			<form.Form>
				<SchemaFields labels={schemaLabels} />
				<form.SubmitButton>Save</form.SubmitButton>
			</form.Form>
		</form.AppForm>
	);
};

describe("useAppForm({ schema })", () => {
	it("derives the defaults, lets defaultValues override them, and renders SchemaFields without a schema prop", () => {
		render(<SchemaFirst onSubmit={vi.fn()} />);
		expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("");
		expect((screen.getByLabelText("Role") as HTMLInputElement).value).toBe("member");
	});

	it("validates with the schema and submits the typed value", async () => {
		const onSubmit = vi.fn();
		render(<SchemaFirst onSubmit={onSubmit} />);
		fireEvent.change(screen.getByLabelText("Email"), { target: { value: "nope" } });
		expect(await screen.findByText("Enter a valid email")).toBeTruthy();
		fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ email: "ada@example.com", role: "member" }));
	});
});
