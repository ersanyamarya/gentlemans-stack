import { describe, expect, it } from "vitest";
import { GENERATED_NOTE, generatedHeader, stampGenerated } from "./generated.ts";

describe("stampGenerated", () => {
	it("puts the note on top in the comment style of the file type", () => {
		expect(stampGenerated("a/logo.svg", "<svg/>")).toBe(`<!-- ${GENERATED_NOTE} -->\n<svg/>`);
		expect(stampGenerated("a/brand.g.ts", "export {};\n")).toBe(`// ${GENERATED_NOTE}\nexport {};\n`);
		expect(stampGenerated("a/icons.yaml", "x: 1\n")).toBe(`# ${GENERATED_NOTE}\nx: 1\n`);
		expect(stampGenerated("a/manager-head.html", "<meta>")).toBe(`<!-- ${GENERATED_NOTE} -->\n<meta>`);
	});

	it("does not double a note that is already there", () => {
		const once = stampGenerated("a/logo.svg", "<svg/>");
		expect(stampGenerated("a/logo.svg", once)).toBe(once);
	});

	it("leaves binary data and types without comments alone", () => {
		const png = Buffer.from([1, 2, 3]);
		expect(stampGenerated("a/og.png", png)).toBe(png);
		expect(stampGenerated("a/data.json", "{}")).toBe("{}");
		expect(generatedHeader("a/data.json")).toBe("");
	});
});
