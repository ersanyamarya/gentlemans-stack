import { cleanup, renderHook } from "@testing-library/react";
import { createElement, StrictMode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { useHashToken } from "./use-hash-token";

const visit = (url: string) => {
	window.history.replaceState(null, "", url);
	return renderHook(() => useHashToken(), {
		wrapper: ({ children }) => createElement(StrictMode, null, children),
	}).result.current;
};

describe("useHashToken", () => {
	afterEach(() => {
		cleanup();
		window.history.replaceState(null, "", "/");
	});

	it("returns the token and removes it from the address bar, keeping the path and query", () => {
		expect(visit("/reset-password?from=mail#token=a%20b%2Bc")).toBe("a b+c");
		expect(window.location.pathname + window.location.search).toBe("/reset-password?from=mail");
		expect(window.location.hash).toBe("");
	});

	it("returns null and leaves the address alone without a token", () => {
		expect(visit("/reset-password#section")).toBeNull();
		expect(window.location.hash).toBe("#section");
	});
});
