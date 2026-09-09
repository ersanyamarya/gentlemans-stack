import { Badge, Button, Card, getLocaleLinks, ThemeToggle } from "@gentlemans-stack/design-system";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { orpc } from "../lib/orpc";
import { deLocalizeHref, getLocale, locales, localizeHref } from "../paraglide/runtime.js";

export const TodoList = () => {
	const queryClient = useQueryClient();
	const [title, setTitle] = useState("");

	const todosQuery = useQuery(orpc.list.queryOptions());
	const invalidateTodos = () => queryClient.invalidateQueries({ queryKey: orpc.list.key() });

	const createTodo = useMutation(orpc.create.mutationOptions({ onSuccess: invalidateTodos }));
	const completeTodo = useMutation(orpc.complete.mutationOptions({ onSuccess: invalidateTodos }));
	const deleteTodo = useMutation(orpc.delete.mutationOptions({ onSuccess: invalidateTodos }));

	const handleTitleChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => setTitle(event.target.value), []);

	const handleSubmit = useCallback(
		(event: React.FormEvent<HTMLFormElement>) => {
			event.preventDefault();
			if (!title.trim()) {
				return;
			}
			createTodo.mutate({ title: title.trim() });
			setTitle("");
		},
		[createTodo, title]
	);

	const handleCompleteClick = useCallback(
		(event: React.MouseEvent<HTMLButtonElement>) => {
			const { id } = event.currentTarget.dataset;
			if (id) {
				completeTodo.mutate({ id });
			}
		},
		[completeTodo]
	);
	const handleDeleteClick = useCallback(
		(event: React.MouseEvent<HTMLButtonElement>) => {
			const { id } = event.currentTarget.dataset;
			if (id) {
				deleteTodo.mutate({ id });
			}
		},
		[deleteTodo]
	);

	return (
		<div className="flex flex-col gap-4">
			<form className="flex gap-2" onSubmit={handleSubmit}>
				<input
					className="flex-1 rounded-lg border px-4 py-2 text-sm"
					onChange={handleTitleChange}
					placeholder="What needs doing?"
					value={title}
				/>
				<Button disabled={createTodo.isPending} type="submit">
					Add
				</Button>
			</form>

			{todosQuery.isLoading ? <p className="text-muted-foreground text-sm">Loading todos…</p> : null}
			{todosQuery.isError ? <p className="text-destructive text-sm">Could not reach todo-service.</p> : null}
			{todosQuery.data?.length === 0 ? <p className="text-muted-foreground text-sm">No todos yet.</p> : null}

			<ul className="flex flex-col gap-2">
				{todosQuery.data?.map((todo) => {
					const id = todo.id.toString();
					return (
						<li key={id}>
							<Card className="flex flex-row items-center justify-between gap-4 p-4">
								<div className="flex items-center gap-3">
									<Badge variant={todo.done ? "secondary" : "default"}>{todo.done ? "Done" : "Open"}</Badge>
									<span className={todo.done ? "text-muted-foreground line-through" : undefined}>{todo.title}</span>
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
											Complete
										</Button>
									)}
									<Button data-id={id} disabled={deleteTodo.isPending} onClick={handleDeleteClick} size="sm" variant="ghost">
										Delete
									</Button>
								</div>
							</Card>
						</li>
					);
				})}
			</ul>
		</div>
	);
};

const HomePage = () => {
	const pathname = deLocalizeHref("/");
	const localeLinks = getLocaleLinks({ currentLocale: getLocale(), deLocalizeHref, locales, localizeHref, path: pathname });

	return (
		<main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-8 px-6 py-16">
			<div className="flex items-center justify-between">
				<div className="flex flex-col gap-1">
					<p className="font-medium text-muted-foreground text-sm uppercase tracking-widest">Worked example</p>
					<h1 className="text-balance font-bold text-4xl tracking-tight">Todo</h1>
					<p className="max-w-xl text-pretty text-muted-foreground">
						Contract → domain → service → UI, wired end to end with the generated boilerplate.
					</p>
				</div>
				<ThemeToggle />
			</div>

			<TodoList />

			<nav aria-label="Locale navigation" className="flex flex-wrap items-center gap-3">
				{localeLinks.map((link) => (
					<a
						aria-current={link.active ? "page" : undefined}
						className="rounded-lg border px-4 py-2 font-medium text-sm hover:bg-muted"
						href={link.href}
						key={link.locale}
					>
						{link.locale}
					</a>
				))}
			</nav>
		</main>
	);
};

export const Route = createFileRoute("/")({ component: HomePage });
