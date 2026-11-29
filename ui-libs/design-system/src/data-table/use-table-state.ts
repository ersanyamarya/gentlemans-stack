import type { SortingState, Updater } from "@tanstack/react-table";
import { useCallback, useState } from "react";
import type { DataTableManual } from "./data-table";

type Paging = { pageIndex: number; pageSize: number };

/**
 * Where a `DataTable`'s sorting, filter text and page live: in the table (client mode) or in the parent (`manual`).
 * Sorting or filtering in client mode returns to the first page.
 */
export const useTableState = ({ manual, pageSize }: { manual?: DataTableManual; pageSize: number }) => {
	const [sorting, setSorting] = useState<SortingState>([]);
	const [globalFilter, setGlobalFilter] = useState("");
	const [pageIndex, setPageIndex] = useState(0);

	const currentSorting = manual ? manual.sorting : sorting;
	const currentPage = manual ? manual.pageIndex : pageIndex;

	const onSortingChange = useCallback(
		(updater: Updater<SortingState>) => {
			const next = typeof updater === "function" ? updater(currentSorting) : updater;
			if (manual) {
				manual.onSortingChange(next);
			} else {
				setSorting(next);
				setPageIndex(0);
			}
		},
		[currentSorting, manual]
	);
	const onPaginationChange = useCallback(
		(updater: Updater<Paging>) => {
			const next = typeof updater === "function" ? updater({ pageIndex: currentPage, pageSize }) : updater;
			if (manual) {
				manual.onPageChange(next.pageIndex);
			} else {
				setPageIndex(next.pageIndex);
			}
		},
		[currentPage, manual, pageSize]
	);
	const onFilterChange = useCallback((text: string) => {
		setGlobalFilter(text);
		setPageIndex(0);
	}, []);

	return {
		currentPage,
		globalFilter,
		onFilterChange,
		onPaginationChange,
		onSortingChange,
		sorting: currentSorting,
	};
};
