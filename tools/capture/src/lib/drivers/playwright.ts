/// <reference lib="dom" />
import fs from "node:fs";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";
import type { BrowserContext, chromium as Chromium, Page } from "playwright-core";
import type { CheckShot, ShotJobPlan } from "../checks.ts";
import type { CaptureConfig, DeviceConfig, PlaywrightConfig, Theme } from "../config/index.ts";
import { isInside, urlHost } from "../config/rules.ts";
import { abortError } from "../demo-services.ts";
import type { JourneyJob, PlanStep, ShotJob } from "../protocol.ts";
import { PROTOCOL_VERSION } from "../protocol.ts";
import type { JourneyJobPlan, JourneyRecording } from "../video/journeys.ts";
import { buildJourneyJobs, buildPlanJobs, cleanPlanJobs, failure, jobFailure } from "./plan-jobs.ts";
import { popupPages, stageExtension } from "./playwright-popup.ts";
import type { StepContext } from "./playwright-steps.ts";
import { runStep } from "./playwright-steps.ts";

export type BrowserType = typeof Chromium;
export type LoadChromium = () => Promise<BrowserType>;

const INSTALL = "Chromium is not installed. Run: npx playwright-core install chromium";
/** Dev tool overlays that would sit on top of a picture (SPEC 5.2). */
const HIDE_OVERLAYS = "nextjs-portal, .TanStackRouterDevtools, .tsqd-parent-container { display: none !important; }";
const DEFAULT_SCALE = 2;
/** The recorder is behind the page: without this the last change of a journey can be missing from its video. */
const TAIL_MS = 500;
const LEADING_SLASHES = /^\/+/u;

/** `playwright-core` is loaded only when a project uses it. */
export const loadChromium: LoadChromium = async () => (await import("playwright-core")).chromium;

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));
/** Playwright's messages carry colour codes and a long call log after the first line. */
const shortMessage = (error: unknown): string => stripVTControlCharacters(messageOf(error)).split("\nCall log:")[0] ?? "";

/** Checked before a service starts: the browser, the extension, the pages served from disk and the seed script. */
export const preflightPlaywright = async (
	config: CaptureConfig,
	root: string,
	load: LoadChromium = loadChromium
): Promise<void> => {
	const chromium = await load();
	if (!fs.existsSync(chromium.executablePath())) {
		throw failure(INSTALL);
	}
	const { extension, routes } = config.playwright as PlaywrightConfig;
	if (extension !== undefined && !fs.existsSync(path.resolve(root, extension, "manifest.json"))) {
		throw failure(`playwright.extension: no manifest.json in ${path.resolve(root, extension)}. Build the extension first.`);
	}
	for (const file of Object.values(routes)) {
		if (!fs.existsSync(path.resolve(root, file))) {
			throw failure(`playwright.routes: file not found: ${path.resolve(root, file)}`);
		}
	}
	if (extension !== undefined && isInside(path.resolve(root, extension), path.resolve(root, config.output), true)) {
		throw failure(
			`output "${config.output}" is inside playwright.extension, so the captures would ship with the extension. Set output to another folder.`
		);
	}
	const { seed } = config.demo;
	if (seed !== undefined && !fs.existsSync(path.resolve(root, seed))) {
		throw failure(`demo.seed not found: ${path.resolve(root, seed)}`);
	}
};

export type PlaywrightRunOptions = {
	/** Folder where per-device output folders are written (the run's temporary captures folder). */
	capturesDir: string;
	config: CaptureConfig;
	device: string;
	deviceConfig: DeviceConfig;
	jobs: readonly ShotJobPlan[];
	journeys?: readonly JourneyJobPlan[];
	load?: LoadChromium;
	log?: (line: string) => void;
	/** Where the recordings go. */
	rawDir: string;
	root: string;
	signal?: AbortSignal;
	/** System temporary folder for the browser profiles. */
	tempDir: string;
};

export type PlaywrightDeviceResult = {
	protocol: typeof PROTOCOL_VERSION;
	recordings: JourneyRecording[];
	shots: CheckShot[];
};

