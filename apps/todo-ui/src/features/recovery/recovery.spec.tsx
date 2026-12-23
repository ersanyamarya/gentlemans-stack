import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ForgotPassword } from "./forgot-password";
import { ResetPassword } from "./reset-password";
import { VerifyEmail } from "./verify-email";

const auth = vi.hoisted(() => ({
	getSession: vi.fn(),
	refetch: vi.fn(),
	requestPasswordReset: vi.fn(),
	resetPassword: vi.fn(),
	sendVerificationEmail: vi.fn(),
	session: null as { user: { email: string } } | null,
	verifyEmail: vi.fn(),
}));
const navigate = vi.hoisted(() => vi.fn());

vi.mock("../../lib/auth-client", () => ({
	authClient: {
		getSession: auth.getSession,
		requestPasswordReset: auth.requestPasswordReset,
		resetPassword: auth.resetPassword,
		sendVerificationEmail: auth.sendVerificationEmail,
		useSession: () => ({ data: auth.session, refetch: auth.refetch }),
		verifyEmail: auth.verifyEmail,
	},
}));
vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
	useNavigate: () => navigate,
}));

const ok = { data: { status: true }, error: null };
const failure = (error: { code?: string; status?: number }) => ({ data: null, error });

const open = (ui: React.ReactNode, hash = "") => {
	window.history.replaceState(null, "", `/page${hash}`);
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>{ui}</QueryClientProvider>
	);
};
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const link = (name: string) => screen.getByRole("link", { name }).getAttribute("href");

afterEach(() => {
	vi.resetAllMocks();
	auth.session = null;
	cleanup();
});

describe("ForgotPassword", () => {
	const request = () => {
		open(<ForgotPassword />);
		fireEvent.change(screen.getByLabelText("Email"), { target: { value: "sam@example.com" } });
		click("Send the link");
	};

	it("asks for a reset and shows the same message for any address", async () => {
		auth.requestPasswordReset.mockResolvedValue(ok);

		request();

		expect((await screen.findByRole("status")).textContent).toContain("If there is an account");
		expect(auth.requestPasswordReset).toHaveBeenCalledWith({ email: "sam@example.com" });
		expect(link("Back to sign in")).toBe("/login");
	});

	it.each([
		[() => Promise.resolve(failure({ status: 429 })), "Too many attempts"],
		[() => Promise.resolve(failure({ status: 500 })), "Something went wrong"],
		[() => Promise.reject(new TypeError("offline")), "Something went wrong"],
	])("shows an error and keeps the form", async (answer, message) => {
		auth.requestPasswordReset.mockImplementation(answer);

		request();

		expect((await screen.findByRole("alert")).textContent).toContain(message);
		expect(screen.getByRole("button", { name: "Send the link" })).toHaveProperty("disabled", false);
		expect(screen.queryByRole("status")).toBeNull();
	});
});

describe("ResetPassword", () => {
	const submit = async (confirm = "a-new-password") => {
		open(<ResetPassword />, "#token=tok");
		fireEvent.change(await screen.findByLabelText("New password"), { target: { value: "a-new-password" } });
		fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: confirm } });
		click("Set new password");
	};

	it("sets the password with the token and goes to sign in", async () => {
		auth.resetPassword.mockResolvedValue(ok);

		await submit();

		await waitFor(() => expect(navigate).toHaveBeenCalledWith({ search: { reset: "done" }, to: "/login" }));
		expect(auth.resetPassword).toHaveBeenCalledWith({ newPassword: "a-new-password", token: "tok" });
	});

	it("refuses a mismatched confirmation", async () => {
		await submit("something-else");

		expect((await screen.findByRole("alert")).textContent).toBe("The new passwords do not match.");
		expect(auth.resetPassword).not.toHaveBeenCalled();
	});

	it("offers a new link when the token is used or expired", async () => {
		auth.resetPassword.mockResolvedValue(failure({ code: "INVALID_TOKEN" }));

		await submit();

		expect((await screen.findByRole("alert")).textContent).toContain("no longer works");
		expect(link("Send a new link")).toBe("/forgot-password");
		expect(screen.queryByLabelText("New password")).toBeNull();
	});

	it.each([
		[429, "Too many attempts"],
		[500, "Something went wrong"],
	])("keeps the form after a %i", async (status, message) => {
		auth.resetPassword.mockResolvedValue(failure({ status }));

		await submit();

		expect((await screen.findByRole("alert")).textContent).toContain(message);
		expect(screen.getByLabelText("New password")).toBeDefined();
		expect(navigate).not.toHaveBeenCalled();
	});

	it("says the link is broken when it has no token", async () => {
		open(<ResetPassword />);

		expect((await screen.findByRole("alert")).textContent).toContain("no longer works");
		expect(screen.queryByLabelText("New password")).toBeNull();
	});
});

