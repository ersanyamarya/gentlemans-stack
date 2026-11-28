import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "./card";

const meta = { component: Card, title: "Display/Card" } satisfies Meta<typeof Card>;

export default meta;

export const Default: StoryObj<typeof meta> = {
	render: (args) => (
		<Card className="w-80" {...args}>
			<CardHeader>
				<CardTitle>Workspace</CardTitle>
				<CardDescription>Three members, one pending invite.</CardDescription>
				<CardAction>
					<Button size="sm" variant="outline">
						Manage
					</Button>
				</CardAction>
			</CardHeader>
			<CardContent>Card content goes here.</CardContent>
			<CardFooter>Updated today</CardFooter>
		</Card>
	),
};
