import type { Meta, StoryObj } from "@storybook/react-vite";
import { toast } from "sonner";
import { Button } from "./button";
import { Toaster } from "./sonner";

const meta = { component: Toaster, title: "Overlays/Sonner" } satisfies Meta<typeof Toaster>;

export default meta;

const showSuccess = () => toast.success("Saved");
const showError = () => toast.error("Something went wrong");

export const Default: StoryObj<typeof meta> = {
	render: (args) => (
		<>
			<Toaster {...args} />
			<div className="flex gap-2">
				<Button onClick={showSuccess} variant="outline">
					Success
				</Button>
				<Button onClick={showError} variant="outline">
					Error
				</Button>
			</div>
		</>
	),
};
