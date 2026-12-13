import type { RowData, SortingState, ColumnDef as TanStackColumnDef } from "@tanstack/react-table";
import {
	columnFilteringFeature,
	columnVisibilityFeature,
	createFilteredRowModel,
	createPaginatedRowModel,
	createSortedRowModel,
	filterFns,
	flexRender,
	globalFilteringFeature,
	rowPaginationFeature,
	rowSortingFeature,
	sortFns,
	tableFeatures,
	useTable,
} from "@tanstack/react-table";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useCallback } from "react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
import { useTableState } from "./use-table-state";

/** The features every `DataTable` is built with. Kept outside the component so its reference is stable. */
export const features = tableFeatures({
	columnFilteringFeature,
	columnVisibilityFeature,
	filteredRowModel: createFilteredRowModel(),
	filterFns,
	globalFilteringFeature,
	paginatedRowModel: createPaginatedRowModel(),
	rowPaginationFeature,
	rowSortingFeature,
	sortedRowModel: createSortedRowModel(),
	sortFns,
});

/** A column of a `DataTable` row type `T`, with the table's feature set filled in. */
export type ColumnDef<T extends RowData, V = unknown> = TanStackColumnDef<typeof features, T, V>;

export type DataTableFilter = { label: string; placeholder?: string };

export type DataTablePagination = {
	labels: { next: string; page: (page: number, pages: number, total: number) => string; previous: string };
	pageSize: number;
};

/** Server mode: the parent owns sorting and paging and passes one page of `data`; the table never sorts or slices it. */
export type DataTableManual = {
	onPageChange: (pageIndex: number) => void;
	onSortingChange: (sorting: SortingState) => void;
	pageIndex: number;
	sorting: SortingState;
	/** Rows on the server across all pages. */
	total: number;
};

export type DataTableProps<T extends RowData> = {
	// biome-ignore lint/suspicious/noExplicitAny: a column list mixes accessor types, as in TanStack's own examples
	columns: ColumnDef<T, any>[];
	data: T[];
	/** Shown instead of the rows when there are none. */
	emptyState?: ReactNode;
	/** Adds a text box that filters rows on any cell (client mode only). */
	filter?: DataTableFilter;
	getRowId?: (row: T, index: number) => string;
	manual?: DataTableManual;
	pagination?: DataTablePagination;
};

const SortIcon = ({ direction }: { direction: false | "asc" | "desc" }) => {
	if (direction === "asc") {
		return <ArrowUpIcon className="size-3.5" />;
	}
	return direction === "desc" ? <ArrowDownIcon className="size-3.5" /> : null;
};

/**
 * A table with sorting, an optional filter box and optional paging, on TanStack Table. Give it all the rows and it works
 * in the browser (client mode); give it `manual` and one page of rows and it reports sorting and paging instead.
 * Columns opt out of sorting with `enableSorting: false`.
 */
export const DataTable = <T extends RowData>({
	columns,
	data,
	emptyState,
	filter,
	getRowId,
	manual,
	pagination,
}: DataTableProps<T>) => {
	const pageSize = pagination?.pageSize ?? Number.MAX_SAFE_INTEGER;
	const { currentPage, globalFilter, onFilterChange, onPaginationChange, onSortingChange, sorting } = useTableState({
		manual,
		pageSize,
	});
	const handleFilter = useCallback(
		(event: React.ChangeEvent<HTMLInputElement>) => onFilterChange(event.target.value),
		[onFilterChange]
	);

	const table = useTable({
		columns,
		data,
		enableSortingRemoval: false,
		features,
		getRowId,
		manualFiltering: Boolean(manual),
		manualPagination: Boolean(manual),
		manualSorting: Boolean(manual),
		onGlobalFilterChange: onFilterChange,
		onPaginationChange,
		onSortingChange,
		rowCount: manual?.total,
		sortDescFirst: false,
		state: { globalFilter, pagination: { pageIndex: currentPage, pageSize }, sorting },
	});

	const { rows } = table.getRowModel();
	const { rows: filteredRows } = table.getFilteredRowModel();
	const total = manual ? manual.total : filteredRows.length;
	const pages = Math.max(1, Math.ceil(total / pageSize));
	const handlePrevious = useCallback(() => table.previousPage(), [table]);
	const handleNext = useCallback(() => table.nextPage(), [table]);

	return (
		<div className="flex flex-col gap-3">
			{filter && !manual ? (
				<Input
					aria-label={filter.label}
					className="max-w-xs"
					onChange={handleFilter}
					placeholder={filter.placeholder ?? filter.label}
					value={globalFilter}
				/>
			) : null}
			<Table>
				<TableHeader>
					{table.getHeaderGroups().map((group) => (
						<TableRow key={group.id}>
							{group.headers.map((header) => {
								const sortable = header.column.getCanSort();
								const direction = header.column.getIsSorted();
								let ariaSort: "ascending" | "descending" | "none" | undefined;
								if (sortable) {
									ariaSort = "none";
									if (direction) {
										ariaSort = direction === "asc" ? "ascending" : "descending";
									}
								}
								const content = header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext());

								return (
									<TableHead aria-sort={ariaSort} key={header.id}>
										{sortable ? (
											<button
												className="inline-flex items-center gap-1 font-medium"
												onClick={header.column.getToggleSortingHandler()}
												type="button"
											>
												{content}
												<SortIcon direction={direction} />
											</button>
										) : (
											content
										)}
									</TableHead>
								);
							})}
						</TableRow>
					))}
				</TableHeader>
				<TableBody>
					{rows.map((row) => (
						<TableRow key={row.id}>
							{row.getVisibleCells().map((cell) => (
								<TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
							))}
						</TableRow>
					))}
				</TableBody>
			</Table>
			{rows.length === 0 ? emptyState : null}
			{pagination ? (
				<div className="flex items-center justify-between">
					<span className="text-muted-foreground text-sm">{pagination.labels.page(currentPage + 1, pages, total)}</span>
					<div className="flex gap-2">
						<Button disabled={currentPage === 0} onClick={handlePrevious} size="sm" type="button" variant="outline">
							{pagination.labels.previous}
						</Button>
						<Button disabled={currentPage >= pages - 1} onClick={handleNext} size="sm" type="button" variant="outline">
							{pagination.labels.next}
						</Button>
					</div>
				</div>
			) : null}
		</div>
	);
};
