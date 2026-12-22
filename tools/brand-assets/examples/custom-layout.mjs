// A card layout in plain HTML: the lockup on top, a kicker and a title below.
// The colours and the font come from the CSS custom properties that renderCards injects (`--brand-*`), so no brand
// value is written here and the card follows the brand when it changes.
// data: { title: string, kicker?: string }
const escapeHtml = (text) => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export default ({ brand, data, size }) => {
	if (typeof data?.title !== "string") {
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
