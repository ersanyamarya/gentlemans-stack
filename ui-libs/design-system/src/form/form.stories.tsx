import type { Meta, StoryObj } from "@storybook/react-vite";
import { z } from "zod";
import { useAppForm } from "./use-app-form";

const roles = ["Admin", "Editor", "Member"].map((label) => ({ label, value: label.toLowerCase() }));
const cities = ["Berlin", "London", "Madrid", "Paris", "Rome", "Vienna"].map((label) => ({ label, value: label.toLowerCase() }));

const schema = z.object({
	accepted: z.boolean().refine((value) => value, "Accept the terms to continue."),
	age: z.number({ error: "Age is required." }).min(18, "You must be 18 or older."),
	bio: z.string().max(500),
	city: z.string().min(1, "Pick a city."),
	email: z.email("Enter a valid email address."),
	expires: z.date({ error: "Pick an expiry date." }),
	newsletter: z.boolean(),
	password: z.string().min(8, "Use at least 8 characters."),
	role: z.string().min(1),
	starts: z.date({ error: "Pick a start." }),
});

const defaultValues = {
	accepted: false,
	age: undefined as number | undefined,
	bio: "",
	city: "",
	email: "",
	expires: undefined as Date | undefined,
	newsletter: true,
	password: "",
	role: "member",
	starts: undefined as Date | undefined,
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const FormDemo = () => {
	const form = useAppForm({
		defaultValues,
		onSubmit: async () => {
			await wait(1200);
		},
		validators: { onChange: schema },
	});

	return (
		<form.AppForm>
			<form.Form className="flex w-96 flex-col gap-5">
				<form.AppField name="email">{(field) => <field.Text label="Email" type="email" />}</form.AppField>
				<form.AppField name="password">
					{(field) => (
						<field.Password
							description="At least 8 characters."
							label="Password"
							visibilityLabels={{ hide: "Hide password", show: "Show password" }}
						/>
					)}
				</form.AppField>
				<form.AppField name="age">{(field) => <field.Number label="Age" min={0} />}</form.AppField>
				<form.AppField name="role">{(field) => <field.Select label="Role" options={roles} />}</form.AppField>
				<form.AppField name="city">
					{(field) => (
						<field.Select
							emptyText="No city found."
							label="City"
							options={cities}
							placeholder="Pick a city"
							searchPlaceholder="Search cities"
						/>
					)}
				</form.AppField>
				<form.AppField name="bio">{(field) => <field.Text label="Bio" maxLength={500} />}</form.AppField>
				<form.AppField name="starts">
					{(field) => <field.DateTime label="Starts" placeholder="Pick a day" timeLabel="Start time" />}
				</form.AppField>
				<form.AppField name="expires">{(field) => <field.Date label="Expires" placeholder="Pick a day" />}</form.AppField>
				<form.AppField name="newsletter">
					{(field) => <field.Toggle card control="switch" description="One email a month." label="Newsletter" />}
				</form.AppField>
				<form.AppField name="accepted">{(field) => <field.Toggle label="I accept the terms" />}</form.AppField>
				<form.SubmitButton>Create account</form.SubmitButton>
			</form.Form>
		</form.AppForm>
	);
};

const meta = {
	component: FormDemo,
	parameters: { layout: "padded" },
	title: "Inputs/Form",
} satisfies Meta<typeof FormDemo>;

export default meta;

type Story = StoryObj<typeof meta>;

export const AllFields: Story = {};
