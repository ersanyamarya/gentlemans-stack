import type { Meta, StoryObj } from "@storybook/react-vite";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

const meta = { component: Tabs, title: "Display/Tabs" } satisfies Meta<typeof Tabs>;

export default meta;

export const Default: StoryObj<typeof meta> = {
	render: (args) => (
		<Tabs defaultValue="general" {...args}>
			<TabsList>
				<TabsTrigger value="general">General</TabsTrigger>
				<TabsTrigger value="members">Members</TabsTrigger>
			</TabsList>
			<TabsContent value="general">General settings.</TabsContent>
			<TabsContent value="members">Member list.</TabsContent>
		</Tabs>
	),
};
