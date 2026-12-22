/**
 * The body of the kit's `renderCards`: validate each card, resolve its layout, draw its HTML, inject the brand's CSS, shoot it
 * in one Chromium and encode the PNG. The documented entry is `renderCards` in `lib/kit.ts`; the CLI's `cards` and
 * `shareCard` targets call `drawCards` and write the files themselves.
 */
import fs from "node:fs";
import path from "node:path";
import type { Brand, BuiltInLayout, Card, Layout, LayoutBrand } from "../kit.ts";
import { phonesLayout } from "../layouts/phones.ts";
import { textLayout } from "../layouts/text.ts";
import { withBrowser } from "../render.ts";
import { duplicateFiles, runtimeCard } from "./card-schema.ts";
import { brandCss, injectCss } from "./css.ts";
import { loadLayout } from "./load-layout.ts";
import { DEFAULT_PNG, encodePng } from "./png.ts";

/** The layouts that ship with the package, by the name a card gives. */
const BUILT_IN: Readonly<Record<BuiltInLayout, Layout>> = { phones: phonesLayout, text: textLayout };

/** An Open Graph card, supersampled twice. */
const DEFAULT_SIZE = { height: 630, scale: 2, width: 1200 };

/** One drawn card: its absolute path and its encoded PNG. */
export type DrawnCard = { readonly data: Buffer; readonly file: string };

type ResolvedCard = {
	readonly card: ReturnType<typeof runtimeCard.parse>;
	readonly file: string;
	readonly layout: Layout;
};

const parseCard = (card: Card, index: number): ReturnType<typeof runtimeCard.parse> => {
	const parsed = runtimeCard.safeParse(card);
	if (!parsed.success) {
		const { file } = card as Partial<Card>;
		const name = typeof file === "string" ? file : `#${index + 1}`;
		const lines = parsed.error.issues.map((issue) => `  - ${issue.path.join(".") || "(card)"}: ${issue.message}`);
		throw new Error(`Card ${name} is not valid:\n${lines.join("\n")}`);
	}
	return parsed.data;
};

/** Validates every card and loads its layout, so a mistake fails before Chromium starts. */
const resolveCards = async (cards: readonly Card[], dir: string): Promise<readonly ResolvedCard[]> => {
	const parsed = cards.map(parseCard);
	const files = parsed.map(({ file }) => path.resolve(dir, file));
	const repeated = duplicateFiles(files.map((file) => ({ file })));
	if (repeated.length > 0) {
		throw new Error(`Two cards write the same file: ${repeated.join(", ")}. Give each card its own file.`);
	}
	return await Promise.all(
		parsed.map(async (card, index) => {
			const file = files[index] ?? card.file;
			const { layout } = card;
			if (typeof layout === "function") {
				return { card, file, layout };
			}
			if (typeof layout === "string") {
				return { card, file, layout: BUILT_IN[layout] };
			}
			return { card, file, layout: await loadLayout({ dir, file: card.file, module: layout.module }) };
		})
	);
};

/** Draws every card and returns each as an encoded PNG, in card order. Nothing is written. */
export const drawCards = async ({
	brand,
	cards,
	dir,
}: {
	readonly brand: Brand;
	readonly cards: readonly Card[];
	readonly dir: string;
}): Promise<readonly DrawnCard[]> => {
	const resolved = await resolveCards(cards, dir);
	return await withBrowser(async (render) => {
		const drawn: DrawnCard[] = [];
		for (const { card, file, layout } of resolved) {
			const theme = card.theme ?? "dark";
			const { height, width } = card.size ?? DEFAULT_SIZE;
			const scale = card.size?.scale ?? DEFAULT_SIZE.scale;
			const layoutBrand: LayoutBrand = { ...brand.themes[theme], font: brand.font, fonts: brand.fonts, name: brand.name };
			let html: unknown;
			try {
				// biome-ignore lint/performance/noAwaitInLoops: the cards share one page-by-page Chromium and are drawn in order
				html = await layout({ brand: layoutBrand, data: card.data ?? {}, dir, size: { height, scale, width }, theme });
			} catch (error) {
				const reason = error instanceof Error ? error.message : String(error);
				throw new Error(`Card ${card.file}: the layout failed: ${reason}`, { cause: error });
			}
			if (typeof html !== "string") {
				throw new Error(`Card ${card.file}: the layout returned ${typeof html}, not an HTML string.`);
			}
			const shot = await render(injectCss(html, brandCss({ brand, theme })), { height, scale, settleMs: card.settleMs, width });
			drawn.push({
				data: await encodePng({
					data: shot,
					png: card.png ?? DEFAULT_PNG,
					resize: scale === 1 ? undefined : { height, width },
				}),
				file,
			});
		}
		return drawn;
	});
};

/** Draws every card and writes each PNG, creating folders. Returns the absolute paths written, in card order. */
export const renderCardFiles = async (args: {
	readonly brand: Brand;
	readonly cards: readonly Card[];
	readonly dir: string;
}): Promise<readonly string[]> => {
	const drawn = await drawCards(args);
	for (const { data, file } of drawn) {
		fs.mkdirSync(path.dirname(file), { recursive: true });
		fs.writeFileSync(file, data);
	}
	return drawn.map(({ file }) => file);
};
