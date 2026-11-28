import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "./dialog";

const meta = { component: Dialog, title: "Overlays/Dialog" } satisfies Meta<typeof Dialog>;

export default meta;

type Story = StoryObj<typeof meta>;

const Body = () => (
	<DialogContent>
		<DialogHeader>
			<DialogTitle>Invite a member</DialogTitle>
			<DialogDescription>They join after signing in with the invited address.</DialogDescription>
		</DialogHeader>
		<DialogFooter>
			<Button>Send invite</Button>
		</DialogFooter>
	</DialogContent>
);

export const Closed: Story = {
	render: () => (
		<Dialog>
			<DialogTrigger asChild>
				<Button variant="outline">Open dialog</Button>
			</DialogTrigger>
			<Body />
		</Dialog>
	),
};
export const Open: Story = {
	render: () => (
		<Dialog defaultOpen>
			<Body />
		</Dialog>
	),
};
