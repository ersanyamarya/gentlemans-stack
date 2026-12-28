/**
 * The smallest harness: two made-up screens drawn with sharp, driven by the capture protocol (SPEC.md section 6).
 * Set EXAMPLE_BREAK to missing-element, blank or duplicate to see the checks fail.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const plan = JSON.parse(fs.readFileSync(process.env.CAPTURE_PLAN_FILE, "utf8"));
const broken = process.env.EXAMPLE_BREAK;
const [width, height] = plan.device.size;
const scale = plan.device.scale ?? 2;

const screens = {
	home: { greeting: {}, "open-settings": { to: "settings" } },
	settings: { "name-field": {} },
};
if (broken === "missing-element") {
	screens.home = Object.fromEntries(Object.entries(screens.home).filter(([id]) => id !== "open-settings"));
}

const emit = (event) => process.stdout.write(`CAPTURE ${JSON.stringify({ run: plan.run, ...event })}\n`);

const draw = (screen, theme, typed) => {
	const [back, ink] = theme === "dark" ? ["#101418", "#f2f4f8"] : ["#ffffff", "#1a1d21"];
	// A duplicate draws settings exactly like home.
	const shown = broken === "duplicate" ? "home" : screen;
	const rows = Object.keys(screens[shown])
		.map((_id, index) => `<rect x="20" y="${70 + index * 50}" width="${shown === "home" ? 160 : 100}" height="34" fill="${ink}"/>`)
		.join("");
	const title =
		shown === "home" ? `<circle cx="100" cy="35" r="20" fill="#e4572e"/>` : `<rect width="200" height="50" fill="#2e86ab"/>`;
	const name = shown === "home" ? "" : `<rect x="20" y="220" width="${typed.length * 20}" height="20" fill="#e4572e"/>`;
	const content = broken === "blank" && screen === "settings" ? "" : `${title}${rows}${name}`;
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="${back}"/>${content}</svg>`;
};

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: the example reads top to bottom as the protocol flow
const run = async () => {
	if (plan.protocol !== 1) {
		emit({ code: "bad-plan", message: `unknown protocol ${plan.protocol}`, type: "error" });
		return;
	}
	if (process.env.DEMO !== "true") {
		emit({ code: "not-demo", message: "DEMO is not on", type: "error" });
		return;
	}
	for (const job of plan.jobs) {
		let screen = job.open;
		let typed = "";
		const fail = (step, code, message) => emit({ code, job: job.id, message, step, type: "error" });
		if (!Object.hasOwn(screens, screen)) {
			fail(-1, "unknown-open", `no screen "${screen}"`);
			return;
		}
		for (const [index, step] of job.steps.entries()) {
			const target = step.tap ?? step.waitFor ?? step.type?.into;
			if (target !== undefined && !Object.hasOwn(screens[screen], target.id)) {
				fail(index, "target-not-found", `no element with id "${target.id}"`);
				return;
			}
			if (step.tap !== undefined) {
				screen = screens[screen][target.id].to ?? screen;
			} else if (step.type !== undefined) {
				typed = step.type.text;
			} else if (step.waitFor === undefined) {
				fail(index, "unsupported-step", "the example draws tap, type and waitFor only");
				return;
			}
		}
		const file = path.join(plan.outDir, job.file);
		fs.mkdirSync(path.dirname(file), { recursive: true });
		// biome-ignore lint/performance/noAwaitInLoops: each job's picture is written in plan order
		await sharp(Buffer.from(draw(screen, job.theme, typed)))
			.png()
			.toFile(file);
		emit({ job: job.id, type: "shot" });
	}
	emit({ jobs: plan.jobs.length, type: "done" });
};

await run();
