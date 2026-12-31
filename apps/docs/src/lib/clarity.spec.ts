import { afterEach, describe, expect, it, vi } from "vitest";
import { applyClarityConsent, parseClarityId } from "./clarity";

type Queue = ((...args: unknown[]) => void) & { q?: unknown[][] };

const fakePage = () => {
	const scripts: { async?: boolean; src?: string }[] = [];
	const page: { clarity?: Queue } = {};
	vi.stubGlobal("window", page);
	vi.stubGlobal("document", { createElement: () => ({}), head: { append: (script: object) => scripts.push(script) } });
	return { page, scripts };
};

afterEach(() => vi.unstubAllGlobals());

describe("parseClarityId", () => {
	it("takes a project ID and refuses anything else", () => {
		expect(parseClarityId(" abcdef1234 ")).toBe("abcdef1234");
		expect([undefined, "", "abc", 'abcdef";alert(1)', "ABCDEF1234", "a".repeat(21)].map(parseClarityId)).toEqual(
			Array.from({ length: 6 }, () => null)
		);
	});
});

describe("applyClarityConsent", () => {
	it("queues the answer, then loads the tag once", () => {
		const { page, scripts } = fakePage();

		applyClarityConsent("abcdef1234", false);
		applyClarityConsent("abcdef1234", true);

		expect(scripts).toEqual([{ async: true, src: "https://www.clarity.ms/tag/abcdef1234" }]);
		expect(page.clarity?.q).toEqual([
			["consentv2", { ad_Storage: "denied", analytics_Storage: "denied" }],
			["consentv2", { ad_Storage: "denied", analytics_Storage: "granted" }],
		]);
	});

	it("calls Clarity itself once it has loaded", () => {
		const { page, scripts } = fakePage();
		const clarity = vi.fn();
		page.clarity = clarity;

		applyClarityConsent("abcdef1234", false);

		expect(clarity).toHaveBeenCalledWith("consentv2", { ad_Storage: "denied", analytics_Storage: "denied" });
		expect(scripts).toEqual([]);
	});
});
