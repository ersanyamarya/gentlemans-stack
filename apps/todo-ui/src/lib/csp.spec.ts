import { describe, expect, it } from "vitest";
import { buildContentSecurityPolicy, originOf, securityHeaders } from "./csp";

describe("buildContentSecurityPolicy", () => {
	it("allows scripts only with the request's nonce, and nothing as an object, base or frame ancestor", () => {
		const policy = buildContentSecurityPolicy({ connectOrigins: ["http://localhost:33001"], nonce: "abc123" });
		expect(policy).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
		expect(policy).toContain("object-src 'none'");
		expect(policy).toContain("base-uri 'none'");
		expect(policy).toContain("frame-ancestors 'none'");
		expect(policy).toContain("connect-src 'self' http://localhost:33001");
		expect(policy).toContain("style-src 'self' 'unsafe-inline'");
		expect(policy).not.toContain("script-src 'self' 'unsafe-inline'");
	});

	it("gives two requests two different policies when their nonces differ", () => {
		const first = buildContentSecurityPolicy({ connectOrigins: [], nonce: "one" });
		const second = buildContentSecurityPolicy({ connectOrigins: [], nonce: "two" });
		expect(first).not.toBe(second);
	});
});

describe("originOf", () => {
	it("returns the origin of a URL and nothing for an empty or invalid value", () => {
		expect(originOf("https://api.example.com/v1/x")).toEqual(["https://api.example.com"]);
		expect(originOf("")).toEqual([]);
		expect(originOf(undefined)).toEqual([]);
		expect(originOf("not a url")).toEqual([]);
	});
});

describe("securityHeaders", () => {
	it("adds the fixed headers next to the policy", () => {
		const headers = securityHeaders({ connectOrigins: [], dev: false, nonce: "n" });
		expect(headers["X-Content-Type-Options"]).toBe("nosniff");
		expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
		expect(headers["Strict-Transport-Security"]).toContain("max-age=");
		expect(headers["Content-Security-Policy"]).toContain("'nonce-n'");
	});

	it("sends no policy from the dev server, only the fixed headers", () => {
		const headers = securityHeaders({ connectOrigins: [], dev: true, nonce: "n" });
		expect(headers).not.toHaveProperty("Content-Security-Policy");
		expect(headers["X-Content-Type-Options"]).toBe("nosniff");
	});
});