/** One window made for one job. Other drivers that drive a web page, such as VS Code, provide their own. */
export type Session = {
	close: () => Promise<void>;
	/** `chrome-extension://<id>/`, when an extension is loaded. */
	extensionUrl?: string;
	/** `open`: what it means is the driver's business. `journey` steps run at a pace a person can follow. */
	openTarget: (target: string, journey: boolean) => Promise<void>;
	page: Page;
	/** Puts the made-up data in place, before the job's first `open`. */
	seed?: () => Promise<void>;
};

export type Sessions = {
	close: () => Promise<void>;
	open: (id: string, theme: Theme) => Promise<Session>;
};

type BrowserSession = {
	context: BrowserContext;
	/** Set when an extension is loaded: `chrome-extension://<id>/`. */
	extensionUrl?: string;
	page: Page;
};

export type Size = { height: number; scale: number; width: number };

/** Serves `playwright.routes` from disk. With an extension, nothing else leaves this computer. */
const serveRoutes = async (context: BrowserContext, options: PlaywrightRunOptions): Promise<void> => {
	const { extension, routes } = options.config.playwright as PlaywrightConfig;
	if (extension === undefined && Object.keys(routes).length === 0) {
		return;
	}
	const blocked = new Set<string>();
	await context.route("**/*", async (route) => {
		const url = route.request().url().split("#")[0] ?? "";
		const file = routes[url];
		if (file !== undefined) {
			await route.fulfill({ path: path.resolve(options.root, file) });
		} else if (extension !== undefined && urlHost(url) !== null) {
			if (!blocked.has(url)) {
				blocked.add(url);
				options.log?.(`blocked a request to ${url}; list it in playwright.routes to serve it from disk`);
			}
			await route.abort();
		} else {
			await route.continue();
		}
	});
};

/** A browser of its own for every job, so that jobs don't depend on each other (SPEC 3.7). */
const openSessions = async (options: PlaywrightRunOptions, chromium: BrowserType, size: Size): Promise<Sessions> => {
	const { extension } = options.config.playwright as PlaywrightConfig;
	const launch = {
		// The full browser, not the headless shell, which loads no extension. The flag makes recordings as sharp as pictures.
		args: [`--force-device-scale-factor=${size.scale}`],
		channel: "chromium",
		headless: true,
		timeout: options.config.timeouts.startup,
	};
	const contextOptions = (theme: Theme) => ({
		colorScheme: theme,
		deviceScaleFactor: size.scale,
		viewport: { height: size.height, width: size.width },
	});
	const prepare = async (context: BrowserContext): Promise<void> => {
		context.setDefaultTimeout(options.config.timeouts.step);
		await context.addInitScript((css) => {
			document.addEventListener("DOMContentLoaded", () => {
				const style = document.createElement("style");
				style.textContent = css;
				document.head.append(style);
			});
		}, HIDE_OVERLAYS);
		await serveRoutes(context, options);
	};

	if (extension === undefined) {
		const browser = await chromium.launch(launch);
		return {
			close: () => browser.close(),
			open: async (_id, theme) => {
				const context = await browser.newContext(contextOptions(theme));
				await prepare(context);
				return browserSession(options, { context, page: await context.newPage() }, () => context.close());
			},
		};
	}

	const built = path.resolve(options.root, extension);
	const popups = popupPages(options.config);
	const folder =
		popups.length === 0 ? built : stageExtension(built, popups, path.join(options.tempDir, `extension-${options.device}`));
	let current: BrowserContext | undefined;
	return {
		close: async () => current?.close(),
		open: async (id, theme) => {
			const profile = path.join(options.tempDir, "profiles", `${options.device}-${id}`);
			const context = await chromium.launchPersistentContext(profile, {
				...launch,
				...contextOptions(theme),
				args: [...launch.args, `--disable-extensions-except=${folder}`, `--load-extension=${folder}`],
			});
			current = context;
			await prepare(context);
			const worker =
				context.serviceWorkers()[0] ??
				(await context.waitForEvent("serviceworker", { timeout: options.config.timeouts.ready }).catch(() => {
					throw new Error("the extension has no service worker, so its ID cannot be found");
				}));
			const browser = {
				context,
				extensionUrl: `chrome-extension://${new URL(worker.url()).host}/`,
				page: context.pages()[0] ?? (await context.newPage()),
			};
			return browserSession(options, browser, () => context.close());
		},
	};
};

