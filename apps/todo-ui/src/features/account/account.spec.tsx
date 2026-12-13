import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { overwriteGetLocale } from "../../paraglide/runtime.js";
import { PasswordForm } from "./password-form";
import { ProfileForm } from "./profile-form";
import { SessionList } from "./session-list";

const auth = vi.hoisted(() => ({
	changePassword: vi.fn(),
	listSessions: vi.fn(),
	revokeOtherSessions: vi.fn(),
	revokeSession: vi.fn(),
	signOut: vi.fn(),
	updateUser: vi.fn(),
}));

vi.mock("../../lib/auth-client", () => ({
	authClient: {
		changePassword: auth.changePassword,
		listSessions: auth.listSessions,
		revokeOtherSessions: auth.revokeOtherSessions,
		revokeSession: auth.revokeSession,
		signOut: auth.signOut,
		updateUser: auth.updateUser,
		useSession: () => ({
			data: { session: { token: "current-token" }, user: { email: "sam@example.com", id: "1", image: null, name: "Sam" } },
		}),
	},
}));

// jsdom has no ResizeObserver; Radix's Switch measures with it.
vi.stubGlobal(
	"ResizeObserver",
	class {
		disconnect = vi.fn();
		observe = vi.fn();
		unobserve = vi.fn();
	}
);

const ok = { data: { status: true }, error: null };
const sessionRows = [
	{
		createdAt: "2026-11-01T10:00:00Z",
		expiresAt: "2026-11-08T10:00:00Z",
		id: "s1",
		ipAddress: "1.1.1.1",
		token: "current-token",
		userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120.0 Safari/537.36",
	},
	{
		createdAt: "2026-11-02T10:00:00Z",
		expiresAt: "2026-11-09T10:00:00Z",
		id: "s2",
		ipAddress: "2.2.2.2",
		token: "other-token",
		userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/604.1",
	},
];

const renderWithQuery = (ui: React.ReactNode) =>
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>
	);

afterEach(() => {
	vi.clearAllMocks();
	cleanup();
	overwriteGetLocale(() => "en");
});

describe("ProfileForm", () => {
	it("saves the name and image", async () => {
		auth.updateUser.mockResolvedValue(ok);
		renderWithQuery(<ProfileForm />);

		fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Samuel" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => expect(auth.updateUser).toHaveBeenCalledWith({ image: null, name: "Samuel" }));
	});

	it("renders in German", () => {
		overwriteGetLocale(() => "de");
		renderWithQuery(<ProfileForm />);

		expect(screen.getByRole("button", { name: "Speichern" })).toBeTruthy();
	});
});

describe("PasswordForm", () => {
	const fill = (
		current: string,
		next: string,
		confirm: string,
		labels = ["Current password", "New password", "Confirm new password"]
	) => {
		fireEvent.change(screen.getByLabelText(labels[0] as string), { target: { value: current } });
		fireEvent.change(screen.getByLabelText(labels[1] as string), { target: { value: next } });
		fireEvent.change(screen.getByLabelText(labels[2] as string), { target: { value: confirm } });
	};

	it("changes the password and signs out other sessions by default", async () => {
		auth.changePassword.mockResolvedValue(ok);
		renderWithQuery(<PasswordForm />);

		fill("old-password-1", "new-password-1", "new-password-1");
		fireEvent.click(screen.getByRole("button", { name: "Change password" }));

		await waitFor(() =>
			expect(auth.changePassword).toHaveBeenCalledWith({
				currentPassword: "old-password-1",
				newPassword: "new-password-1",
				revokeOtherSessions: true,
			})
		);
	});

	it("keeps other sessions when the switch is off", async () => {
		auth.changePassword.mockResolvedValue(ok);
		renderWithQuery(<PasswordForm />);

		fireEvent.click(screen.getByRole("switch"));
		fill("old-password-1", "new-password-1", "new-password-1");
		fireEvent.click(screen.getByRole("button", { name: "Change password" }));

		await waitFor(() => expect(auth.changePassword).toHaveBeenCalledWith(expect.objectContaining({ revokeOtherSessions: false })));
	});

	it("refuses mismatched passwords without calling IAM", async () => {
		renderWithQuery(<PasswordForm />);

		fill("old-password-1", "new-password-1", "different-1234");
		fireEvent.click(screen.getByRole("button", { name: "Change password" }));

		await screen.findByText("The new passwords do not match.");
		expect(auth.changePassword).not.toHaveBeenCalled();
	});

	it("shows an error for a wrong current password", async () => {
		auth.changePassword.mockResolvedValue({ data: null, error: { message: "Invalid password" } });
		renderWithQuery(<PasswordForm />);

		fill("wrong-password", "new-password-1", "new-password-1");
		fireEvent.click(screen.getByRole("button", { name: "Change password" }));

		expect(await screen.findByText("Could not change the password. Check the current one.")).toBeTruthy();
	});

	it("renders in German", () => {
		overwriteGetLocale(() => "de");
		renderWithQuery(<PasswordForm />);

		expect(screen.getByRole("button", { name: "Passwort ändern" })).toBeTruthy();
	});
});

