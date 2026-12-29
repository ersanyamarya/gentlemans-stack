import type { Page } from "playwright-core";
import { chromium } from "playwright-core";

export type Renderer = (html: string) => Promise<Buffer>;

/** A page size in CSS pixels, the device pixel ratio and the wait after the fonts are ready. */
export type ShotSize = {
	readonly height: number;
	readonly scale: number;
	readonly settleMs?: number;
	readonly transparent?: boolean;
	readonly width: number;
};

/** Loads `html`, waits for the web fonts, then `settleMs` (default 0: no extra wait), and screenshots the page as a PNG. */
const shoot = async (page: Page, html: string, settleMs?: number, transparent = false): Promise<Buffer> => {
	await page.setContent(html, { waitUntil: "load" });
	await page.evaluate(() => document.fonts.ready);
	if (settleMs) {
		await page.waitForTimeout(settleMs);
	}
	return await page.screenshot({ omitBackground: transparent, type: "png" });
};

/**
 * Runs `work` with a function that screenshots an HTML document at the given size. One Chromium serves every render in
 * `work`, and the page waits for the web fonts before each capture, then `settleMs` (default 0: no extra wait).
 */
export const withRenderer = async <T>(size: ShotSize, work: (render: Renderer) => Promise<T>): Promise<T> => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage({
			deviceScaleFactor: size.scale,
			viewport: { height: size.height, width: size.width },
		});
		return await work((html) => shoot(page, html, size.settleMs));
	} finally {
		await browser.close();
	}
};

/** Like {@link withRenderer}, but each shot names its own size, so one Chromium can draw pages of different sizes. */
export const withBrowser = async <T>(
	work: (render: (html: string, size: ShotSize) => Promise<Buffer>) => Promise<T>
): Promise<T> => {
	const browser = await chromium.launch();
	try {
		return await work(async (html, size) => {
			const page = await browser.newPage({
				deviceScaleFactor: size.scale,
				viewport: { height: size.height, width: size.width },
			});
			try {
				return await shoot(page, html, size.settleMs, size.transparent);
			} finally {
				await page.close();
			}
		});
	} finally {
		await browser.close();
	}
};
