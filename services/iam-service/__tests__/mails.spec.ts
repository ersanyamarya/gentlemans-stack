import { InvitationEmail, ResetPasswordEmail, VerifyEmailEmail } from "@gentlemans-stack/email-templates";
import { describe, expect, it } from "vitest";
import { buildAccountMail, buildInvitationMail, mailLifetimeMs } from "../src/lib/sign-in/better-auth/email/mails";

const input = { name: "Ada", to: "ada@example.com", token: "a b+c", userId: "user-1" };

describe("buildAccountMail", () => {
	it.each([
		["resetPassword", "Reset your password", "/reset-password", ResetPasswordEmail],
		["verifyEmail", "Confirm your email", "/verify-email", VerifyEmailEmail],
	] as const)("builds the %s mail with the token in the fragment", (kind, subject, path, template) => {
		expect(buildAccountMail({ ...input, kind }, "https://app.example.com")).toEqual({
			props: {
				actionUrl: `https://app.example.com${path}#token=a%20b%2Bc`,
				brandUrl: "https://app.example.com",
				expiresInMinutes: 60,
				name: "Ada",
			},
			subject,
			template,
			to: "ada@example.com",
		});
	});
});

const invitation = {
	expiresInDays: 7,
	inviterName: "Ada",
	kind: "invitation",
	to: "grace@example.com",
	token: "a b+c",
	userId: "user-1",
	workspaceName: "Home",
} as const;

describe("buildInvitationMail", () => {
	it("links the page the copied link opens", () => {
		expect(buildInvitationMail(invitation, "https://app.example.com")).toEqual({
			props: {
				actionUrl: "https://app.example.com/dashboard/invite#token=a%20b%2Bc",
				brandUrl: "https://app.example.com",
				expiresInDays: 7,
				inviterName: "Ada",
				workspaceName: "Home",
			},
			subject: "Ada invited you to Home",
			template: InvitationEmail,
			to: "grace@example.com",
		});
	});
});

describe("mailLifetimeMs", () => {
	it("is an hour for an account mail and the invitation's days for an invitation", () => {
		expect(mailLifetimeMs({ ...input, kind: "verifyEmail" })).toBe(3_600_000);
		expect(mailLifetimeMs(invitation)).toBe(604_800_000);
	});
});
