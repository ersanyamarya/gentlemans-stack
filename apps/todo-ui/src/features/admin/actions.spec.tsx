import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { overwriteGetLocale } from "../../paraglide/runtime.js";
import { BanDialog } from "./ban-dialog";
import { ImpersonateDialog } from "./impersonate-dialog";
import { RemoveUserDialog } from "./remove-user-dialog";
import { RoleDialog } from "./role-dialog";
import { SetPasswordDialog } from "./set-password-dialog";
import { UserActionsMenu } from "./user-actions-menu";
import { UserSessionsDialog } from "./user-sessions-dialog";

const admin = vi.hoisted(() => ({
	banUser: vi.fn(),
	impersonateUser: vi.fn(),
	listUserSessions: vi.fn(),
	removeUser: vi.fn(),
	revokeUserSession: vi.fn(),
	revokeUserSessions: vi.fn(),
	setRole: vi.fn(),
	setUserPassword: vi.fn(),
	unbanUser: vi.fn(),
}));

vi.mock("../../lib/auth-client", () => ({
	authClient: { admin, useSession: () => ({ data: { user: { id: "me" } } }) },
}));

// jsdom has no ResizeObserver; Radix's menu and popovers measure with it.
vi.stubGlobal(
	"ResizeObserver",
	class {
		disconnect = vi.fn();
		observe = vi.fn();
		unobserve = vi.fn();
	}
);

const ok = { data: { success: true }, error: null };
const target = { banned: false, email: "target@example.com", id: "u1", name: "Target", role: "user" };
const onOpenChange = vi.fn();

const renderWithQuery = (ui: React.ReactNode) =>
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>
	);

afterEach(() => {
	vi.clearAllMocks();
	cleanup();
	overwriteGetLocale(() => "en");
});

describe("RoleDialog", () => {
	it("sets the chosen role", async () => {
		admin.setRole.mockResolvedValue(ok);
		renderWithQuery(<RoleDialog onOpenChange={onOpenChange} open user={target} />);

		fireEvent.click(screen.getByRole("radio", { name: "admin" }));
		fireEvent.click(screen.getByRole("button", { name: "Save role" }));

		await waitFor(() => expect(admin.setRole).toHaveBeenCalledWith({ role: "admin", userId: "u1" }));
		await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
	});

	it("renders in German", () => {
		overwriteGetLocale(() => "de");
		renderWithQuery(<RoleDialog onOpenChange={onOpenChange} open user={target} />);

		expect(screen.getByText("Rolle von target@example.com ändern")).toBeTruthy();
	});
});

describe("BanDialog", () => {
	it("bans with a reason and a length in days converted to seconds", async () => {
		admin.banUser.mockResolvedValue(ok);
		renderWithQuery(<BanDialog onOpenChange={onOpenChange} open user={target} />);

		fireEvent.change(screen.getByLabelText("Reason (optional)"), { target: { value: "spam" } });
		fireEvent.change(screen.getByLabelText("Ban length in days (empty for permanent)"), { target: { value: "7" } });
		fireEvent.click(screen.getByRole("button", { name: "Ban user" }));

		await waitFor(() => expect(admin.banUser).toHaveBeenCalledWith({ banExpiresIn: 604_800, banReason: "spam", userId: "u1" }));
	});

	it("bans permanently when no length is given", async () => {
		admin.banUser.mockResolvedValue(ok);
		renderWithQuery(<BanDialog onOpenChange={onOpenChange} open user={target} />);

		fireEvent.click(screen.getByRole("button", { name: "Ban user" }));

		await waitFor(() => expect(admin.banUser).toHaveBeenCalledWith({ userId: "u1" }));
	});

	it("unbans a banned user", async () => {
		admin.unbanUser.mockResolvedValue(ok);
		renderWithQuery(<BanDialog onOpenChange={onOpenChange} open user={{ ...target, banned: true }} />);

		fireEvent.click(screen.getByRole("button", { name: "Unban" }));

		await waitFor(() => expect(admin.unbanUser).toHaveBeenCalledWith({ userId: "u1" }));
	});
});

describe("SetPasswordDialog", () => {
	const fill = (next: string, confirm: string) => {
		fireEvent.change(screen.getByLabelText("New password"), { target: { value: next } });
		fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: confirm } });
	};

	it("sets the password", async () => {
		admin.setUserPassword.mockResolvedValue(ok);
		renderWithQuery(<SetPasswordDialog onOpenChange={onOpenChange} open user={target} />);

		fill("brand-new-pass", "brand-new-pass");
		fireEvent.click(screen.getByRole("button", { name: "Set password" }));

		await waitFor(() => expect(admin.setUserPassword).toHaveBeenCalledWith({ newPassword: "brand-new-pass", userId: "u1" }));
	});

	it("refuses mismatched passwords", async () => {
		renderWithQuery(<SetPasswordDialog onOpenChange={onOpenChange} open user={target} />);

		fill("brand-new-pass", "another-pass-1");
		fireEvent.click(screen.getByRole("button", { name: "Set password" }));

		await screen.findByText("The new passwords do not match.");
		expect(admin.setUserPassword).not.toHaveBeenCalled();
	});
});

