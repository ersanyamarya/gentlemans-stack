import type { Meta, StoryObj } from "@storybook/react-vite";
import { ActionButton } from "./action-button";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const succeed = async () => {
	await wait(1500);
	return "ok";
};
const fail = async () => {
	await wait(1500);
	throw new Error("nope");
};

const meta = {
	args: { children: "Save", onAction: succeed },
	component: ActionButton,
	title: "Inputs/ActionButton",
} satisfies Meta<typeof ActionButton>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Fails: Story = { args: { children: "Fails after 1.5s", onAction: fail, variant: "outline" } };
export const Pending: Story = { args: { pending: true } };
export const Confirmable: Story = {
	args: {
		children: "Remove user",
		confirm: { cancelLabel: "Cancel", confirmLabel: "Remove", description: "This cannot be undone.", title: "Remove this user?" },
		variant: "destructive",
	},
};
export const SubmitDrivenByForm: Story = { args: { children: "Create", onAction: undefined, pending: true, type: "submit" } };
