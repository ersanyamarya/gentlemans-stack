import type { Meta, StoryObj } from "@storybook/react-vite";
import { useCallback, useState } from "react";
import { Button } from "./button";
import { FormDialog } from "./form-dialog";
import { Input } from "./input";
import { Label } from "./label";

const Demo = ({ pendingMs }: { pendingMs: number }) => {
	const [open, setOpen] = useState(false);
	const [pending, setPending] = useState(false);
	const handleSubmit = useCallback(() => {
		setPending(true);
		setTimeout(() => {
			setPending(false);
			setOpen(false);
		}, pendingMs);
	}, [pendingMs]);

	return (
		<FormDialog
			description="A workspace holds your todos and members."
			onOpenChange={setOpen}
			onSubmit={handleSubmit}
			open={open}
			pending={pending}
			submitLabel="Create"
			title="Create workspace"
			trigger={<Button>Create workspace</Button>}
		>
			<div className="flex flex-col gap-2">
				<Label htmlFor="story-name">Name</Label>
				<Input id="story-name" />
			</div>
		</FormDialog>
	);
};

const meta = {
	args: { pendingMs: 1200 },
	component: Demo,
	parameters: { layout: "centered" },
	title: "Overlays/FormDialog",
} satisfies Meta<typeof Demo>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const SlowSubmit: Story = { args: { pendingMs: 4000 } };
