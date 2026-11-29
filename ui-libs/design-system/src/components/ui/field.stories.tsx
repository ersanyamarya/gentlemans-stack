import type { Meta, StoryObj } from "@storybook/react-vite";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "./field";
import { Input } from "./input";

const meta = { component: Field, title: "Inputs/Field" } satisfies Meta<typeof Field>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	render: () => (
		<Field className="w-80">
			<FieldLabel htmlFor="field-email">Email</FieldLabel>
			<Input id="field-email" type="email" />
			<FieldDescription>We only use it to sign you in.</FieldDescription>
		</Field>
	),
};

export const Invalid: Story = {
	render: () => (
		<Field className="w-80" data-invalid>
			<FieldLabel htmlFor="field-name">Name</FieldLabel>
			<Input aria-invalid id="field-name" />
			<FieldError>Name is required.</FieldError>
		</Field>
	),
};

export const Group: Story = {
	render: () => (
		<FieldSet className="w-80">
			<FieldLegend>Profile</FieldLegend>
			<FieldGroup>
				<Field>
					<FieldLabel htmlFor="field-first">First name</FieldLabel>
					<Input id="field-first" />
				</Field>
				<Field>
					<FieldLabel htmlFor="field-last">Last name</FieldLabel>
					<Input id="field-last" />
				</Field>
			</FieldGroup>
		</FieldSet>
	),
};
