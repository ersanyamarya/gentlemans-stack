import type { Meta, StoryObj } from "@storybook/react-vite";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "./table";

const meta = { component: Table, title: "Display/Table" } satisfies Meta<typeof Table>;

export default meta;

export const Default: StoryObj<typeof meta> = {
	render: (args) => (
		<Table {...args}>
			<TableCaption>Members of the workspace</TableCaption>
			<TableHeader>
				<TableRow>
					<TableHead>Name</TableHead>
					<TableHead>Role</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				<TableRow>
					<TableCell>Sanyam Arya</TableCell>
					<TableCell>Owner</TableCell>
				</TableRow>
				<TableRow>
					<TableCell>Jonas Meyer</TableCell>
					<TableCell>Admin</TableCell>
				</TableRow>
			</TableBody>
		</Table>
	),
};
