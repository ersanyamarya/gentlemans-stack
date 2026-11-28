import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "./sheet";

const meta = { component: Sheet, title: "Overlays/Sheet" } satisfies Meta<typeof Sheet>;

export default meta;

export const Default: StoryObj<typeof meta> = {
	render: () => (
		<Sheet>
			<SheetTrigger asChild>
				<Button variant="outline">Open sheet</Button>
			</SheetTrigger>
			<SheetContent>
				<SheetHeader>
					<SheetTitle>Filters</SheetTitle>
					<SheetDescription>Narrow the list.</SheetDescription>
				</SheetHeader>
			</SheetContent>
		</Sheet>
	),
};
