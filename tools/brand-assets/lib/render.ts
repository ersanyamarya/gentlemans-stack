import { chromium } from "playwright-core";

export type Renderer = (html: string) => Promise<Buffer>;

/**
 * Runs `work` with a function that screenshots an HTML document at the given size. One Chromium serves every render in
 * `work`, and the page waits for the web fonts before each capture, then `settleMs` (default 0: no extra wait).
 */
export const withRenderer = async <T>(
	size: { readonly height: number; readonly scale: number; readonly settleMs?: number; readonly width: number },
	work: (render: Renderer) => Promise<T>
): Promise<T> => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage({
			deviceScaleFactor: size.scale,
			viewport: { height: size.height, width: size.width },
		});
		return await work(async (html) => {
			await page.setContent(html, { waitUntil: "load" });
			await page.evaluate(() => document.fonts.ready);
			if (size.settleMs) {
				await page.waitForTimeout(size.settleMs);
			}
			return await page.screenshot({ type: "png" });
		});
	} finally {
		await browser.close();
	}
};
