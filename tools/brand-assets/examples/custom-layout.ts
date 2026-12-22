// The same layout in TypeScript. Node runs it by stripping the types, so use erasable syntax only (no enum, namespace or
// parameter properties) and write the extension in every import (`./helper.ts`).
// data: { title: string, kicker?: string }
import type { Layout } from "@gentlemans-stack/brand-assets/kit";

type Data = { readonly kicker?: string; readonly title: string };

const escapeHtml = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const isData = (data: unknown): data is Data =>
	typeof data === "object" && data !== null && "title" in data && typeof data.title === "string";

const layout: Layout = ({ brand, data, size }) => {
	if (!isData(data)) {
		throw new Error('This layout needs data.title, for example { "title": "Hello" }.');
	}
	const kicker = data.kicker ? `<p class="kicker">${escapeHtml(data.kicker)}</p>` : "";
	return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
	* { box-sizing: border-box; margin: 0; }
	body { width: ${size.width}px; height: ${size.height}px; padding: 64px; display: flex; flex-direction: column;
		justify-content: space-between; background: var(--brand-background); color: var(--brand-ink); font-family: var(--brand-font); }
	.lockup svg { height: 72px; width: auto; }
	.kicker { color: var(--brand-accent); font-size: 28px; letter-spacing: 0.12em; text-transform: uppercase; margin-bottom: 20px; }
	h1 { font-size: 84px; line-height: 1.05; max-width: 900px; }
</style>
</head>
<body>
	<div class="lockup">${brand.lockup}</div>
	<div>${kicker}<h1>${escapeHtml(data.title)}</h1></div>
</body>
</html>`;
};

export default layout;
