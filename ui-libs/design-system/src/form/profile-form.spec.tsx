import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "./profile-form.fixture";
import { MAX_LANGUAGES, profileLabels, profileLayout, profileSchema, profileStepsLayout } from "./profile-form.fixture";
import { schemaDefaults } from "./schema-defaults";
import { SchemaFields } from "./schema-fields";
import { useAppForm } from "./use-app-form";

afterEach(cleanup);

type Layout = typeof profileLayout;

const ProfileForm = ({ layout = profileLayout, onSubmit }: { layout?: Layout; onSubmit?: (value: Profile) => void }) => {
	const form = useAppForm({
		defaultValues: schemaDefaults(profileSchema),
		onSubmit: ({ value }) => onSubmit?.(value as Profile),
		validators: { onChange: profileSchema },
	});

	return (
		<form.AppForm>
			<form.Form>
				<SchemaFields labels={profileLabels} layout={layout} schema={profileSchema} />
				<form.SubmitButton>Save</form.SubmitButton>
			</form.Form>
		</form.AppForm>
	);
};

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string, role = "button") => fireEvent.click(screen.getByRole(role, { name }));

const fillRequired = () => {
	type("Full name", "Ada Lovelace");
	type("Age", "36");
	type("Email", "ada@example.com");
	type("City", "London");
	type("Postal code", "N1 1AA");
	type("Address line", "12 Main Street");
	type("Country", "GB");
	click("student", "radio");
};

