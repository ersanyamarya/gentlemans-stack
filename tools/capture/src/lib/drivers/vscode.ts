/// <reference lib="dom" />
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { _electron as Electron } from "playwright-core";
import type { CaptureConfig, Theme, VscodeConfig } from "../config/index.ts";
import { isInside } from "../config/rules.ts";
import { mergeEnv } from "../demo-services.ts";
import { failure } from "./plan-jobs.ts";
import type { PlaywrightDeviceResult, PlaywrightRunOptions, Session, Sessions, Size } from "./playwright.ts";
import { runPageJobs } from "./playwright.ts";

export type ElectronType = typeof Electron;
export type LoadElectron = () => Promise<ElectronType>;

/** `playwright-core` is loaded only when a project uses it. */
export const loadElectron: LoadElectron = async () => (await import("playwright-core"))._electron;

const APP = "/Applications/Visual Studio Code.app/Contents/MacOS";
/** The program was called `Electron` before VS Code 1.9x. */
const PROGRAMS = [`${APP}/Code`, `${APP}/Electron`];
const THEMES: Record<Theme, string> = { dark: "Default Dark Modern", light: "Default Light Modern" };
/** A quiet window: nothing of the user's, no update or welcome noise, no chat panel. A project's `settings` win. */
const SETTINGS = {
	"chat.commandCenter.enabled": false,
	"chat.disableAIFeatures": true,
	"extensions.autoCheckUpdates": false,
	"extensions.autoUpdate": false,
	"git.autofetch": false,
	"git.openRepositoryInParentFolders": "never",
	"telemetry.telemetryLevel": "off",
	"update.mode": "none",
	"window.commandCenter": false,
	// The title always says "[Extension Development Host]": a native title bar is not part of the picture.
	"window.customTitleBarVisibility": "never",
	"window.titleBarStyle": "native",
	"workbench.secondarySideBar.defaultVisibility": "hidden",
	"workbench.startupEditor": "none",
	// The empty editor suggests commands at random.
	"workbench.tips.enabled": false,
	// A view's buttons, an extension's among them, otherwise show only under the pointer.
	"workbench.view.alwaysShowHeaderActions": true,
};
/** Tooltips follow the pointer and the focus, so a tapped button would leave one over the picture or the video. */
const HIDE_HOVERS = ".workbench-hover-container { display: none !important; }";
const POLL_MS = 100;
const TYPE_DELAY_MS = 40;

export type VscodeRunOptions = PlaywrightRunOptions & { loadElectron?: LoadElectron };

const programOf = (vscode: VscodeConfig): string | undefined =>
	vscode.executable ?? PROGRAMS.find((candidate) => fs.existsSync(candidate));

/** Checked before a service starts: VS Code, the built extension and the workspace folder. */
export const preflightVscode = (config: CaptureConfig, root: string): void => {
	const vscode = config.vscode as VscodeConfig;
	const program = programOf(vscode);
	if (program === undefined || !fs.existsSync(program)) {
		throw failure(
			vscode.executable === undefined
				? "VS Code is not installed. Install it, or set vscode.executable."
				: `vscode.executable not found: ${vscode.executable}`
		);
	}
	const extension = path.resolve(root, vscode.extension);
	const manifest = path.join(extension, "package.json");
	if (!fs.existsSync(manifest)) {
		throw failure(`vscode.extension: no package.json in ${extension}`);
	}
	const { main } = JSON.parse(fs.readFileSync(manifest, "utf8")) as { main?: string };
	if (
		main !== undefined &&
		!fs.existsSync(path.resolve(extension, main)) &&
		!fs.existsSync(path.resolve(extension, `${main}.js`))
	) {
		throw failure(`vscode.extension: ${main} not found in ${extension}. Build the extension first.`);
	}
	if (vscode.workspace !== undefined) {
		const workspace = path.resolve(root, vscode.workspace);
		if (!fs.existsSync(workspace)) {
			throw failure(`vscode.workspace not found: ${workspace}`);
		}
		if (isInside(workspace, path.resolve(root, config.output), true)) {
			throw failure(`output "${config.output}" is inside vscode.workspace. Set output to another folder.`);
		}
	}
};

/** `open: /` is the window as it starts; anything else is the title of a command in the command palette. */
export const runCommand = async (
	session: Pick<Session, "page">,
	title: string,
	timeoutMs: number,
	journey: boolean
): Promise<void> => {
	const { page } = session;
	if (title === "/") {
		return;
	}
	await page.keyboard.press("F1");
	const input = page.locator(".quick-input-widget input");
	await input.waitFor({ state: "visible", timeout: timeoutMs });
	await page.keyboard.type(title, { delay: journey ? TYPE_DELAY_MS : 0 });
	const row = page
		.locator(".quick-input-widget .monaco-list-row")
		.filter({ has: page.locator(".label-name").getByText(title, { exact: true }) })
		.first();
	const deadline = Date.now() + timeoutMs;
	// An extension's commands show up a moment after the window does.
	// biome-ignore lint/performance/noAwaitInLoops: one look at a time, until the command is listed
	while (!(await row.isVisible())) {
		if (Date.now() >= deadline) {
			await page.keyboard.press("Escape");
			throw new Error(`no command "${title}" in the command palette`);
		}
		await page.waitForTimeout(POLL_MS);
	}
	await row.click({ timeout: timeoutMs });
};