const addressOf = (session: BrowserSession, open: string, playwright: PlaywrightConfig): string => {
	if (URL.canParse(open)) {
		return open;
	}
	if (session.extensionUrl !== undefined) {
		return new URL(open.replace(LEADING_SLASHES, ""), session.extensionUrl).href;
	}
	return new URL(open, playwright.baseUrl).href;
};

/** `open`: a full page load, then the fonts. Never `networkidle`: a live stream never goes idle. */
const openPage = async (session: BrowserSession, options: PlaywrightRunOptions, open: string): Promise<void> => {
	const address = addressOf(session, open, options.config.playwright as PlaywrightConfig);
	const response = await session.page
		.goto(address, { timeout: options.config.timeouts.step, waitUntil: "load" })
		.catch((error: unknown) => {
			throw new Error(`cannot open "${open}": ${shortMessage(error).split("\n")[0]}`);
		});
	if (response !== null && response.status() >= 400) {
		throw new Error(`cannot open "${open}": status ${response.status()}`);
	}
	await session.page.evaluate(() => document.fonts.ready.then(() => undefined));
};

/** Puts the made-up data into the browser's storage: from the extension's own origin, or the app's. */
const seed = async (session: BrowserSession, options: PlaywrightRunOptions): Promise<void> => {
	const file = options.config.demo.seed;
	if (file === undefined) {
		return;
	}
	const script = fs.readFileSync(path.resolve(options.root, file), "utf8");
	await openPage(session, options, session.extensionUrl === undefined ? "/" : "manifest.json");
	await session.page.evaluate(script).catch((error: unknown) => {
		throw new Error(`demo.seed failed: ${shortMessage(error)}`);
	});
};

const browserSession = (options: PlaywrightRunOptions, browser: BrowserSession, close: () => Promise<void>): Session => ({
	close,
	...(browser.extensionUrl === undefined ? {} : { extensionUrl: browser.extensionUrl }),
	openTarget: (target) => openPage(browser, options, target),
	page: browser.page,
	seed: () => seed(browser, options),
});

const runSteps = async (session: Session, options: PlaywrightRunOptions, job: JourneyJob | ShotJob): Promise<void> => {
	const context: StepContext = {
		...(session.extensionUrl === undefined ? {} : { extensionUrl: session.extensionUrl }),
		journey: job.type === "journey",
		page: session.page,
		timeoutMs: options.config.timeouts.step,
	};
	for (const [index, step] of job.steps.entries()) {
		try {
			if ("open" in step) {
				// biome-ignore lint/performance/noAwaitInLoops: steps happen in order
				await session.openTarget(step.open, job.type === "journey");
				// A new page has no popup over it.
				context.popup = false;
			} else {
				await runStep(context, step as Exclude<PlanStep, { open: string }>);
			}
		} catch (error) {
			throw jobFailure(options.device, job, index, shortMessage(error));
		}
	}
};

const startJob = async (session: Session, options: PlaywrightRunOptions, job: JourneyJob | ShotJob): Promise<void> => {
	try {
		await session.seed?.();
	} catch (error) {
		throw jobFailure(options.device, job, undefined, shortMessage(error));
	}
	try {
		await session.openTarget(job.open, false);
	} catch (error) {
		throw jobFailure(options.device, job, -1, shortMessage(error));
	}
	await session.page.waitForTimeout(job.settleMs);
};

