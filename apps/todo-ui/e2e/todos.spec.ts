import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { TODO_URL } from "./env";
import { createWorkspace, expect, test } from "./fixtures";

// These specs drive the todo list through todo-ui, todo-service, MongoDB and Redis.
//
// Creating a workspace and creating a todo are each limited to 30 per minute per IP, and the windows live in Mongo, so they
// carry over between runs. The suite therefore uses few workspaces: one test is one flow in `test.step`s over one workspace,
// not one workspace per assertion. Titles carry a random suffix, so a row is found by its own text.

const suffix = () => randomUUID().slice(0, 8);

const todoInput = (page: Page) => page.getByPlaceholder("What needs doing?");
// Rows are the list items of the main area; the sidebar has list items of its own.
const rows = (page: Page) => page.getByRole("main").getByRole("listitem");
const rowOf = ({ page, title }: { page: Page; title: string }) => rows(page).filter({ hasText: title });

/** Creates a workspace (the app makes it the active one) and opens its todo list. Returns the workspace name. */
const openTodos = async ({ page }: { page: Page }) => {
	const name = `E2E todos ${suffix()}`;
	await createWorkspace({ name, page });
	await page.goto("/dashboard/todos");
	await expect(todoInput(page)).toBeVisible();
	return name;
};

const addTodo = async ({ page, title }: { page: Page; title: string }) => {
	await todoInput(page).fill(title);
	await page.getByRole("button", { exact: true, name: "Add" }).click();
	await expect(rowOf({ page, title })).toBeVisible();
};

test("todo-service reports MongoDB and Redis as connected", async ({ request }) => {
	const response = await request.get(`${TODO_URL}/`);

	expect(response.ok()).toBe(true);
	const body = (await response.json()) as { health: Record<string, { connected: boolean }>; status: string };
	expect(body.status).toBe("ok");
	expect(Object.keys(body.health).sort()).toEqual(["todo-service-mongodb", "todo-service-redis"]);
	expect(Object.values(body.health).every((dependency) => dependency.connected)).toBe(true);
});

test("a todo is added, completed and deleted, and each change survives a reload", async ({ page }) => {
	await openTodos({ page });
	const first = `Write the contract ${suffix()}`;
	const second = `Wire the handler ${suffix()}`;

	await test.step("a new workspace starts with an empty list", async () => {
		await expect(page.getByText("No todos yet.")).toBeVisible();
	});

	await test.step("a blank title is ignored", async () => {
		await todoInput(page).fill("   ");
		await page.getByRole("button", { exact: true, name: "Add" }).click();
		await expect(page.getByText("No todos yet.")).toBeVisible();
		await expect(rows(page)).toHaveCount(0);
	});

	await test.step("an added todo is open, and stays after a reload", async () => {
		await addTodo({ page, title: first });
		await addTodo({ page, title: second });
		await expect(rows(page)).toHaveCount(2);
		await page.reload();
		await expect(rowOf({ page, title: first }).getByText("Open")).toBeVisible();
		await expect(rowOf({ page, title: second }).getByText("Open")).toBeVisible();
	});

	await test.step("completing one changes only that one, and stays after a reload", async () => {
		await rowOf({ page, title: first }).getByRole("button", { name: "Complete" }).click();
		await expect(rowOf({ page, title: first }).getByText("Done")).toBeVisible();
		await expect(rowOf({ page, title: first }).getByRole("button", { name: "Complete" })).toBeHidden();
		await expect(rowOf({ page, title: second }).getByText("Open")).toBeVisible();
		await page.reload();
		await expect(rowOf({ page, title: first }).getByText("Done")).toBeVisible();
		await expect(rowOf({ page, title: second }).getByText("Open")).toBeVisible();
	});

	await test.step("deleting one removes only that one, and stays gone after a reload", async () => {
		await rowOf({ page, title: first }).getByRole("button", { name: "Delete" }).click();
		await expect(rowOf({ page, title: first })).toBeHidden();
		await expect(rows(page)).toHaveCount(1);
		await page.reload();
		await expect(rowOf({ page, title: first })).toBeHidden();
		await expect(rowOf({ page, title: second })).toBeVisible();
	});
});

test("a todo stays in its own workspace", async ({ page }) => {
	const firstWorkspace = await openTodos({ page });
	const title = `Only here ${suffix()}`;
	await addTodo({ page, title });

	const secondWorkspace = `E2E other ${suffix()}`;
	await createWorkspace({ name: secondWorkspace, page });
	await page.goto("/dashboard/todos");
	await expect(todoInput(page)).toBeVisible();
	await expect(rowOf({ page, title })).toBeHidden();

	await page.getByRole("button", { name: secondWorkspace }).click();
	await page.getByRole("menuitemradio", { name: firstWorkspace }).click();
	await expect(rowOf({ page, title })).toBeVisible();
});

test("a long title wraps on a phone instead of scrolling the page sideways", async ({ page }) => {
	await openTodos({ page });
	await page.setViewportSize({ height: 740, width: 360 });
	await addTodo({ page, title: "W".repeat(500) });

	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
