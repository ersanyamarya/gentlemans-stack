/**
 * Takes the Grafana dashboard screenshots shown in the docs.
 *
 * Opens every dashboard in `LOCAL_INFRA/grafana/dashboards/` on the local Grafana and saves it as a WebP file in
 * `apps/docs/public/dashboards/`. Start the services and use the app for a few minutes first, or the graphs are empty. The
 * dashboards that follow one trace show the latest account mail, so sign up once too. The images are public: this checkout's
 * path is cut from stack traces, and a page that still shows a home folder is not saved.
 *
 * Used by: a person, by hand, after a dashboard changes.
 */
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";

const HELP = {
	description: "Takes the Grafana dashboard screenshots shown in the docs.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "Env var. The port of the local Grafana (default 9300).", flag: "GRAFANA_PORT" },
	],
	usage: "node scripts/observability/shoot-dashboards.mjs",
};

if (isHelpRequested(process.argv.slice(2))) {
	printHelp(HELP);
	process.exit(0);
}

const ROOT = resolve(import.meta.dirname, "../..");
const SOURCE = join(ROOT, "LOCAL_INFRA/grafana/dashboards");
const TARGET = join(ROOT, "apps/docs/public/dashboards");
const GRAFANA = `http://localhost:${process.env.GRAFANA_PORT ?? "9300"}`;
/** Grafana's height of one grid row, gap included. */
const ROW_PX = 38;
const HEADER_PX = 120;
const WIDTH_PX = 1500;
/** Charts are drawn just after their data arrives. */
const DRAW_MS = 3000;
const TRACE_VARIABLE = /^trace_?id$/iu;

// Both are installed for the packages that own them, not for the root.
const { chromium } = createRequire(join(ROOT, "apps/todo-ui/package.json"))("@playwright/test");
const sharp = createRequire(join(ROOT, "tools/brand-assets/package.json"))("sharp");

/** The newest trace that crosses the request, the queue and the mail, for the dashboards that take one. */
const findTraceId = async () => {
	const query = encodeURIComponent('{ name = "auth-mail process" }');
	const response = await fetch(`${GRAFANA}/api/datasources/proxy/uid/tempo/api/search?limit=1&q=${query}`, {
		headers: { authorization: `Basic ${btoa("admin:admin")}` },
	});
	const { traces = [] } = await response.json();
	return traces[0]?.traceID ?? "";
};

/** Runs in the page: cuts a path from every piece of text. */
const cutFromText = (path) => {
	const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
	while (walker.nextNode()) {
		walker.currentNode.nodeValue = walker.currentNode.nodeValue.replaceAll(path, "");
	}
};

mkdirSync(TARGET, { recursive: true });
const traceId = await findTraceId();
const browser = await chromium.launch();
try {
	const page = await browser.newPage({
		colorScheme: "dark",
		httpCredentials: { password: "admin", send: "always", username: "admin" },
	});
	for (const file of readdirSync(SOURCE).filter((name) => name.endsWith(".json"))) {
		const { panels, templating, uid } = JSON.parse(readFileSync(join(SOURCE, file), "utf8"));
		const rows = Math.max(...panels.map(({ gridPos }) => gridPos.y + gridPos.h));
		const traceVariable = templating.list.find(({ name }) => TRACE_VARIABLE.test(name))?.name;
		const chosenTrace = traceVariable ? `&var-${traceVariable}=${traceId}` : "";
		const target = join(TARGET, `${basename(file, ".json")}.webp`);
		// biome-ignore lint/performance/noAwaitInLoops: one page is reused, so the dashboards are taken one after another
		await page.setViewportSize({ height: rows * ROW_PX + HEADER_PX, width: WIDTH_PX });
		await page.goto(`${GRAFANA}/d/${uid}?from=now-15m&to=now&kiosk&theme=dark${chosenTrace}`, { waitUntil: "networkidle" });
		await page.waitForTimeout(DRAW_MS);
		await page.evaluate(cutFromText, `${ROOT}/`);
		if ((await page.locator("body").innerText()).includes(homedir())) {
			throw new Error(`${file} still shows your home folder, so it was not saved.`);
		}
		await sharp(await page.screenshot())
			.webp({ quality: 82 })
			.toFile(target);
		process.stdout.write(`${target}\n`);
	}
} finally {
	await browser.close();
}
