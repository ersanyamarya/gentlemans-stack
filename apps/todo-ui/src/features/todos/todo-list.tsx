import { ActionButton, Badge, Button, EmptyState } from "@gentlemans-stack/design-system";
import { TODO_TITLE_MAX_LENGTH } from "@gentlemans-stack/todo-model";
import { skipToken, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";
import { authClient } from "../../lib/auth-client";
import { iamOrpc } from "../../lib/iam-orpc";
import { orpc, todoClient } from "../../lib/orpc";
import { m } from "../../paraglide/messages.js";
import { useActiveWorkspace } from "../workspaces/active-workspace";

export const TodoList = () => {
	const queryClient = useQueryClient();
	const [title, setTitle] = useState("");

	const { active, isLoading: workspaceLoading } = useActiveWorkspace();
	const workspaceId = active?.id;

	const todosQuery = useInfiniteQuery(
		orpc.list.infiniteOptions({
			getNextPageParam: (page) => page.nextCursor,
			initialPageParam: undefined as string | undefined,
			input: workspaceId ? (cursor: string | undefined) => ({ cursor, workspaceId }) : skipToken,
		})
	);
	// biome-ignore lint/suspicious/noUnnecessaryConditions: Biome cannot resolve this TanStack Query result type; tsc types `data` as possibly undefined, which it is until the first page loads
	const todos = useMemo(() => todosQuery.data?.pages.flatMap((page) => page.items) ?? [], [todosQuery.data]);
	const handleMore = useCallback(() => todosQuery.fetchNextPage(), [todosQuery]);
	const membersQuery = useQuery(iamOrpc.members.list.queryOptions({ input: workspaceId ? { workspaceId } : skipToken }));
	const { data: session } = authClient.useSession();
	// A todo keeps its owner's id; the name comes from the workspace members, and a removed member has none.
	const ownerName = (ownerId: string) => {
		if (ownerId === session?.user.id) {
			return m.todo_owner_you();
		}
		return membersQuery.data?.find((member) => member.userId === ownerId)?.name || m.todo_owner_former();
	};
	const invalidateTodos = () => queryClient.invalidateQueries({ queryKey: orpc.list.key() });

	// The last unconfirmed create. Submitting the same todo again reuses its key, so a lost response cannot create it twice.
	const attempt = useRef<{ fingerprint: string; key: string }>(undefined);
	const createTodo = useMutation({
		mutationFn: (input: { title: string; workspaceId: string }) => {
			const fingerprint = JSON.stringify([input.workspaceId, input.title]);
			if (attempt.current?.fingerprint !== fingerprint) {
				attempt.current = { fingerprint, key: crypto.randomUUID() };
			}
			return todoClient.create(input, { context: { idempotencyKey: attempt.current.key } });
		},
		onSuccess: () => {
			attempt.current = undefined;
			return invalidateTodos();
		},
	});
	const completeTodo = useMutation(orpc.complete.mutationOptions({ onSuccess: invalidateTodos }));
	const deleteTodo = useMutation(orpc.delete.mutationOptions({ onSuccess: invalidateTodos }));

	const handleTitleChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => setTitle(event.target.value), []);

	const handleSubmit = useCallback(
		(event: React.FormEvent<HTMLFormElement>) => {
			event.preventDefault();
			if (!(workspaceId && title.trim())) {
				return;
			}
			createTodo.mutate({ title: title.trim(), workspaceId });
			setTitle("");
		},
		[createTodo, title, workspaceId]
	);

	const handleCompleteClick = useCallback(
		(event: React.MouseEvent<HTMLButtonElement>) => {
			const { id } = event.currentTarget.dataset;
			if (id && workspaceId) {
				completeTodo.mutate({ id, workspaceId });
			}
		},
		[completeTodo, workspaceId]
	);
	const handleDeleteClick = useCallback(
		(event: React.MouseEvent<HTMLButtonElement>) => {
			const { id } = event.currentTarget.dataset;
			if (id && workspaceId) {
				deleteTodo.mutate({ id, workspaceId });
			}
		},
		[deleteTodo, workspaceId]
	);

	if (!active) {
		return <p className="text-muted-foreground text-sm">{workspaceLoading ? m.todo_loading() : m.todo_no_workspace()}</p>;
	}

	return (
		<div className="flex flex-col gap-4">
			<form className="flex gap-2" onSubmit={handleSubmit}>
				<input
					aria-label={m.todo_placeholder()}
					className="min-w-0 flex-1 rounded-lg border px-4 py-2 text-sm"
					maxLength={TODO_TITLE_MAX_LENGTH}
					onChange={handleTitleChange}
					placeholder={m.todo_placeholder()}
					value={title}
				/>
				<ActionButton pending={createTodo.isPending} type="submit">
					{m.todo_add()}
				</ActionButton>
			</form>

			{/* biome-ignore lint/suspicious/noUnnecessaryConditions: Biome cannot resolve this TanStack Query result type; tsc types `isLoading` as boolean */}
			{todosQuery.isLoading ? <p className="text-muted-foreground text-sm">{m.todo_loading()}</p> : null}
			{todosQuery.isError ? <p className="text-destructive text-sm">{m.todo_service_error()}</p> : null}
			{todosQuery.isSuccess && todos.length === 0 ? <EmptyState title={m.todo_empty()} /> : null}

			{todos.length > 0 ? (
				<ul className="flex flex-col divide-y rounded-lg border">
					{todos.map((todo) => {
						const id = todo.id.toString();
						return (
							<li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3" key={id}>
								<div className="flex min-w-0 grow basis-48 items-center gap-3">
									<Badge variant={todo.done ? "secondary" : "default"}>{todo.done ? m.todo_done() : m.todo_open()}</Badge>
									<div className="flex min-w-0 flex-col">
										<span className={todo.done ? "text-muted-foreground wrap-anywhere line-through" : "wrap-anywhere"}>
											{todo.title}
										</span>
										<span className="text-muted-foreground text-xs wrap-anywhere">
											{m.todo_owner({ name: ownerName(todo.ownerId) })}
										</span>
									</div>
								</div>
								<div className="flex gap-2">
									{todo.done ? null : (
										<Button
											data-id={id}
											disabled={completeTodo.isPending}
											onClick={handleCompleteClick}
											size="sm"
											variant="outline"
										>
											{m.todo_complete()}
										</Button>
									)}
									<Button data-id={id} disabled={deleteTodo.isPending} onClick={handleDeleteClick} size="sm" variant="ghost">
										{m.todo_delete()}
									</Button>
								</div>
							</li>
						);
					})}
				</ul>
			) : null}
			{todosQuery.hasNextPage ? (
				<div className="flex justify-center">
					<Button disabled={todosQuery.isFetchingNextPage} onClick={handleMore} variant="outline">
						{m.todo_more()}
					</Button>
				</div>
			) : null}
		</div>
	);
};