describe("RemoveUserDialog", () => {
	it("stays disabled until the email is typed, then removes", async () => {
		admin.removeUser.mockResolvedValue(ok);
		renderWithQuery(<RemoveUserDialog onOpenChange={onOpenChange} open user={target} />);
		const button = screen.getByRole("button", { name: "Remove user" }) as HTMLButtonElement;

		expect(button.disabled).toBe(true);
		fireEvent.change(screen.getByLabelText("Email"), { target: { value: "target@example.co" } });
		expect(button.disabled).toBe(true);
		fireEvent.change(screen.getByLabelText("Email"), { target: { value: "target@example.com" } });
		expect(button.disabled).toBe(false);
		fireEvent.click(button);

		await waitFor(() => expect(admin.removeUser).toHaveBeenCalledWith({ userId: "u1" }));
	});
});

describe("UserSessionsDialog", () => {
	const sessions = [
		{
			createdAt: "2026-11-01T10:00:00Z",
			expiresAt: "2026-11-08T10:00:00Z",
			id: "s1",
			ipAddress: "1.1.1.1",
			token: "secret-token-1",
			userAgent: "Mozilla/5.0 (Windows NT 10.0) Firefox/120.0",
		},
	];

	it("lists sessions without tokens and revokes one after confirmation", async () => {
		admin.listUserSessions.mockResolvedValue({ data: { sessions }, error: null });
		admin.revokeUserSession.mockResolvedValue(ok);
		renderWithQuery(<UserSessionsDialog onOpenChange={onOpenChange} open user={target} />);

		await screen.findByText("Firefox · Windows");
		expect(document.body.textContent).not.toContain("secret-token-1");
		fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
		expect(admin.revokeUserSession).not.toHaveBeenCalled();
		const confirm = await screen.findByRole("alertdialog");
		fireEvent.click(within(confirm).getByRole("button", { name: "Sign out" }));

		await waitFor(() => expect(admin.revokeUserSession).toHaveBeenCalledWith({ sessionToken: "secret-token-1" }));
	});

	it("revokes every session after confirmation", async () => {
		admin.listUserSessions.mockResolvedValue({ data: { sessions }, error: null });
		admin.revokeUserSessions.mockResolvedValue(ok);
		renderWithQuery(<UserSessionsDialog onOpenChange={onOpenChange} open user={target} />);

		fireEvent.click(await screen.findByRole("button", { name: "Sign out everywhere" }));
		expect(admin.revokeUserSessions).not.toHaveBeenCalled();
		const confirm = await screen.findByRole("alertdialog");
		fireEvent.click(within(confirm).getByRole("button", { name: "Sign out everywhere" }));

		await waitFor(() => expect(admin.revokeUserSessions).toHaveBeenCalledWith({ userId: "u1" }));
	});

	it("shows an empty state", async () => {
		admin.listUserSessions.mockResolvedValue({ data: { sessions: [] }, error: null });
		renderWithQuery(<UserSessionsDialog onOpenChange={onOpenChange} open user={target} />);

		expect(await screen.findByText("No active sessions.")).toBeTruthy();
	});
});

describe("UserActionsMenu", () => {
	const openMenu = (email: string) =>
		fireEvent.keyDown(screen.getByRole("button", { name: `Actions for ${email}` }), { key: "Enter" });

	it("disables ban, remove and role change on the admin's own row", async () => {
		renderWithQuery(<UserActionsMenu user={{ ...target, email: "me@example.com", id: "me", role: "admin" }} />);
		openMenu("me@example.com");

		const item = async (name: string) => (await screen.findByRole("menuitem", { name })).getAttribute("aria-disabled");
		expect(await item("Change role")).toBe("true");
		expect(await item("Ban user")).toBe("true");
		expect(await item("Remove user")).toBe("true");
		expect(await item("Sessions")).toBeNull();
		expect(await item("Set password")).toBeNull();
	});

	it("opens an action dialog for another user", async () => {
		renderWithQuery(<UserActionsMenu user={target} />);
		openMenu("target@example.com");

		fireEvent.click(await screen.findByRole("menuitem", { name: "Change role" }));

		expect(await screen.findByText("Change role for target@example.com")).toBeTruthy();
	});

	it("offers unban for a banned user", async () => {
		renderWithQuery(<UserActionsMenu user={{ ...target, banned: true }} />);
		openMenu("target@example.com");

		expect(await screen.findByRole("menuitem", { name: "Unban user" })).toBeTruthy();
	});
});

describe("ImpersonateDialog", () => {
	it("impersonates the user and reloads into the dashboard", async () => {
		const assign = vi.fn();
		vi.stubGlobal("location", { ...window.location, assign });
		admin.impersonateUser.mockResolvedValue({ data: { session: {} }, error: null });
		renderWithQuery(<ImpersonateDialog onOpenChange={onOpenChange} open user={target} />);

		fireEvent.click(screen.getByRole("button", { name: "Impersonate" }));

		await waitFor(() => expect(admin.impersonateUser).toHaveBeenCalledWith({ userId: "u1" }));
		await waitFor(() => expect(assign).toHaveBeenCalledWith("/dashboard"));
		vi.unstubAllGlobals();
	});
});
