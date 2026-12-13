import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ColumnDef } from "./index";
import { DataTable } from "./index";

afterEach(cleanup);

const NAME_RE = /Name/u;
const ACTIONS_RE = /Actions/u;
const AGE_RE = /Age/u;
const rowId = (row: { id: string }) => row.id;

type Person = { age: number; id: string; name: string };

const people: Person[] = [
	{ age: 30, id: "1", name: "Charlie" },
	{ age: 20, id: "2", name: "Alice" },
	{ age: 25, id: "3", name: "Bob" },
	{ age: 40, id: "4", name: "Dana" },
];

const columns: ColumnDef<Person>[] = [
	{ accessorKey: "name", header: "Name" },
	{ accessorKey: "age", header: "Age" },
	{ cell: () => "…", enableSorting: false, header: "Actions", id: "actions" },
];

const pagination = {
	labels: {
		next: "Next",
		page: (page: number, pages: number, total: number) => `Page ${page} of ${pages} (${total})`,
		previous: "Previous",
	},
	pageSize: 2,
};

const names = () =>
	screen
		.getAllByRole("row")
		.slice(1)
		.map((row) => row.querySelector("td")?.textContent);

describe("DataTable (client mode)", () => {
	it("sorts a column ascending, then descending, and marks it for assistive tech", () => {
		render(<DataTable columns={columns} data={people} getRowId={rowId} />);
		fireEvent.click(screen.getByRole("button", { name: NAME_RE }));
		expect(names()).toEqual(["Alice", "Bob", "Charlie", "Dana"]);
		expect(screen.getByRole("columnheader", { name: NAME_RE }).getAttribute("aria-sort")).toBe("ascending");
		fireEvent.click(screen.getByRole("button", { name: NAME_RE }));
		expect(names()).toEqual(["Dana", "Charlie", "Bob", "Alice"]);
	});

	it("gives a column with enableSorting: false no sort button", () => {
		render(<DataTable columns={columns} data={people} />);
		expect(screen.queryByRole("button", { name: ACTIONS_RE })).toBeNull();
	});

	it("narrows the rows with the filter box", () => {
		render(<DataTable columns={columns} data={people} filter={{ label: "Filter people" }} />);
		fireEvent.change(screen.getByLabelText("Filter people"), { target: { value: "bo" } });
		expect(names()).toEqual(["Bob"]);
	});

	it("pages the rows and disables the ends", () => {
		render(<DataTable columns={columns} data={people} pagination={pagination} />);
		expect(names()).toEqual(["Charlie", "Alice"]);
		expect(screen.getByText("Page 1 of 2 (4)")).toBeTruthy();
		expect((screen.getByRole("button", { name: "Previous" }) as HTMLButtonElement).disabled).toBe(true);
		fireEvent.click(screen.getByRole("button", { name: "Next" }));
		expect(names()).toEqual(["Bob", "Dana"]);
		expect((screen.getByRole("button", { name: "Next" }) as HTMLButtonElement).disabled).toBe(true);
	});

	it("shows the empty state when no row matches", () => {
		render(<DataTable columns={columns} data={people} emptyState={<p>Nobody</p>} filter={{ label: "Filter people" }} />);
		fireEvent.change(screen.getByLabelText("Filter people"), { target: { value: "zzz" } });
		expect(screen.getByText("Nobody")).toBeTruthy();
	});
});

describe("DataTable (manual mode)", () => {
	const setup = (overrides = {}) => {
		const manual = { onPageChange: vi.fn(), onSortingChange: vi.fn(), pageIndex: 0, sorting: [], total: 9, ...overrides };
		render(<DataTable columns={columns} data={people} manual={manual} pagination={pagination} />);
		return manual;
	};

	it("reports the sort and leaves the rows as given", () => {
		const manual = setup();
		fireEvent.click(screen.getByRole("button", { name: NAME_RE }));
		expect(manual.onSortingChange).toHaveBeenCalledWith([{ desc: false, id: "name" }]);
		expect(names()).toEqual(["Charlie", "Alice", "Bob", "Dana"]);
	});

	it("reports the page, and shows the server total", () => {
		const manual = setup({ pageIndex: 1 });
		expect(screen.getByText("Page 2 of 5 (9)")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Next" }));
		expect(manual.onPageChange).toHaveBeenCalledWith(2);
		fireEvent.click(screen.getByRole("button", { name: "Previous" }));
		expect(manual.onPageChange).toHaveBeenCalledWith(0);
	});

	it("shows the direction it is told to", () => {
		setup({ sorting: [{ desc: true, id: "age" }] });
		expect(screen.getByRole("columnheader", { name: AGE_RE }).getAttribute("aria-sort")).toBe("descending");
	});
});
