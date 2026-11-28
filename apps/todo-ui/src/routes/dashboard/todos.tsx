import { createFileRoute } from "@tanstack/react-router";
import { ListTodo } from "lucide-react";
import { TodoList } from "../../features/todos/todo-list";
import { m } from "../../paraglide/messages.js";

const TodosPage = () => (
	<>
		<div className="flex flex-col gap-1">
			<p className="font-medium text-muted-foreground text-sm uppercase tracking-widest">{m.todo_eyebrow()}</p>
			<h1 className="text-balance font-bold text-4xl tracking-tight">{m.todo_title()}</h1>
			<p className="max-w-xl text-pretty text-muted-foreground">{m.todo_intro()}</p>
		</div>
		<TodoList />
	</>
);

// A new dashboard page is one route file like this one: `staticData.nav` puts it in the sidebar.
export const Route = createFileRoute("/dashboard/todos")({
	component: TodosPage,
	staticData: { nav: { icon: ListTodo, label: () => m.nav_todos(), order: 10 } },
});
