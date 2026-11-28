import {
	Badge,
	Button,
	Input,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@gentlemans-stack/design-system";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { NativeSelect } from "../../components/native-select";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { useDebouncedValue } from "../../lib/use-debounced-value";
import { m } from "../../paraglide/messages.js";
import { getLocale } from "../../paraglide/runtime.js";
import { CreateUserDialog } from "./create-user-dialog";
import { USERS_KEY } from "./use-admin-action";
import { UserActionsMenu } from "./user-actions-menu";

export const PAGE_SIZE = 10;

type SortField = "createdAt" | "email" | "name";
type Filter = "admin" | "all" | "banned" | "user";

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

export const UsersTable = () => {
	const [search, setSearch] = useState("");
	const [filter, setFilter] = useState<Filter>("all");
	const [sortBy, setSortBy] = useState<SortField>("createdAt");
	const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
	const [page, setPage] = useState(0);
	const searchValue = useDebouncedValue(search.trim(), 250);

	const query = {
		...filterQuery(filter),
		limit: PAGE_SIZE,
		offset: page * PAGE_SIZE,
		sortBy,
		sortDirection,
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
	const handleFilter = useCallback((event: React.ChangeEvent<HTMLSelectElement>) => {
		setFilter(event.target.value as Filter);
		setPage(0);
	}, []);
	const handleSort = useCallback(
		(field: SortField) => {
			setPage(0);
			if (field === sortBy) {
				setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
				return;
			}
			setSortBy(field);
			setSortDirection("asc");
		},
		[sortBy]
	);
	const handlePrevious = useCallback(() => setPage((current) => Math.max(0, current - 1)), []);
	const handleNext = useCallback(() => setPage((current) => current + 1), []);

	const total = users.data?.total ?? 0;
	const lastPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);
	const directionArrow = sortDirection === "asc" ? " ↑" : " ↓";
	const arrow = (field: SortField) => (field === sortBy ? directionArrow : "");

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
				<NativeSelect aria-label={m.admin_users_filter()} onChange={handleFilter} value={filter}>
					<option value="all">{m.admin_users_filter_all()}</option>
					<option value="admin">{m.admin_users_filter_admin()}</option>
					<option value="user">{m.admin_users_filter_user()}</option>
					<option value="banned">{m.admin_users_filter_banned()}</option>
				</NativeSelect>
				<div className="ml-auto">
					<CreateUserDialog />
				</div>
			</div>
			{users.isPending ? <p className="text-muted-foreground">{m.admin_users_loading()}</p> : null}
			{users.isError ? <p className="text-destructive">{m.admin_users_error()}</p> : null}
			{users.data ? (
				<>
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>
									<SortButton field="name" label={`${m.admin_users_name()}${arrow("name")}`} onSort={handleSort} />
								</TableHead>
								<TableHead>
									<SortButton field="email" label={`${m.admin_users_email()}${arrow("email")}`} onSort={handleSort} />
								</TableHead>
								<TableHead>{m.admin_users_role()}</TableHead>
								<TableHead>{m.admin_users_status()}</TableHead>
								<TableHead>
									<SortButton field="createdAt" label={`${m.admin_users_created()}${arrow("createdAt")}`} onSort={handleSort} />
								</TableHead>
								<TableHead />
							</TableRow>
						</TableHeader>
						<TableBody>
							{users.data.users.map((user) => (
								<TableRow key={user.id}>
									<TableCell>{user.name}</TableCell>
									<TableCell>{user.email}</TableCell>
									<TableCell>
										<Badge variant={user.role === "admin" ? "default" : "secondary"}>{user.role ?? "user"}</Badge>
									</TableCell>
									<TableCell>{user.banned ? <Badge variant="destructive">{m.admin_users_banned()}</Badge> : null}</TableCell>
									<TableCell>{new Date(user.createdAt).toLocaleDateString(getLocale())}</TableCell>
									<TableCell>
										<UserActionsMenu user={user} />
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
					{users.data.users.length === 0 ? <p className="text-muted-foreground">{m.admin_users_empty()}</p> : null}
					<div className="flex items-center justify-between">
						<span className="text-muted-foreground text-sm">
							{m.admin_users_page({ page: page + 1, pages: lastPage + 1, total })}
						</span>
						<div className="flex gap-2">
							<Button disabled={page === 0} onClick={handlePrevious} size="sm" variant="outline">
								{m.admin_users_previous()}
							</Button>
							<Button disabled={page >= lastPage} onClick={handleNext} size="sm" variant="outline">
								{m.admin_users_next()}
							</Button>
						</div>
					</div>
				</>
			) : null}
		</div>
	);
};

const SortButton = ({ field, label, onSort }: { field: SortField; label: string; onSort: (field: SortField) => void }) => {
	const handleClick = useCallback(() => onSort(field), [field, onSort]);
	return (
		<button className="font-medium" onClick={handleClick} type="button">
			{label}
		</button>
	);
};
