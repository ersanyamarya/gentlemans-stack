import { createLocalizedRouter } from "@gentlemans-stack/design-system";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deLocalizeUrl, localizeUrl, overwriteGetLocale } from "../paraglide/runtime.js";
import { routeTree } from "../routeTree.gen";

const auth = vi.hoisted(() => ({
	listUsers: vi.fn().mockResolvedValue({ data: { total: 0, users: [] }, error: null }),
	session: null as { user: { name: string; role?: string } } | null,
	signIn: vi.fn(),
	signOut: vi.fn(),
	signUp: vi.fn(),
}));

vi.mock("../lib/auth-client", () => ({
	authClient: {
		admin: { listUsers: auth.listUsers },
		changePassword: vi.fn(),
		listSessions: vi.fn(),
		revokeOtherSessions: vi.fn(),
		revokeSession: vi.fn(),
		signIn: { email: auth.signIn },
		signOut: auth.signOut,
		signUp: { email: auth.signUp },
		updateUser: vi.fn(),
		useSession: () => ({ data: auth.session }),
	},
}));

vi.mock("../lib/session", () => ({
	getSession: async () =>
		auth.session ? { user: { email: "sam@example.com", id: "1", role: "user", ...auth.session.user } } : null,
}));

vi.mock("../lib/orpc", () => ({
	orpc: {
		complete: { mutationOptions: () => ({}) },
		create: { mutationOptions: () => ({}) },
		delete: { mutationOptions: () => ({}) },
		list: {
			infiniteOptions: () => ({
				getNextPageParam: () => undefined,
				initialPageParam: undefined,
				queryFn: async () => ({ items: [] }),
				queryKey: ["todo", "list"],
			}),
			key: () => ["todo", "list"],
		},
	},
}));

vi.mock("../lib/iam-orpc", () => ({
	iamOrpc: {
		invitations: {
			acceptMine: { mutationOptions: () => ({}) },
			listMine: { queryOptions: () => ({ queryFn: async () => [], queryKey: ["invitations", "mine"] }) },
		},
		members: { list: { queryOptions: () => ({ queryFn: async () => [], queryKey: ["members"] }) } },
		workspaces: {
			create: { mutationOptions: () => ({}) },
			listMine: {
				key: () => ["workspaces", "mine"],
				queryOptions: () => ({ queryFn: async () => [], queryKey: ["workspaces", "mine"] }),
			},
		},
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
	const router = createLocalizedRouter({
		deLocalizeUrl,
		history: createMemoryHistory({ initialEntries: [path] }),
		localizeUrl,
		routeTree,
	});
	render(
		<QueryClientProvider client={new QueryClient()}>
			<RouterProvider router={router} />
		</QueryClientProvider>
	);
	await act(() => router.load());
	return router;
};

afterEach(() => {
	auth.session = null;
	vi.clearAllMocks();
	cleanup();
	overwriteGetLocale(() => "en");
});

// A separate file from app.spec.tsx on purpose: after a Radix menu has been opened, the login tests of that file never finish.
describe("dashboard profile menu", () => {
	it("shows the signed-in user and signs out back to the landing page", async () => {
		auth.session = { user: { name: "Sam" } };
		const router = await renderAt("/dashboard/todos");

		const trigger = await screen.findByRole("button", { name: "S Sam" });
		expect(screen.getByText("Sam")).toBeTruthy();
		fireEvent.keyDown(trigger, { key: "Enter" });
		expect(await screen.findByRole("menuitem", { name: "Settings" })).toBeTruthy();
		fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));

		await waitFor(() => expect(auth.signOut).toHaveBeenCalled());
		await waitFor(() => expect(router.state.location.pathname).toBe("/"));
		// Leave no open Radix menu behind: it sets `pointer-events: none` on the body until it unmounts.
		await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
	});
});
