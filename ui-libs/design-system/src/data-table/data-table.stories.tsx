import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { EmptyState } from "../components/ui/empty-state";
import type { ColumnDef, SortingState } from "./index";
import { DataTable } from "./index";

type Person = { email: string; name: string; role: string };

const people: Person[] = Array.from({ length: 23 }, (_, index) => ({
	email: `person${index + 1}@example.com`,
	name: `Person ${String(index + 1).padStart(2, "0")}`,
	role: index % 4 === 0 ? "admin" : "member",
}));

const columns: ColumnDef<Person>[] = [
	{ accessorKey: "name", header: "Name" },
	{ accessorKey: "email", header: "Email" },
	{ accessorKey: "role", header: "Role" },
];

const pagination = {
	labels: {
		next: "Next",
		page: (page: number, pages: number, total: number) => `Page ${page} of ${pages} · ${total} people`,
		previous: "Previous",
	},
	pageSize: 5,
};

const meta = { component: DataTable, parameters: { layout: "padded" }, title: "Display/DataTable" } satisfies Meta<
	typeof DataTable
>;
export default meta;

type Story = StoryObj;

/** All rows in the browser: sort a header, type in the filter, page through. */
export const Client: Story = {
	render: () => <DataTable columns={columns} data={people} filter={{ label: "Filter people" }} pagination={pagination} />,
};

const ManualDemo = () => {
	const [pageIndex, setPageIndex] = useState(0);
	const [sorting, setSorting] = useState<SortingState>([{ desc: false, id: "name" }]);
	const page = useMemo(() => {
		const [sort] = sorting;
		const sorted = [...people].sort((a, b) => {
			const key = (sort?.id ?? "name") as keyof Person;
			return sort?.desc ? b[key].localeCompare(a[key]) : a[key].localeCompare(b[key]);
		});
		return sorted.slice(pageIndex * 5, pageIndex * 5 + 5);
	}, [pageIndex, sorting]);

	return (
		<DataTable
			columns={columns}
			data={page}
			manual={{ onPageChange: setPageIndex, onSortingChange: setSorting, pageIndex, sorting, total: people.length }}
			pagination={pagination}
		/>
	);
};

/** The parent owns sorting and paging (like a server query); the table only reports the clicks. */
export const Manual: Story = { render: () => <ManualDemo /> };

export const Empty: Story = {
	render: () => <DataTable columns={columns} data={[]} emptyState={<EmptyState title="No people yet" />} />,
};
