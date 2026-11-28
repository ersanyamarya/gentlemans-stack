import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { overwriteGetLocale } from "../paraglide/runtime.js";
import { routeTree } from "../routeTree.gen";

vi.mock("../lib/orpc", () => ({
	orpc: {
		complete: { mutationOptions: () => ({}) },
		create: { mutationOptions: () => ({}) },
		delete: { mutationOptions: () => ({}) },
		list: { key: () => ["todo", "list"], queryOptions: () => ({ queryFn: async () => [], queryKey: ["todo", "list"] }) },
	},
}));

// jsdom has no matchMedia; the theme provider and the sidebar's mobile hook both read it.
Object.defineProperty(window, "matchMedia", {
	value: (query: string) => ({
		addEventListener: () => undefined,
		addListener: () => undefined,
		matches: false,
		media: query,
		removeEventListener: () => undefined,
		removeListener: () => undefined,
	}),
});

const renderAt = async (path: string) => {
	const router = createRouter({ history: createMemoryHistory({ initialEntries: [path] }), routeTree });
	render(
		<QueryClientProvider client={new QueryClient()}>
			<RouterProvider router={router} />
		</QueryClientProvider>
	);
	await act(() => router.load());
	return router;
};

afterEach(() => {
	cleanup();
	overwriteGetLocale(() => "en");
});

describe("landing page", () => {
	it("renders in English with sign-in and sign-up calls to action", async () => {
		overwriteGetLocale(() => "en");
		await renderAt("/");

		await waitFor(() => expect(screen.getByRole("link", { name: "Sign in" })).toBeTruthy());
		expect(screen.getByRole("link", { name: "Create an account" })).toBeTruthy();
	});

	it("renders in German", async () => {
		overwriteGetLocale(() => "de");
		await renderAt("/");

		await waitFor(() => expect(screen.getByRole("link", { name: "Anmelden" })).toBeTruthy());
	});
});

describe("dashboard", () => {
	it("redirects /dashboard to /dashboard/todos", async () => {
		const router = await renderAt("/dashboard");

		await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard/todos"));
	});

	it("lists a nav link per route with staticData.nav and renders the todo list", async () => {
		await renderAt("/dashboard/todos");

		await waitFor(() => expect(screen.getByRole("link", { name: "Todos" })).toBeTruthy());
		expect(screen.getByPlaceholderText("What needs doing?")).toBeTruthy();
	});
});