/** Films the steps of a journey. The recording starts after the first `open` has settled (SPEC 3.8). */
const film = async (
	session: Session,
	options: PlaywrightRunOptions,
	job: JourneyJob,
	size: Size
): Promise<{ file: string; seconds: number; startSeconds: number }> => {
	fs.mkdirSync(options.rawDir, { recursive: true });
	const file = path.join(options.rawDir, `${options.device}-${job.id}.webm`);
	const even = (value: number): number => value - (value % 2);
	await session.page.screencast.start({
		path: file,
		quality: 100,
		size: { height: even(size.height * size.scale), width: even(size.width * size.scale) },
	});
	const started = Date.now();
	await runSteps(session, options, job);
	await session.page.waitForTimeout(TAIL_MS);
	const seconds = (Date.now() - started) / 1000;
	await session.page.screencast.stop();
	return { file, seconds, startSeconds: 0 };
};

/** Run every job of one `browser` device, light first, each in a window that `openBackend` makes for it. */
export const runPageJobs = async (
	options: PlaywrightRunOptions,
	openBackend: (size: Size) => Promise<Sessions>
): Promise<PlaywrightDeviceResult> => {
	const { capturesDir, config, device, deviceConfig, jobs, signal } = options;
	if (deviceConfig.size === undefined) {
		throw new Error(`${device}: a browser device needs a size`);
	}
	const [width, height] = deviceConfig.size;
	const size: Size = { height, scale: deviceConfig.scale ?? DEFAULT_SCALE, width };
	const shotJobs = buildPlanJobs(jobs, config.timeouts.step);
	const journeyJobs = buildJourneyJobs(options.journeys ?? [], config.timeouts.step);
	const planned = cleanPlanJobs(shotJobs, journeyJobs);
	const outDir = path.resolve(capturesDir, device);

	const sessions = await openBackend(size);
	const takenAt = new Map<string, string>();
	const recordings: JourneyRecording[] = [];

	// Closing the browser is what stops a call that is still waiting.
	let stopped: Error | undefined;
	const stop = (error: Error): void => {
		stopped ??= error;
		sessions.close().catch(() => undefined);
	};
	const onAbort = (): void => stop(abortError());
	const overall = setTimeout(
		() => stop(failure(`${device}: not finished within ${config.timeouts.overall} ms (timeouts.overall)`)),
		config.timeouts.overall
	);
	signal?.addEventListener("abort", onAbort, { once: true });
	if (signal?.aborted === true) {
		onAbort();
	}

	try {
		for (const job of planned) {
			// biome-ignore lint/performance/noAwaitInLoops: one window at a time, so a recording is not starved
			const session = await sessions.open(job.id, job.theme);
			try {
				await startJob(session, options, job);
				if (job.type === "shot") {
					await runSteps(session, options, job);
					await session.page.waitForTimeout(job.waitMs);
					await session.page.screenshot({ path: path.join(outDir, job.file), timeout: config.timeouts.shot });
					takenAt.set(job.id, new Date().toISOString());
				} else {
					const recorded = journeyJobs.find((candidate) => candidate.id === job.id);
					if (recorded !== undefined) {
						recordings.push({ job: recorded.recorded, recording: await film(session, options, job, size) });
					}
				}
			} finally {
				await session.close().catch(() => undefined);
			}
		}
	} catch (error) {
		throw stopped ?? error;
	} finally {
		clearTimeout(overall);
		signal?.removeEventListener("abort", onAbort);
		await sessions.close().catch(() => undefined);
	}
	if (stopped !== undefined) {
		throw stopped;
	}

	return {
		protocol: PROTOCOL_VERSION,
		recordings,
		shots: shotJobs.map((job) => ({
			device,
			deviceConfig,
			file: job.shot.file,
			name: job.name,
			sameAs: job.shot.screen.sameAs,
			sameInThemes: job.shot.screen.sameInThemes,
			takenAt: takenAt.get(job.id),
			theme: job.theme,
		})),
	};
};

/** Every job gets a browser of its own. */
export const runPlaywrightDevice = (options: PlaywrightRunOptions): Promise<PlaywrightDeviceResult> =>
	runPageJobs(options, async (size) => openSessions(options, await (options.load ?? loadChromium)(), size));
