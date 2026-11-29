import type { Meta, StoryObj } from "@storybook/react-vite";
import { z } from "zod";
import { ui } from "./form-meta";
import { profileLabels, profileLayout, profileSchema, profileStepsLayout } from "./profile-form.fixture";
import { SchemaFields } from "./schema-fields";
import { useAppForm } from "./use-app-form";

const meta = { title: "Forms/SchemaFields" } satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const flatSchema = z.object({
	age: ui.number(z.number({ error: "Age is required" }).min(18, "You must be 18 or older").max(99), { label: () => "Age" }),
	bio: ui.textarea(z.string().max(280), { counter: true, hint: () => "Shown on your public profile.", label: () => "Bio" }),
	email: ui.text(z.string().trim().min(1, "Email is required").max(254).pipe(z.email("Enter a valid email")), {
		label: () => "Email",
	}),
	name: ui.text(z.string().trim().min(1, "Name is required").max(100), { autoComplete: "name", label: () => "Name" }),
	newsletter: ui.switch(z.boolean(), { label: () => "Send me the newsletter" }),
	password: ui.password(z.string().min(8, "Use at least 8 characters"), { autoComplete: "new-password", label: () => "Password" }),
	plan: ui.select(z.enum(["free", "pro", "team", "enterprise"]).optional(), { label: () => "Plan" }),
});

const Flat = () => {
	const form = useAppForm({ onSubmit: () => wait(800), schema: flatSchema });

	return (
		<form.AppForm>
			<form.Form className="flex w-96 flex-col gap-5">
				<SchemaFields labels={profileLabels} />
				<form.SubmitButton>Save</form.SubmitButton>
			</form.Form>
		</form.AppForm>
	);
};

/** A flat Zod object: the widget, label and limits of every field come from the schema. */
export const FlatSchema: Story = { name: "Flat", render: () => <Flat /> };

const Profile = ({ steps }: { steps?: boolean }) => {
	const form = useAppForm({ onSubmit: () => wait(800), schema: profileSchema });

	return (
		<form.AppForm>
			{steps ? (
				<div className="w-[32rem]">
					<SchemaFields labels={profileLabels} layout={profileStepsLayout} />
				</div>
			) : (
				<form.Form className="flex w-[32rem] flex-col gap-5">
					<SchemaFields labels={profileLabels} layout={profileLayout} />
					<form.SubmitButton>Save profile</form.SubmitButton>
				</form.Form>
			)}
		</form.AppForm>
	);
};

/**
 * Nested group (address), array of objects (languages: add, remove, drag), tags, multi-select, rows (name + age) and
 * conditional fields: State after a country, Company when employed, Frequency when the newsletter is on.
 */
export const ProfileForm: Story = { name: "Profile", render: () => <Profile /> };

/** The same schema split into three steps by the layout: Next validates one step (the address group included). */
export const ProfileSteps: Story = { name: "Steps", render: () => <Profile steps /> };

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
				number: ui.text(z.string().min(5, "Enter a phone number"), { label: () => "Phone number" }),
			}),
		]),
		{ label: () => "Contact" }
	),
});

const Union = () => {
	const form = useAppForm({ onSubmit: () => wait(800), schema: contactSchema });

	return (
		<form.AppForm>
			<form.Form className="flex w-96 flex-col gap-5">
				<SchemaFields labels={profileLabels} />
				<form.SubmitButton>Save</form.SubmitButton>
			</form.Form>
		</form.AppForm>
	);
};

/** A `z.discriminatedUnion`: pick the method and only that branch's fields show; switching drops the other branch's values. */
export const UnionSchema: Story = { name: "Union", render: () => <Union /> };