describe("SessionList", () => {
	it("lists sessions, marks this device and never renders a token", async () => {
		auth.listSessions.mockResolvedValue({ data: sessionRows, error: null });
		const { container } = renderWithQuery(<SessionList onReauth={vi.fn()} />);

		await screen.findByText("This device");
		expect(screen.getByText("Chrome · macOS")).toBeTruthy();
		expect(screen.getByText("Safari · iOS")).toBeTruthy();
		expect(container.textContent).not.toContain("other-token");
		expect(screen.getAllByRole("button", { name: "Sign out" })).toHaveLength(1);
	});

	it("asks to sign in again when the session is too old to list devices", async () => {
		auth.listSessions.mockResolvedValue({ data: null, error: { message: "Session is not fresh" } });
		const onReauth = vi.fn().mockResolvedValue(undefined);
		auth.signOut.mockResolvedValue({ data: {}, error: null });
		renderWithQuery(<SessionList onReauth={onReauth} />);

		fireEvent.click(await screen.findByRole("button", { name: "Sign in again" }));

		await waitFor(() => expect(onReauth).toHaveBeenCalled());
		expect(auth.signOut).toHaveBeenCalled();
	});

	it("revokes one session only after confirmation", async () => {
		auth.listSessions.mockResolvedValue({ data: sessionRows, error: null });
		auth.revokeSession.mockResolvedValue(ok);
		renderWithQuery(<SessionList onReauth={vi.fn()} />);

		fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));
		expect(auth.revokeSession).not.toHaveBeenCalled();
		fireEvent.click(
			await screen
				.findByRole("button", { hidden: false, name: "Sign out" })
				.then(() => screen.getAllByRole("button", { name: "Sign out" }).at(-1) as HTMLElement)
		);

		await waitFor(() => expect(auth.revokeSession).toHaveBeenCalledWith({ token: "other-token" }));
	});

	it("revokes all other sessions after confirmation", async () => {
		auth.listSessions.mockResolvedValue({ data: sessionRows, error: null });
		auth.revokeOtherSessions.mockResolvedValue(ok);
		renderWithQuery(<SessionList onReauth={vi.fn()} />);

		fireEvent.click(await screen.findByRole("button", { name: "Sign out all other sessions" }));
		expect(auth.revokeOtherSessions).not.toHaveBeenCalled();
		fireEvent.click(screen.getAllByRole("button", { name: "Sign out all other sessions" }).at(-1) as HTMLElement);

		await waitFor(() => expect(auth.revokeOtherSessions).toHaveBeenCalled());
	});

	it("renders in German", async () => {
		overwriteGetLocale(() => "de");
		auth.listSessions.mockResolvedValue({ data: sessionRows, error: null });
		renderWithQuery(<SessionList onReauth={vi.fn()} />);

		expect(await screen.findByText("Dieses Gerät")).toBeTruthy();
	});
});
