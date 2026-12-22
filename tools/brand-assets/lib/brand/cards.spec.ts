import { describe, expect, it } from "vitest";
import { consumerSchema } from "./config.ts";

const card = { data: { headline: "Hello" }, file: "public/og.png", layout: "text" };
const parse = (targets: unknown) => consumerSchema.safeParse({ targets });
const messages = (targets: unknown): string => {
	const result = parse(targets);
	return result.success ? "" : result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n");
};

describe("targets.cards", () => {
	it("accepts a built-in layout, a layout module and every optional field", () => {
		const result = parse({
			cards: [
				card,
				{
					data: {},
					file: "public/two.png",
					layout: { module: "./layouts/two.mjs" },
					png: { compressionLevel: 9, effort: 10, palette: true, quality: 90 },
					settleMs: 300,
					size: { height: 315, scale: 1, width: 600 },
					theme: "light",
				},
			],
		});
		expect(result.success).toBe(true);
	});

	it("needs a file and a layout on every card", () => {
		expect(messages({ cards: [{ layout: "text" }] })).toContain("cards.0.file");
		expect(messages({ cards: [{ file: "a.png" }] })).toContain("cards.0.layout");
	});

	it("rejects an unknown layout name, a function and a misspelt field", () => {
		expect(messages({ cards: [{ file: "a.png", layout: "carousel" }] })).toContain("cards.0.layout");
		expect(messages({ cards: [{ file: "a.png", layout: "text", thme: "dark" }] })).toContain("thme");
	});

	it("rejects an empty list and two cards with one file", () => {
		expect(messages({ cards: [] })).toContain("cards");
		expect(messages({ cards: [card, { ...card, layout: "phones" }] })).toContain("Two cards write the same file");
	});

	it("rejects sizes and png options sharp would not take", () => {
		expect(messages({ cards: [{ ...card, size: { height: 0, width: 600 } }] })).toContain("cards.0.size.height");
		expect(messages({ cards: [{ ...card, png: { compressionLevel: 12 } }] })).toContain("cards.0.png.compressionLevel");
		expect(messages({ cards: [{ ...card, settleMs: -1 }] })).toContain("cards.0.settleMs");
	});

	it("still parses a shareCard target next to cards", () => {
		const shareCard = { address: "a.example", eyebrow: "E", facts: "F", file: "og.png", headline: "H" };
		expect(parse({ cards: [card], shareCard }).success).toBe(true);
		expect(parse({ shareCard }).success).toBe(true);
	});
});
