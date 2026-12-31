import { createLocalizedRouter } from "@gentlemans-stack/design-system";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deLocalizeUrl, localizeUrl, overwriteGetLocale } from "../paraglide/runtime.js";
import { routeTree } from "../routeTree.gen";

const auth = vi.hoisted(() => ({
	accept: vi.fn(),
	listUsers: vi.fn().mockResolvedValue({ data: { total: 0, users: [] }, error: null }),
	session: null as { user: { name: string; role?: string } } | null,
	signIn: vi.fn(),
	signOut: vi.fn(),
	signUp: vi.fn(),
	verifyTotp: vi.fn(),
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
		twoFactor: { verifyTotp: auth.verifyTotp },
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
			accept: { mutationOptions: (options: object) => ({ ...options, mutationFn: auth.accept }) },
			acceptMine: { mutationOptions: () => ({}) },
			listMine: { queryOptions: () => ({ queryFn: async () => [], queryKey: ["invitations", "mine"] }) },
		},
		key: () => ["iam"],
		members: { list: { queryOptions: () => ({ queryFn: async () => [], queryKey: ["members"] }) } },
		workspaces: {
			create: { mutationOptions: () => ({}) },
			listMine: {
				key: () => ["workspaces", "mine"],
				queryOptions: () => ({
					queryFn: async () => [
						{ createdAt: "2026-09-15T10:30:00.000Z", id: "507f1f77bcf86cd799439022", members: [], name: "Home" },
					],
					queryKey: ["workspaces", "mine"],
				}),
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
	window.history.replaceState(null, "", "/");
	overwriteGetLocale(() => "en");
});

describe("landing page", () => {
	it("renders in English with sign-in and sign-up calls to action", async () => {
		overwriteGetLocale(() => "en");
		await renderAt("/");

		await waitFor(() => expect(screen.getByRole("link", { name: "Sign in" })).toBeTruthy());
		expect(screen.getByRole("link", { name: "Create an account" })).toBeTruthy();
		expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Gentleman's Stack");
		expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual([
			"Features",
			"About",
			"Contact",
		]);
	});

	it("points the call to action at the dashboard when signed in", async () => {
		auth.session = { user: { name: "Sam" } };
		await renderAt("/");

		await waitFor(() => expect(screen.getByRole("link", { name: "Go to the dashboard" }).getAttribute("href")).toBe("/dashboard"));
		expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
	});

	it("points sign-in at /login when signed out", async () => {
		await renderAt("/");

		await waitFor(() => expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login"));
	});

	it("renders in German", async () => {
		overwriteGetLocale(() => "de");
		await renderAt("/");

		await waitFor(() => expect(screen.getAllByRole("link", { name: "Anmelden" }).length).toBe(2));
	});

	it("shows a Login button top right that goes to /login when signed out", async () => {
		await renderAt("/");

		await waitFor(() => expect(screen.getByRole("link", { name: "Login" }).getAttribute("href")).toBe("/login"));
		expect(screen.queryByRole("link", { name: "App" })).toBeNull();
	});

	it("shows an App button top right that goes to /dashboard when signed in", async () => {
		auth.session = { user: { name: "Sam" } };
		await renderAt("/");

		await waitFor(() => expect(screen.getByRole("link", { name: "App" }).getAttribute("href")).toBe("/dashboard"));
		expect(screen.queryByRole("link", { name: "Login" })).toBeNull();
	});
});

describe("dashboard", () => {
	it("redirects /dashboard to /dashboard/todos when signed in", async () => {
		auth.session = { user: { name: "Sam" } };
		const router = await renderAt("/dashboard");

		await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard/todos"));
	});

	it("sends a signed-out visitor to /login and remembers where they were going", async () => {
		const router = await renderAt("/dashboard/todos");

		await waitFor(() => expect(router.history.location.pathname).toBe("/login"));
		expect(router.history.location.search).toBe("?redirect=%2Fdashboard%2Ftodos");
	});

	it("keeps the locale when it sends a signed-out visitor to the login page", async () => {
		overwriteGetLocale(() => "de");
		const router = await renderAt("/de/dashboard");

		await waitFor(() => expect(router.history.location.pathname).toBe("/de/login"));
	});

	it("lists a nav link per route with staticData.nav and renders the todo list", async () => {
		auth.session = { user: { name: "Sam" } };
		await renderAt("/dashboard/todos");

		await waitFor(() => expect(screen.getByRole("link", { name: "Todos" })).toBeTruthy());
		expect(screen.getByPlaceholderText("What needs doing?")).toBeTruthy();
	});
});

describe("public pages", () => {
	it("render the design page signed out", async () => {
		await renderAt("/design");

		await waitFor(() => expect(screen.getByText("Sidebar")).toBeTruthy());
	});

	it("render the privacy template signed out, marked as a template, linked from the login page", async () => {
		await renderAt("/login");
		fireEvent.click(await screen.findByRole("link", { name: "Privacy" }));

		expect((await screen.findByRole("note")).textContent).toContain("This is a template, not a privacy policy.");
		expect(screen.getByRole("heading", { name: "Who else receives it" })).toBeTruthy();
	});
});

describe("login page", () => {
	const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

	it("signs in and lands on the redirect target", async () => {
		auth.signIn.mockImplementation(() => {
			auth.session = { user: { name: "Sam" } };
			return Promise.resolve({ data: {}, error: null });
		});
		const router = await renderAt("/login?redirect=%2Fdashboard%2Ftodos");

		fill("Email", "sam@example.com");
		fill("Password", "a-long-password");
		fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

		await waitFor(() => expect(auth.signIn).toHaveBeenCalledWith({ email: "sam@example.com", password: "a-long-password" }));
		await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard/todos"));
	});

	it("takes a fragment along to the redirect target", async () => {
		auth.signIn.mockImplementation(() => {
			auth.session = { user: { name: "Sam" } };
			return Promise.resolve({ data: {}, error: null });
		});
		window.history.replaceState(null, "", "/login?redirect=%2Fdashboard%2Ftodos#token=abc");
		const router = await renderAt("/login?redirect=%2Fdashboard%2Ftodos#token=abc");

		fill("Email", "sam@example.com");
		fill("Password", "a-long-password");
		fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

		await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard/todos"));
		expect(router.history.location.hash).toBe("#token=abc");
	});

	it("keeps a fragment when it switches to sign-up", async () => {
		window.history.replaceState(null, "", "/login?redirect=%2Fdashboard%2Finvite#token=abc");
		const router = await renderAt("/login?redirect=%2Fdashboard%2Finvite#token=abc");

		fireEvent.click(await screen.findByRole("link", { name: "I need an account" }));

		await waitFor(() => expect(router.history.location.search).toContain("mode=sign-up"));
		expect(router.history.location.hash).toBe("#token=abc");
	});

	it("ignores an off-site redirect target", async () => {
		auth.signIn.mockImplementation(() => {
			auth.session = { user: { name: "Sam" } };
			return Promise.resolve({ data: {}, error: null });
		});
		const router = await renderAt("/login?redirect=https%3A%2F%2Fevil.example");

		fill("Email", "sam@example.com");
		fill("Password", "a-long-password");
		fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

		await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard/todos"));
	});

	it("shows an error for a bad password and stays on the page", async () => {
		auth.signIn.mockResolvedValue({ data: null, error: { message: "Invalid" } });
		const router = await renderAt("/login");

		fill("Email", "sam@example.com");
		fill("Password", "wrong-password");
		fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

		await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Email or password is wrong."));
		expect(router.state.location.pathname).toBe("/login");
	});

	it("asks for the authenticator code when the account has two-factor on", async () => {
		auth.signIn.mockResolvedValue({ data: { twoFactorRedirect: true }, error: null });
		auth.verifyTotp.mockImplementation(() => {
			auth.session = { user: { name: "Sam" } };
			return Promise.resolve({ data: {}, error: null });
		});
		const router = await renderAt("/login");

		fill("Email", "sam@example.com");
		fill("Password", "a-long-password");
		fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

		await waitFor(() => expect(screen.getByLabelText("6-digit code")).toBeTruthy());
		fill("6-digit code", "123456");
		fireEvent.click(screen.getByRole("button", { name: "Verify" }));

		await waitFor(() => expect(auth.verifyTotp).toHaveBeenCalledWith({ code: "123456" }));
		await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard/todos"));
	});

	it("creates an account in sign-up mode", async () => {
		auth.signUp.mockResolvedValue({ data: {}, error: null });
		await renderAt("/login?mode=sign-up");

		fill("Name", "Sam");
		fill("Email", "sam@example.com");
		fill("Password", "a-long-password");
		fireEvent.click(screen.getByRole("button", { name: "Create account" }));

		await waitFor(() =>
			expect(auth.signUp).toHaveBeenCalledWith({ email: "sam@example.com", name: "Sam", password: "a-long-password" })
		);
	});

	it("renders in German", async () => {
		overwriteGetLocale(() => "de");
		await renderAt("/login");

		await waitFor(() => expect(screen.getByRole("button", { name: "Anmelden" })).toBeTruthy());
	});
});

describe("admin page", () => {
	it("hides the Admin entry from a user and redirects the URL to the dashboard", async () => {
		auth.session = { user: { name: "Sam", role: "user" } };
		const router = await renderAt("/dashboard/admin");

		await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard/todos"));
		expect(screen.queryByRole("link", { name: "Admin" })).toBeNull();
		expect(screen.getByRole("link", { name: "Todos" })).toBeTruthy();
	});

	it("shows the Admin entry and the users table to an admin", async () => {
		auth.session = { user: { name: "Sam", role: "admin" } };
		const router = await renderAt("/dashboard/admin");

		await waitFor(() => expect(screen.getByRole("heading", { name: "Admin" })).toBeTruthy());
		expect(router.state.location.pathname).toBe("/dashboard/admin");
		expect(screen.getByRole("link", { name: "Admin" })).toBeTruthy();
	});

	it("labels the entry in German", async () => {
		overwriteGetLocale(() => "de");
		auth.session = { user: { name: "Sam", role: "admin" } };
		await renderAt("/de/dashboard/admin");

		await waitFor(() => expect(screen.getByRole("link", { name: "Aufgaben" })).toBeTruthy());
	});
});

describe("invite page", () => {
	const TOKEN = "t".repeat(43);
	// The page reads the fragment from the browser's address, which a memory history leaves alone.
	const openAt = (path: string) => {
		window.history.replaceState(null, "", path);
		return renderAt(path);
	};

	it("joins the workspace and lands on the todos", async () => {
		auth.session = { user: { name: "Sam" } };
		auth.accept.mockResolvedValue({ id: "507f1f77bcf86cd799439022", members: [], name: "Home" });
		const router = await openAt(`/dashboard/invite#token=${TOKEN}`);

		fireEvent.click(await screen.findByRole("button", { name: "Join workspace" }));

		await waitFor(() => expect(auth.accept).toHaveBeenCalledWith({ token: TOKEN }, expect.anything()));
		await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard/todos"));
	});

	it("says when the invite is for another account", async () => {
		auth.session = { user: { name: "Sam" } };
		auth.accept.mockRejectedValue({ data: { cause: "email_mismatch" } });
		await openAt(`/dashboard/invite#token=${TOKEN}`);

		fireEvent.click(await screen.findByRole("button", { name: "Join workspace" }));

		expect(await screen.findByText("This invite is for another account")).toBeTruthy();
	});

	it("asks an unverified person to confirm their email first", async () => {
		auth.session = { user: { name: "Sam" } };
		auth.accept.mockRejectedValue({ data: { cause: "email_unverified" } });
		await openAt(`/dashboard/invite#token=${TOKEN}`);

		fireEvent.click(await screen.findByRole("button", { name: "Join workspace" }));

		expect(await screen.findByText("Confirm your email first")).toBeTruthy();
	});

	it("says when the invite expired or was used", async () => {
		auth.session = { user: { name: "Sam" } };
		auth.accept.mockRejectedValue({ data: { cause: "invite_expired" } });
		await openAt(`/dashboard/invite#token=${TOKEN}`);

		fireEvent.click(await screen.findByRole("button", { name: "Join workspace" }));

		expect(await screen.findByText("This invite is no longer valid")).toBeTruthy();
	});

	it("takes the token out of the address bar", async () => {
		auth.session = { user: { name: "Sam" } };
		await openAt(`/dashboard/invite#token=${TOKEN}`);

		expect(await screen.findByRole("button", { name: "Join workspace" })).toBeTruthy();
		expect(window.location.hash).toBe("");
	});

	it("asks for the whole link when it carries no token", async () => {
		auth.session = { user: { name: "Sam" } };
		await openAt("/dashboard/invite");

		expect(await screen.findByText("Open your invite link again")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Join workspace" })).toBeNull();
	});

	it("keeps the token in the fragment, not the query, on the way to the login page", async () => {
		const router = await openAt(`/dashboard/invite#token=${TOKEN}`);

		await waitFor(() => expect(router.history.location.pathname).toBe("/login"));
		expect(router.history.location.search).toBe("?redirect=%2Fdashboard%2Finvite");
		expect(router.history.location.hash).toBe(`#token=${TOKEN}`);
	});
});
