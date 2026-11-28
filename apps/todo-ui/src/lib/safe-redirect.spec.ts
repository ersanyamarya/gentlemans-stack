import { describe, expect, it } from "vitest";
import { toSafeRedirect } from "./safe-redirect";

describe("toSafeRedirect", () => {
	it.each(["/dashboard/todos", "/dashboard?x=1", "/"])("keeps the same-origin path %s", (value) => {
		expect(toSafeRedirect(value)).toBe(value);
	});

	it.each([
		undefined,
		"",
		"dashboard",
		"https://evil.example",
		"//evil.example",
		"/\\evil",
		"javascript:alert(1)",
		"/\t/evil.example",
		"/\n/evil.example",
		"/\r\n/evil.example",
	])("falls back to /dashboard for %j", (value) => {
		expect(toSafeRedirect(value)).toBe("/dashboard");
	});
});
