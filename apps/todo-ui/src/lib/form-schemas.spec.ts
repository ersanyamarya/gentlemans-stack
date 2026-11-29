import { WORKSPACE_NAME_MAX_LENGTH } from "@gentlemans-stack/workspace-model";
import { afterEach, describe, expect, it } from "vitest";
import { overwriteGetLocale } from "../paraglide/runtime.js";
import { email, password, requiredText, workspaceNameSchema } from "./form-schemas";

const messageOf = (result: { error?: { issues: { message: string }[] }; success: boolean }) => result.error?.issues[0]?.message;

afterEach(() => overwriteGetLocale(() => "en"));

describe("form schemas", () => {
	it("rejects blank and too long workspace names with localized messages", () => {
		expect(messageOf(workspaceNameSchema.safeParse("   "))).toBe("This field is required.");
		expect(messageOf(workspaceNameSchema.safeParse("x".repeat(WORKSPACE_NAME_MAX_LENGTH + 1)))).toBe(
			`Use at most ${WORKSPACE_NAME_MAX_LENGTH} characters.`
		);
		expect(workspaceNameSchema.safeParse("Team").success).toBe(true);
	});

	it("follows a locale change without rebuilding the schema", () => {
		expect(messageOf(workspaceNameSchema.safeParse(""))).toBe("This field is required.");
		overwriteGetLocale(() => "de");
		expect(messageOf(workspaceNameSchema.safeParse(""))).toBe("Dieses Feld ist erforderlich.");
	});

	it("validates email shape after required and length", () => {
		const schema = email({ max: 20 });
		expect(messageOf(schema.safeParse(""))).toBe("This field is required.");
		expect(messageOf(schema.safeParse("not-an-email"))).toBe("Enter a valid email address.");
		expect(messageOf(schema.safeParse(`${"a".repeat(20)}@example.com`))).toBe("Use at most 20 characters.");
		expect(schema.safeParse("ada@example.com").success).toBe(true);
	});

	it("requires a minimum password length and keeps spaces", () => {
		expect(messageOf(password({ min: 8 }).safeParse("short"))).toBe("Use at least 8 characters.");
		expect(password({ min: 8 }).safeParse("  spaced  ").success).toBe(true);
	});

	it("builds optional-length required text", () => {
		expect(requiredText().safeParse("x".repeat(500)).success).toBe(true);
	});
});
