import type { Meta, StoryObj } from "@storybook/react-vite";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "./accordion";

const meta = { args: { collapsible: true, type: "single" }, component: Accordion, title: "Display/Accordion" } satisfies Meta<
	typeof Accordion
>;

export default meta;

export const Default: StoryObj<typeof meta> = {
	render: (args) => (
		<Accordion {...args} className="w-96">
			<AccordionItem value="one">
				<AccordionTrigger>What is a workspace?</AccordionTrigger>
				<AccordionContent>A shared space with its own members and todos.</AccordionContent>
			</AccordionItem>
			<AccordionItem value="two">
				<AccordionTrigger>Who can invite?</AccordionTrigger>
				<AccordionContent>Owners and admins.</AccordionContent>
			</AccordionItem>
		</Accordion>
	),
};