describe("profile form (acceptance fixture)", () => {
	it("renders every field with its label, and hides the conditional ones", () => {
		render(<ProfileForm />);
		for (const label of ["Full name", "Age", "Email", "Bio", "Address line", "City", "Postal code", "Country", "Skills"]) {
			expect(screen.getByLabelText(label)).toBeTruthy();
		}
		expect(screen.getByRole("group", { name: "Address" })).toBeTruthy();
		expect(screen.getByText("Languages")).toBeTruthy();
		expect(screen.getByText("Interests")).toBeTruthy();
		expect(screen.getByRole("switch", { name: "Send me the newsletter" })).toBeTruthy();
		expect(screen.queryByLabelText("State")).toBeNull();
		expect(screen.queryByLabelText("Company")).toBeNull();
		expect(screen.queryByText("Frequency")).toBeNull();
	});

	it("shows the age and email errors from the schema", async () => {
		render(<ProfileForm />);
		type("Age", "17");
		type("Email", "nope");
		expect(await screen.findByText("Must be at least 18")).toBeTruthy();
		expect(await screen.findByText("Enter a valid email")).toBeTruthy();
	});

	it("puts the nested fields under address.* and shows State once a country is chosen", async () => {
		render(<ProfileForm />);
		expect(screen.getByLabelText("City").getAttribute("name")).toBe("address.city");
		type("Country", "DE");
		const state = await screen.findByLabelText("State");
		fireEvent.change(state, { target: { value: "Bavaria" } });
		expect((screen.getByLabelText("State") as HTMLInputElement).value).toBe("Bavaria");
		type("Country", "");
		await waitFor(() => expect(screen.queryByLabelText("State")).toBeNull());
		type("Country", "DE");
		expect(((await screen.findByLabelText("State")) as HTMLInputElement).value).toBe("");
	});

	it("shows Company only while employed, resets it, and requires it only then", async () => {
		const onSubmit = vi.fn();
		render(<ProfileForm onSubmit={onSubmit} />);
		fillRequired();
		click("employed", "radio");
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(await screen.findByText("Company is required")).toBeTruthy();
		expect(onSubmit).not.toHaveBeenCalled();
		type("Company", "Acme");
		click("student", "radio");
		await waitFor(() => expect(screen.queryByLabelText("Company")).toBeNull());
		click("employed", "radio");
		expect(((await screen.findByLabelText("Company")) as HTMLInputElement).value).toBe("");
	});

	it("shows Frequency once the newsletter is on, and requires it", async () => {
		const onSubmit = vi.fn();
		render(<ProfileForm onSubmit={onSubmit} />);
		fillRequired();
		click("Send me the newsletter", "switch");
		expect(await screen.findByText("Frequency")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(await screen.findByText("Frequency is required")).toBeTruthy();
		click("weekly", "radio");
		await waitFor(() => expect(screen.queryByText("Frequency is required")).toBeNull());
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(onSubmit).toHaveBeenCalled());
	});

	it("adds, removes and reorders languages, and stops adding at the maximum", async () => {
		render(<ProfileForm />);
		click("Add language");
		click("Add language");
		expect(screen.getAllByLabelText("Language")).toHaveLength(2);
		fireEvent.change(screen.getAllByLabelText("Language")[0] as HTMLElement, { target: { value: "de" } });
		fireEvent.change(screen.getAllByLabelText("Language")[1] as HTMLElement, { target: { value: "fr" } });
		click("Move down 1");
		await waitFor(() => expect((screen.getAllByLabelText("Language")[0] as HTMLSelectElement).value).toBe("fr"));
		click("Remove 1");
		await waitFor(() => expect(screen.getAllByLabelText("Language")).toHaveLength(1));
		for (let row = 1; row < MAX_LANGUAGES; row += 1) {
			click("Add language");
		}
		await waitFor(() => expect(screen.getAllByLabelText("Language")).toHaveLength(MAX_LANGUAGES));
		expect(screen.getByRole("button", { name: "Add language" }).hasAttribute("disabled")).toBe(true);
	});

	it("collects the tags and submits the whole profile", async () => {
		const onSubmit = vi.fn();
		render(<ProfileForm onSubmit={onSubmit} />);
		fillRequired();
		click("Add language");
		fireEvent.change(screen.getByLabelText("Language"), { target: { value: "en" } });
		// seven levels: the field is a searchable combobox, not a native select
		fireEvent.click(screen.getByLabelText("Level"));
		fireEvent.click(await screen.findByText("native"));
		const skills = screen.getByLabelText("Skills");
		fireEvent.change(skills, { target: { value: "react" } });
		fireEvent.keyDown(skills, { key: "Enter" });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(onSubmit).toHaveBeenCalled());
		expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
			address: { city: "London", country: "GB" },
			age: 36,
			email: "ada@example.com",
			employment: "student",
			interests: [],
			languages: [{ language: "en", level: "native" }],
			name: "Ada Lovelace",
			newsletter: false,
			skills: ["react"],
		});
	});

	it("puts the layout's rows side by side", () => {
		render(<ProfileForm />);
		const row = screen.getByLabelText("Full name").closest(".grid");
		expect(row?.querySelector('[name="age"]')).toBeTruthy();
		expect(screen.getByLabelText("City").closest(".grid")?.querySelector('[name="address.postalCode"]')).toBeTruthy();
	});

	it("walks the steps layout: Next validates the step, a group included, and the last step submits", async () => {
		const onSubmit = vi.fn();
		render(<ProfileForm layout={profileStepsLayout as unknown as Layout} onSubmit={onSubmit} />);
		expect(screen.getByText("About you")).toBeTruthy();
		click("Next");
		expect(await screen.findByText("Full name is required".replace("Full name", "Name"))).toBeTruthy();
		type("Full name", "Ada Lovelace");
		type("Age", "36");
		type("Email", "ada@example.com");
		click("Next");
		expect(await screen.findByText("Where you live and speak")).toBeTruthy();
		click("Next");
		expect(await screen.findByText("City is required")).toBeTruthy();
		expect(screen.queryByText("Preferences")).toBeNull();
		type("City", "London");
		type("Postal code", "N1 1AA");
		type("Address line", "12 Main Street");
		type("Country", "GB");
		click("Next");
		expect(await screen.findByText("Preferences")).toBeTruthy();
		click("student", "radio");
		click("Save profile");
		await waitFor(() => expect(onSubmit).toHaveBeenCalled());
	});
});
