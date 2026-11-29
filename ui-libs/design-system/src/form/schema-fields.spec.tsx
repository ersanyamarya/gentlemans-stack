import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ui } from "./form-meta";
import { schemaDefaults } from "./schema-defaults";
import { SchemaFields } from "./schema-fields";
import type { SchemaFieldsLabels } from "./schema-fields-labels";
import { useAppForm } from "./use-app-form";

afterEach(cleanup);

const labels: SchemaFieldsLabels = {
	array: { add: "Add row", drag: "Drag", moveDown: "Move down", moveUp: "Move up", remove: "Remove row" },
	date: { placeholder: "Pick a date", time: "Time" },
	multiSelect: { empty: "Nothing found", placeholder: "Select...", remove: "Remove", search: "Search" },
	password: { hide: "Hide", show: "Show" },
	tags: { remove: "Remove tag" },
	wizard: { back: "Back", next: "Next", step: (current, total) => `Step ${current} of ${total}`, submit: "Finish" },
};

type HarnessProps = {
	defaultValues?: Record<string, unknown>;
	layout?: Parameters<typeof SchemaFields>[0]["layout"];
	onSubmit?: (value: unknown) => void;
	schema: z.ZodObject;
};

const Harness = ({ defaultValues, layout, onSubmit, schema }: HarnessProps) => {
	const form = useAppForm({
		defaultValues: { ...schemaDefaults(schema), ...defaultValues },
		onSubmit: ({ value }) => onSubmit?.(value),
		validators: { onChange: schema },
	});

	return (
		<form.AppForm>
			<form.Form>
				<SchemaFields labels={labels} layout={layout} schema={schema} />
				<form.SubmitButton>Save</form.SubmitButton>
			</form.Form>
		</form.AppForm>
	);
};

const flat = z.object({
	age: ui.number(z.number({ error: "Age is required" }).min(18, "Must be 18 or older").max(99), { label: () => "Age", step: 1 }),
	bio: ui.textarea(z.string().max(280), { counter: true, label: () => "Bio" }),
	email: ui.text(z.string().trim().min(1, "Email is required").max(254).pipe(z.email("Enter a valid email")), {
		label: () => "Email",
	}),
	name: ui.text(z.string().trim().min(1, "Name is required").max(100), { autoComplete: "name", label: () => "Name" }),
	newsletter: ui.switch(z.boolean(), { label: () => "Newsletter" }),
	password: ui.password(z.string().min(8, "At least 8 characters"), { autoComplete: "new-password", label: () => "Password" }),
	plan: ui.select(z.enum(["free", "pro", "team", "enterprise"]).optional(), { label: () => "Plan" }),
});