/** The made-up workspace of one job: a fresh copy, then the project's own setup command. */
const makeWorkspace = async (options: VscodeRunOptions, folder: string, env: NodeJS.ProcessEnv): Promise<void> => {
	const vscode = options.config.vscode as VscodeConfig;
	fs.mkdirSync(folder, { recursive: true });
	if (vscode.workspace !== undefined) {
		fs.cpSync(path.resolve(options.root, vscode.workspace), folder, { recursive: true });
	}
	if (vscode.setup !== undefined) {
		await promisify(execFile)("/bin/sh", ["-c", vscode.setup], {
			cwd: folder,
			env,
			timeout: options.config.timeouts.startup,
		}).catch((error: Error & { stderr?: string }) => {
			throw failure(`vscode.setup failed: ${error.stderr?.trim() || error.message}`);
		});
	}
};

/** A VS Code of its own for every job: new profile, no other extensions, new workspace. */
const openSessions = async (options: VscodeRunOptions, size: Size): Promise<Sessions> => {
	const vscode = options.config.vscode as VscodeConfig;
	const electron = await (options.loadElectron ?? loadElectron)();
	const { timeouts } = options.config;
	let close = async (): Promise<void> => undefined;
	return {
		close: () => close(),
		open: async (id, theme) => {
			const folder = path.join(options.tempDir, "vscode", `${options.device}-${id}`);
			// Short on purpose: VS Code opens a socket in the profile, and macOS allows a socket path of 103 characters.
			const profile = fs.mkdtempSync(path.join(os.tmpdir(), "sc-"));
			// The folder's name shows in the window title and the Explorer.
			const workspace = path.join(
				folder,
				"workspaces",
				vscode.workspace === undefined ? "workspace" : path.basename(vscode.workspace)
			);
			const state = path.join(folder, "state");
			fs.mkdirSync(path.join(profile, "User"), { recursive: true });
			fs.mkdirSync(state, { recursive: true });
			const gitconfig = path.join(folder, "gitconfig");
			// Never the user's git identity: it would show in the Source Control view.
			fs.writeFileSync(gitconfig, "[user]\n\tname = Demo User\n\temail = demo@example.com\n[init]\n\tdefaultBranch = main\n");
			fs.writeFileSync(
				path.join(profile, "User", "settings.json"),
				JSON.stringify({ ...SETTINGS, ...vscode.settings, "workbench.colorTheme": THEMES[theme] })
			);
			const env = mergeEnv(process.env, options.config.demo.env, {
				CAPTURE_STATE_DIR: state,
				DEMO: "true",
				// Set by VS Code's own terminal; with it the program runs as plain Node.
				ELECTRON_RUN_AS_NODE: null,
				GIT_CONFIG_GLOBAL: gitconfig,
				GIT_CONFIG_NOSYSTEM: "1",
			});
			await makeWorkspace(options, workspace, env);
			const app = await electron.launch({
				args: [
					`--user-data-dir=${profile}`,
					`--extensions-dir=${path.join(folder, "extensions")}`,
					`--extensionDevelopmentPath=${path.resolve(options.root, vscode.extension)}`,
					"--disable-workspace-trust",
					"--skip-welcome",
					"--skip-release-notes",
					"--disable-telemetry",
					// No Keychain: secrets live only as long as the window.
					"--use-inmemory-secretstorage",
					`--force-device-scale-factor=${size.scale}`,
					workspace,
				],
				env: env as Record<string, string>,
				executablePath: programOf(vscode) as string,
				timeout: timeouts.startup,
			});
			close = async () => {
				await app.close().catch(() => undefined);
				fs.rmSync(profile, { force: true, recursive: true });
			};
			const page = await app.firstWindow({ timeout: timeouts.startup });
			page.setDefaultTimeout(timeouts.step);
			await page.locator(".monaco-workbench").waitFor({ timeout: timeouts.startup });
			await app.evaluate(
				({ BrowserWindow }, [width, height]) => BrowserWindow.getAllWindows()[0]?.setContentSize(width as number, height as number),
				[size.width, size.height]
			);
			// The screen can be too small for the window, and the picture would take the size it got.
			await page
				.waitForFunction(([width, height]) => innerWidth === width && innerHeight === height, [size.width, size.height], {
					timeout: timeouts.step,
				})
				.catch(async () => {
					const [width, height] = await page.evaluate(() => [innerWidth, innerHeight]);
					throw failure(
						`${options.device}: the window is ${width} x ${height}, the device is ${size.width} x ${size.height}. Use a smaller size.`
					);
				});
			await page.addStyleTag({ content: HIDE_HOVERS });
			await page.evaluate(() => document.fonts.ready.then(() => undefined));
			return {
				close: () => close(),
				openTarget: (title, journey) => runCommand({ page }, title, timeouts.step, journey),
				page,
			};
		},
	};
};

export const runVscodeDevice = (options: VscodeRunOptions): Promise<PlaywrightDeviceResult> =>
	runPageJobs(options, (size) => openSessions(options, size));
