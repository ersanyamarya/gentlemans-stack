import { ResetPasswordEmail, VerifyEmailEmail } from "@gentlemans-stack/email-templates";
import { describe, expect, it } from "vitest";
import { buildAuthMail } from "../src/lib/sign-in/better-auth/email/mails";

const input = { name: "Ada", to: "ada@example.com", token: "a b+c", userId: "user-1" };

describe("buildAuthMail", () => {
	it.each([
		["resetPassword", "Reset your password", "/reset-password", ResetPasswordEmail],
		["verifyEmail", "Confirm your email", "/verify-email", VerifyEmailEmail],
	] as const)("builds the %s mail with the token in the fragment", (kind, subject, path, template) => {
		expect(buildAuthMail({ ...input, kind }, "https://app.example.com")).toEqual({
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