describe("SchemaFields: flat schema", () => {
	it("renders each field with its label and the limits from the schema", () => {
		render(<Harness schema={flat} />);
		expect(screen.getByLabelText("Name").getAttribute("maxlength")).toBe("100");
		expect(screen.getByLabelText("Name").getAttribute("autocomplete")).toBe("name");
		expect(screen.getByLabelText("Email").getAttribute("type")).toBe("email");
		expect(screen.getByLabelText("Age").getAttribute("min")).toBe("18");
		expect(screen.getByLabelText("Age").getAttribute("max")).toBe("99");
		expect(screen.getByLabelText("Password").getAttribute("autocomplete")).toBe("new-password");
		expect(screen.getByLabelText("Bio").tagName).toBe("TEXTAREA");
		expect(screen.getByText("0 / 280")).toBeTruthy();
		expect(screen.getByRole("switch", { name: "Newsletter" })).toBeTruthy();
	});

	it("shows the schema's error once a field is touched", async () => {
		render(<Harness schema={flat} />);
		fireEvent.change(screen.getByLabelText("Email"), { target: { value: "nope" } });
		expect(await screen.findByText("Enter a valid email")).toBeTruthy();
		fireEvent.change(screen.getByLabelText("Age"), { target: { value: "12" } });
		expect(await screen.findByText("Must be 18 or older")).toBeTruthy();
	});

	it("submits typed values, and an empty number and an empty optional select stay undefined", async () => {
		const onSubmit = vi.fn();
		render(<Harness onSubmit={onSubmit} schema={flat} />);
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Ada" } });
		fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
		fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct horse" } });
		fireEvent.change(screen.getByLabelText("Age"), { target: { value: "36" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(onSubmit).toHaveBeenCalled());
		expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({ age: 36, email: "ada@example.com", name: "Ada", newsletter: false });
		const submitted: { plan?: string } = onSubmit.mock.calls[0]?.[0] ?? {};
		expect(submitted.plan).toBeUndefined();
	});

	it("maps the empty choice of an optional select back to undefined", async () => {
		const onSubmit = vi.fn();
		render(<Harness onSubmit={onSubmit} schema={flat} />);
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Ada" } });
		fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
		fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct horse" } });
		fireEvent.change(screen.getByLabelText("Age"), { target: { value: "36" } });
		fireEvent.change(screen.getByLabelText("Plan"), { target: { value: "pro" } });
		fireEvent.change(screen.getByLabelText("Plan"), { target: { value: "" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(onSubmit).toHaveBeenCalled());
		const submitted: { plan?: string } = onSubmit.mock.calls[0]?.[0] ?? {};
		expect(submitted.plan).toBeUndefined();
	});

	it("blocks the submit while a field is invalid", async () => {
		const onSubmit = vi.fn();
		render(<Harness onSubmit={onSubmit} schema={flat} />);
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(await screen.findByText("Name is required")).toBeTruthy();
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it("falls back to the key as the label when the schema has no meta", () => {
		render(<Harness schema={z.object({ title: z.string() })} />);
		expect(screen.getByLabelText("title")).toBeTruthy();
	});

	it("fails loudly for a type with no widget", () => {
		const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
		expect(() => render(<Harness schema={z.object({ id: z.bigint() })} />)).toThrow("has no widget");
		spy.mockRestore();
	});
});

describe("SchemaFields: lists of primitives", () => {
	const lists = z.object({
		interests: ui.multiSelect(z.array(z.enum(["chess", "hiking", "music"])).max(2), { label: () => "Interests" }),
		skills: ui.tags(z.array(z.string().max(8)).max(3), { label: () => "Skills", suggestions: ["react"] }),
	});

	it("adds and removes tags, with the element and array limits", () => {
		const onSubmit = vi.fn();
		render(<Harness onSubmit={onSubmit} schema={lists} />);
		const skills = screen.getByLabelText("Skills");
		expect(skills.getAttribute("maxlength")).toBe("8");
		fireEvent.change(skills, { target: { value: "react" } });
		fireEvent.keyDown(skills, { key: "Enter" });
		expect(screen.getByRole("button", { name: "Remove tag react" })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Remove tag react" }));
		expect(screen.queryByRole("button", { name: "Remove tag react" })).toBeNull();
	});

	it("picks multi-select values from the enum", async () => {
		render(<Harness schema={lists} />);
		fireEvent.click(screen.getAllByRole("combobox").find((box) => box.textContent === "Select...") as HTMLElement);
		await screen.findByPlaceholderText("Search");
		fireEvent.click(screen.getByText("chess"));
		fireEvent.click(screen.getByText("music"));
		expect(await screen.findByRole("button", { name: "Remove chess" })).toBeTruthy();
		expect(screen.getByRole("button", { name: "Remove music" })).toBeTruthy();
	});
});

describe("SchemaFields: discriminated union", () => {
	const contactSchema = z.object({
		contact: ui.group(
			z.discriminatedUnion("kind", [
				z.object({
					address: ui.text(z.email("Enter a valid email"), { label: () => "Email address" }),
					kind: ui.select(z.literal("email"), {
						label: () => "Contact by",
						options: [
							{ label: () => "Email", value: "email" },
							{ label: () => "Phone", value: "phone" },
						],
					}),
				}),
				z.object({
					kind: z.literal("phone"),
					number: ui.text(z.string().min(5, "Too short"), { label: () => "Phone number" }),
				}),
			]),
			{ label: () => "Contact" }
		),
	});

	it("renders the discriminator and only the active branch, and drops the other branch's values on a switch", async () => {
		const onSubmit = vi.fn();
		render(<Harness onSubmit={onSubmit} schema={contactSchema} />);
		expect(screen.getByRole("radio", { name: "Email" })).toBeTruthy();
		expect(screen.getByLabelText("Email address")).toBeTruthy();
		expect(screen.queryByLabelText("Phone number")).toBeNull();
		fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "ada@example.com" } });
		fireEvent.click(screen.getByRole("radio", { name: "Phone" }));
		expect(await screen.findByLabelText("Phone number")).toBeTruthy();
		expect(screen.queryByLabelText("Email address")).toBeNull();
		fireEvent.change(screen.getByLabelText("Phone number"), { target: { value: "0123456" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ contact: { kind: "phone", number: "0123456" } }));
	});
});
