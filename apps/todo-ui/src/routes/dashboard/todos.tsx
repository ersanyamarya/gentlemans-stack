import { createFileRoute } from "@tanstack/react-router";
import { ListTodo } from "lucide-react";
import { PageHeader } from "../../features/dashboard/page-header";
import { TodoList } from "../../features/todos/todo-list";
import { m } from "../../paraglide/messages.js";

const TodosPage = () => (
	<>
		<PageHeader description={m.todo_intro()} title={m.todo_title()} />
		<TodoList />
	</>
);

// A new dashboard page is one route file like this one: `staticData.nav` puts it in the sidebar.
export const Route = createFileRoute("/dashboard/todos")({
	component: TodosPage,
	staticData: { title: () => m.nav_todos(), nav: { icon: ListTodo, label: () => m.nav_todos(), order: 10 } },
});
