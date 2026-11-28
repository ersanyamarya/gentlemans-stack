import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip";

const meta = { component: Tooltip, title: "Overlays/Tooltip" } satisfies Meta<typeof Tooltip>;

export default meta;

export const Default: StoryObj<typeof meta> = {
	render: () => (
		<TooltipProvider>
			<Tooltip>
				<TooltipTrigger asChild>
					<Button variant="outline">Hover me</Button>
				</TooltipTrigger>
				<TooltipContent>Copies the invite link</TooltipContent>
			</Tooltip>
		</TooltipProvider>
	),
};
