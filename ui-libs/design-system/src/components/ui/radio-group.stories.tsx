import type { Meta, StoryObj } from "@storybook/react-vite";
import { Label } from "./label";
import { RadioGroup, RadioGroupItem } from "./radio-group";

const meta = { component: RadioGroup, title: "Inputs/RadioGroup" } satisfies Meta<typeof RadioGroup>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	render: () => (
		<RadioGroup defaultValue="member">
			{["admin", "member", "viewer"].map((role) => (
				<div className="flex items-center gap-2" key={role}>
					<RadioGroupItem id={`role-${role}`} value={role} />
					<Label htmlFor={`role-${role}`}>{role}</Label>
				</div>
			))}
		</RadioGroup>
	),
};
