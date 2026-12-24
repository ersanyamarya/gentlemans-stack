import { getBrowserErrorQueue } from "@gentlemans-stack/observability/web-errors";
import { createMemoryHistory, createRootRoute, createRoute, Outlet, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getRouter } from "./router";

const CRASH = "render blew up";

vi.mock("./routeTree.gen", () => {
	const root = createRootRoute({ component: Outlet });
	const crash = createRoute({
		component: () => {
			throw new Error(CRASH);
		},
		getParentRoute: () => root,
		path: "/",
	});
	return { routeTree: root.addChildren([crash]) };
});

describe("a render error under the router", () => {
	afterEach(() => {
		cleanup();
		vi.restoreAllMocks();
	});

	it("shows the error screen and reports the error once, without reaching a window error listener", async () => {
		// React and the router both print a caught error.
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const onError = vi.fn();
		window.addEventListener("error", onError);
		const router = getRouter();
		router.update({ ...router.options, history: createMemoryHistory({ initialEntries: ["/"] }) });

		render(<RouterProvider router={router} />);

		expect(await screen.findByRole("heading", { name: "Something went wrong" })).toBeDefined();
		expect(screen.queryByText(CRASH)).toBeNull();
		expect(getBrowserErrorQueue().items).toEqual([{ kind: "render", reason: expect.objectContaining({ message: CRASH }) }]);
		expect(onError).not.toHaveBeenCalled();
		window.removeEventListener("error", onError);
	});
});

describe("an address with no page", () => {
	afterEach(cleanup);

	it("shows the not found screen with a way back", async () => {
		const router = getRouter();
		router.update({ ...router.options, history: createMemoryHistory({ initialEntries: ["/nothing-here"] }) });

		render(<RouterProvider router={router} />);

		expect(await screen.findByRole("heading", { name: "Page not found" })).toBeDefined();
		expect(screen.getByRole("link", { name: "Go to the start page" }).getAttribute("href")).toBe("/");
	});
});
