import { describe, expect, it } from "vitest";
import { isCollectorRequest, isNoiseRequest, normalizeRoute, serverSpanName } from "./http-spans";

describe("normalizeRoute", () => {
	it("masks ids, uuids and long tokens but keeps words, and drops the query", () => {
		expect(normalizeRoute("/workspaces/65f0a1b2c3d4e5f6a7b8c9d0/members/12?x=1")).toBe("/workspaces/:id/members/:id");
		expect(normalizeRoute("/rpc/workspaces/listMine")).toBe("/rpc/workspaces/listMine");
		expect(normalizeRoute("/api/auth/sign-in/email")).toBe("/api/auth/sign-in/email");
		expect(normalizeRoute(undefined)).toBe("/");
	});
});

describe("serverSpanName", () => {
	it("joins the method and the masked route", () => {
		expect(serverSpanName({ method: "PATCH", url: "/workspaces/65f0a1b2c3d4e5f6a7b8c9d0" })).toBe("PATCH /workspaces/:id");
	});
});

describe("isNoiseRequest", () => {
	it("skips preflights and the health probe only", () => {
		expect(isNoiseRequest({ method: "OPTIONS", url: "/rpc/todos/list" })).toBe(true);
		expect(isNoiseRequest({ method: "GET", url: "/" })).toBe(true);
		expect(isNoiseRequest({ method: "POST", url: "/rpc/todos/list" })).toBe(false);
	});
});

describe("isCollectorRequest", () => {
	it("matches the three OTLP paths", () => {
		expect(isCollectorRequest({ path: "/v1/logs" })).toBe(true);
		expect(isCollectorRequest({ path: "/v1/traces" })).toBe(true);
		expect(isCollectorRequest({ path: "/rpc/v1/logs" })).toBe(false);
	});
});
