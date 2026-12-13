import { Badge, EmptyState, Input, SelectField } from "@gentlemans-stack/design-system";
import type { ColumnDef, SortingState } from "@gentlemans-stack/design-system/data-table";
import { DataTable } from "@gentlemans-stack/design-system/data-table";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { useDebouncedValue } from "../../lib/use-debounced-value";
import { m } from "../../paraglide/messages.js";
import { getLocale } from "../../paraglide/runtime.js";
import type { AdminUser } from "./admin-user";
import { CreateUserDialog } from "./create-user-dialog";
import { USERS_KEY } from "./use-admin-action";
import { UserActionsMenu } from "./user-actions-menu";

const PAGE_SIZE = 10;

type SortField = "createdAt" | "email" | "name";
type User = AdminUser & { createdAt: Date | string };
type Filter = "admin" | "all" | "banned" | "user";

const filterOptions = () => [
	{ label: m.admin_users_filter_all(), value: "all" },
	{ label: m.admin_users_filter_admin(), value: "admin" },
	{ label: m.admin_users_filter_user(), value: "user" },
	{ label: m.admin_users_filter_banned(), value: "banned" },
];

// Better Auth takes one filter per query, so role and banned share a single select.
const filterQuery = (filter: Filter) => {
	if (filter === "all") {
		return {};
	}
	if (filter === "banned") {
		return { filterField: "banned", filterValue: true };
	}
	return { filterField: "role", filterValue: filter };
};

const paginationLabels = () => ({
	next: m.admin_users_next(),
	page: (page: number, pages: number, total: number) => m.admin_users_page({ page, pages, total }),
	previous: m.admin_users_previous(),
});

const SORTABLE: readonly string[] = ["createdAt", "email", "name"];

const columns: ColumnDef<User>[] = [
	{ accessorKey: "name", header: () => m.admin_users_name() },
	{ accessorKey: "email", header: () => m.admin_users_email() },
	{
		cell: ({ row }) => (
			<Badge variant={row.original.role === "admin" ? "default" : "secondary"}>{row.original.role ?? "user"}</Badge>
		),
		enableSorting: false,
		header: () => m.admin_users_role(),
		id: "role",
	},
	{
		cell: ({ row }) => (row.original.banned ? <Badge variant="destructive">{m.admin_users_banned()}</Badge> : null),
		enableSorting: false,
		header: () => m.admin_users_status(),
		id: "status",
	},
	{
		accessorKey: "createdAt",
		cell: ({ row }) => new Date(row.original.createdAt).toLocaleDateString(getLocale()),
		header: () => m.admin_users_created(),
	},
	{ cell: ({ row }) => <UserActionsMenu user={row.original} />, enableSorting: false, header: () => null, id: "actions" },
];

const userId = (user: User) => user.id;

export const UsersTable = () => {
	const [search, setSearch] = useState("");
	const [filter, setFilter] = useState<Filter>("all");
	const [sorting, setSorting] = useState<SortingState>([{ desc: true, id: "createdAt" }]);
	const [page, setPage] = useState(0);
	const searchValue = useDebouncedValue(search.trim(), 250);

	const [sort] = sorting;
	const sortBy = (SORTABLE.includes(sort?.id ?? "") ? sort?.id : "createdAt") as SortField;
	const query = {
		...filterQuery(filter),
		limit: PAGE_SIZE,
		offset: page * PAGE_SIZE,
		sortBy,
		sortDirection: sort?.desc ? ("desc" as const) : ("asc" as const),
		...(searchValue ? { searchField: "email" as const, searchOperator: "contains" as const, searchValue } : {}),
	};
	const users = useQuery({
		placeholderData: keepPreviousData,
		queryFn: () => unwrap(authClient.admin.listUsers({ query })),
		queryKey: [...USERS_KEY, query],
	});

	const handleSearch = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
		setSearch(event.target.value);
		setPage(0);
	}, []);
	const handleFilter = useCallback((value: string) => {
		setFilter(value as Filter);
		setPage(0);
	}, []);
	const handleSorting = useCallback((next: SortingState) => {
		setSorting(next);
		setPage(0);
	}, []);

	const total = users.data?.total ?? 0;
	const pagination = { labels: paginationLabels(), pageSize: PAGE_SIZE };
	const manual = { onPageChange: setPage, onSortingChange: handleSorting, pageIndex: page, sorting, total };

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center gap-2">
				<Input
					aria-label={m.admin_users_search()}
					className="max-w-xs"
					onChange={handleSearch}
					placeholder={m.admin_users_search()}
					value={search}
				/>
				<div className="w-44">
					<SelectField hideLabel label={m.admin_users_filter()} onChange={handleFilter} options={filterOptions()} value={filter} />
				</div>
				<div className="ml-auto">
					<CreateUserDialog />
				</div>
			</div>
			{users.isPending ? <p className="text-muted-foreground">{m.admin_users_loading()}</p> : null}
			{users.isError ? <p className="text-destructive">{m.admin_users_error()}</p> : null}
			{users.data ? (
				<DataTable
					columns={columns}
					data={users.data.users}
					emptyState={<EmptyState title={m.admin_users_empty()} />}
					getRowId={userId}
					manual={manual}
					pagination={pagination}
				/>
			) : null}
		</div>
	);
};
