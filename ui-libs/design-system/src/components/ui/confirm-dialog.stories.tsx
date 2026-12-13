import type { Meta, StoryObj } from "@storybook/react-vite";
import { useCallback, useState } from "react";
import { Button } from "./button";
import type { ConfirmDialogProps } from "./confirm-dialog";
import { ConfirmDialog } from "./confirm-dialog";

const wait = () => new Promise((resolve) => setTimeout(resolve, 800));

const Demo = ({ typeToConfirm }: { typeToConfirm?: ConfirmDialogProps["typeToConfirm"] }) => {
	const [open, setOpen] = useState(false);
	const handleOpen = useCallback(() => setOpen(true), []);
	const handleConfirm = useCallback(async () => {
		await wait();
		setOpen(false);
	}, []);

	return (
		<>
			<Button onClick={handleOpen} variant="destructive">
				Delete workspace
			</Button>
			<ConfirmDialog
				cancelLabel="Cancel"
				confirmLabel="Delete"
				description="All todos in it are deleted. This cannot be undone."
				onConfirm={handleConfirm}
				onOpenChange={setOpen}
				open={open}
				title="Delete Acme?"
				typeToConfirm={typeToConfirm}
			/>
		</>
	);
};

const meta = { component: Demo, parameters: { layout: "centered" }, title: "Overlays/ConfirmDialog" } satisfies Meta<typeof Demo>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const TypeToConfirm: Story = { args: { typeToConfirm: { label: "Type Acme to confirm", value: "Acme" } } };
