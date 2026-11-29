import type { Meta, StoryObj } from "@storybook/react-vite";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "./command";

const meta = { component: Command, title: "Inputs/Command" } satisfies Meta<typeof Command>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	render: () => (
		<Command className="w-72 rounded-lg border">
			<CommandInput placeholder="Search actions" />
			<CommandList>
				<CommandEmpty>No results.</CommandEmpty>
				<CommandGroup heading="Actions">
					<CommandItem>Create workspace</CommandItem>
					<CommandItem>Invite member</CommandItem>
					<CommandItem>Open settings</CommandItem>
				</CommandGroup>
			</CommandList>
		</Command>
	),
};