describe("VerifyEmail", () => {
	it("verifies on the button only, then refreshes the session", async () => {
		auth.verifyEmail.mockResolvedValue(ok);
		open(<VerifyEmail />, "#token=tok");
		const button = await screen.findByRole("button", { name: "Confirm my email" });
		expect(auth.verifyEmail).not.toHaveBeenCalled();

		fireEvent.click(button);

		expect((await screen.findByRole("status")).textContent).toContain("confirmed");
		expect(auth.verifyEmail).toHaveBeenCalledWith({ query: { token: "tok" } });
		expect(auth.getSession).toHaveBeenCalledWith({ query: { disableCookieCache: true } });
		expect(auth.refetch).toHaveBeenCalled();
		expect(screen.queryByRole("button")).toBeNull();
		expect(link("Back to sign in")).toBe("/login");
	});

	it.each(["TOKEN_EXPIRED", "INVALID_TOKEN"])("lets a signed-in user ask for a new mail after %s", async (code) => {
		auth.session = { user: { email: "sam@example.com" } };
		auth.verifyEmail.mockResolvedValue(failure({ code }));
		auth.sendVerificationEmail.mockResolvedValue(ok);
		open(<VerifyEmail />, "#token=tok");
		fireEvent.click(await screen.findByRole("button", { name: "Confirm my email" }));
		await screen.findByRole("alert");
		expect(link("Go to the app")).toBe("/dashboard/todos");

		click("Send a new mail");

		expect((await screen.findByRole("status")).textContent).toContain("new mail");
		expect(auth.sendVerificationEmail).toHaveBeenCalledWith({ email: "sam@example.com" });
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("sends a signed-out visitor with a broken link to sign in", async () => {
		open(<VerifyEmail />);

		expect((await screen.findByRole("alert")).textContent).toContain("no longer works");
		expect(screen.queryByRole("button")).toBeNull();
		expect(link("Back to sign in")).toBe("/login");
	});

	it.each([() => Promise.resolve(failure({ status: 500 })), () => Promise.reject(new TypeError("offline"))])(
		"keeps the button after a failure that is not about the token",
		async (answer) => {
			auth.verifyEmail.mockImplementation(answer);
			open(<VerifyEmail />, "#token=tok");

			fireEvent.click(await screen.findByRole("button", { name: "Confirm my email" }));

			expect((await screen.findByRole("alert")).textContent).toContain("Something went wrong");
			expect(screen.getByRole("button", { name: "Confirm my email" })).toHaveProperty("disabled", false);
		}
	);

	it.each([
		[() => Promise.resolve(failure({ status: 429 })), "Too many attempts. Wait a minute and try again."],
		[() => Promise.reject(new TypeError("offline")), "Something went wrong. Check your connection and try again."],
	])("reports a resend that fails", async (answer, message) => {
		auth.session = { user: { email: "sam@example.com" } };
		auth.sendVerificationEmail.mockImplementation(answer);
		open(<VerifyEmail />);

		fireEvent.click(await screen.findByRole("button", { name: "Send a new mail" }));

		await waitFor(() => expect(screen.getByText(message)).toBeDefined());
		expect(screen.queryByRole("status")).toBeNull();
	});
});
