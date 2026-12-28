import { STEP_WORDS, TARGET_KINDS } from "../constants.ts";
import type { Context } from "../context.ts";
import { enumMessage, isRecord, joinPath, typeMessage } from "../messages.ts";
import { isInside, urlHost } from "../rules.ts";
import type { HarnessConfig, MaestroConfig, PlaywrightConfig, StepWord, TargetKind, VscodeConfig } from "../types.ts";

/**
 * Reads a list of known words (step words or target kinds). A word that is not known is reported; a repeated word
 * is kept once. Returns undefined when the value is not a list at all.
 */
export const readChoiceList = <T extends string>(
	ctx: Context,
	value: unknown,
	pathText: string,
	choices: readonly T[]
): T[] | undefined => {
	if (!Array.isArray(value)) {
		ctx.add(pathText, typeMessage("a list", value));
		return undefined;
	}
	const result: T[] = [];
	value.forEach((item, index) => {
		const itemPath = joinPath(pathText, index);
		if (typeof item !== "string") {
			ctx.add(itemPath, typeMessage("a string", item));
		} else if (!(choices as readonly string[]).includes(item)) {
			ctx.add(itemPath, enumMessage(choices, item));
		} else if (!result.includes(item as T)) {
			result.push(item as T);
		}
	});
	return result;
};

const readHarnessCwd = (ctx: Context, value: unknown): string => {
	const given = ctx.read.readString(value, "harness.cwd");
	if (given === undefined) {
		return ".";
	}
	if (isInside(ctx.root, given, true)) {
		return given;
	}
	ctx.add("harness.cwd", `"${given}" must be a folder inside the project root`);
	return ".";
};

const readHarnessBlock = (ctx: Context, block: Record<string, unknown>): HarnessConfig | undefined => {
	ctx.read.checkAllowedKeys(block, "harness", ["command", "args", "cwd", "steps", "targets"]);
	const command = ctx.read.readString(block.command, "harness.command", { required: true });
	const args = block.args === undefined ? undefined : ctx.read.readStringList(block.args, "harness.args");
	const cwd = block.cwd === undefined ? "." : readHarnessCwd(ctx, block.cwd);
	const steps =
		block.steps === undefined ? [...STEP_WORDS] : readChoiceList<StepWord>(ctx, block.steps, "harness.steps", STEP_WORDS);
	const targets =
		block.targets === undefined
			? ["id" as TargetKind]
			: readChoiceList<TargetKind>(ctx, block.targets, "harness.targets", TARGET_KINDS);
	if (command === undefined || steps === undefined || targets === undefined) {
		return undefined;
	}
	// `open` is always part of a harness, so it is added to whatever the yaml listed.
	const allSteps: StepWord[] = steps.includes("open") ? steps : ["open", ...steps];
	return { command, cwd, steps: allSteps, targets, ...(args === undefined ? {} : { args }) };
};

/** SPEC 3.3: `harness`, required for the harness driver and only for it. */
export const validateHarness = (ctx: Context, raw: unknown): HarnessConfig | undefined => {
	if (raw === undefined) {
		if (ctx.driver === "harness") {
			ctx.add("harness", "is required");
		}
		return undefined;
	}
	if (ctx.driver !== undefined && ctx.driver !== "harness") {
		ctx.add("harness", 'only for driver "harness"');
	}
	if (!isRecord(raw)) {
		ctx.add("harness", typeMessage("a map", raw));
		return undefined;
	}
	return readHarnessBlock(ctx, raw);
};

const readPlaywrightBaseUrl = (ctx: Context, value: unknown, required: boolean): string | undefined => {
	const baseUrl = ctx.read.readString(value, "playwright.baseUrl", { required });
	if (baseUrl === undefined) {
		return undefined;
	}
	if (!URL.canParse(baseUrl)) {
		ctx.add("playwright.baseUrl", `must be a URL, got "${baseUrl}"`);
		return undefined;
	}
	const host = urlHost(baseUrl);
	if (host !== null) {
		ctx.add("playwright.baseUrl", `"playwright.baseUrl" points to ${host}; demo data must come from this computer`);
		return undefined;
	}
	return baseUrl;
};

const readProjectPath = (ctx: Context, value: unknown, pathText: string, allowRoot = false): string | undefined => {
	const found = ctx.read.readString(value, pathText);
	if (found !== undefined && !isInside(ctx.root, found, allowRoot)) {
		ctx.add(pathText, `"${found}" must be inside the project root`);
		return undefined;
	}
	return found;
};

/** Pages served from disk. The URL may name any host, because no request for it ever leaves this computer. */
const readRoutes = (ctx: Context, value: unknown): Record<string, string> => {
	const routes: Record<string, string> = {};
	if (value === undefined) {
		return routes;
	}
	if (!isRecord(value)) {
		ctx.add("playwright.routes", typeMessage("a map", value));
		return routes;
	}
	for (const [url, file] of Object.entries(value)) {
		const pathText = joinPath("playwright.routes", url);
		const protocol = URL.canParse(url) ? new URL(url).protocol : "";
		if (protocol !== "http:" && protocol !== "https:") {
			ctx.add(pathText, "must be an http or https URL");
			continue;
		}
		const found = readProjectPath(ctx, file, pathText);
		if (found !== undefined) {
			routes[new URL(url).href] = found;
		}
	}
	return routes;
};

/** SPEC 3.3: `playwright`, required for the playwright driver and only for it. */
export const validatePlaywright = (ctx: Context, raw: unknown): PlaywrightConfig | undefined => {
	if (raw === undefined) {
		if (ctx.driver === "playwright") {
			ctx.add("playwright", "is required");
		}
		return undefined;
	}
	if (ctx.driver !== undefined && ctx.driver !== "playwright") {
		ctx.add("playwright", 'only for driver "playwright"');
	}
	if (!isRecord(raw)) {
		ctx.add("playwright", typeMessage("a map", raw));
		return undefined;
	}
	ctx.read.checkAllowedKeys(raw, "playwright", ["baseUrl", "extension", "routes"]);
	const extension = raw.extension === undefined ? undefined : readProjectPath(ctx, raw.extension, "playwright.extension");
	const baseUrl = readPlaywrightBaseUrl(ctx, raw.baseUrl, raw.extension === undefined);
	const routes = readRoutes(ctx, raw.routes);
	if (baseUrl === undefined && extension === undefined) {
		return undefined;
	}
	return {
		...(baseUrl === undefined ? {} : { baseUrl }),
		...(extension === undefined ? {} : { extension }),
		routes,
	};
};

/** SPEC 3.3: `maestro`, required for the maestro driver and only for it. */
export const validateMaestro = (ctx: Context, raw: unknown): MaestroConfig | undefined => {
	if (raw === undefined) {
		if (ctx.driver === "maestro") {
			ctx.add("maestro", "is required");
		}
		return undefined;
	}
	if (ctx.driver !== undefined && ctx.driver !== "maestro") {
		ctx.add("maestro", 'only for driver "maestro"');
	}
	if (!isRecord(raw)) {
		ctx.add("maestro", typeMessage("a map", raw));
		return undefined;
	}
	ctx.read.checkAllowedKeys(raw, "maestro", ["appFile", "build"]);
	const appFile = ctx.read.readString(raw.appFile, "maestro.appFile", { required: true });
	if (appFile !== undefined && !isInside(ctx.root, appFile, false)) {
		ctx.add("maestro.appFile", `"${appFile}" must be a folder inside the project root`);
	}
	const build = raw.build === undefined ? undefined : ctx.read.readString(raw.build, "maestro.build");
	return appFile === undefined ? undefined : { appFile, ...(build === undefined ? {} : { build }) };
};

/** Settings are camelCase, `demo.apiKey`, and a count such as `maxInputTokens` is no secret. */
const SECRET_SETTING = /secret|password|passwd|token$|private_?key|api_?key|credential/iu;

/** A setting may not carry a secret, and a URL in it must be local: the extension host's requests cannot be intercepted. */
const checkSettings = (ctx: Context, settings: Record<string, unknown>): void => {
	for (const [name, value] of Object.entries(settings)) {
		if (typeof value !== "string" || value === "") {
			continue;
		}
		if (SECRET_SETTING.test(name)) {
			ctx.add(`vscode.settings.${name}`, `"${name}" looks like a secret; keep secrets out of capture.yaml`);
		}
		const host = urlHost(value);
		if (host !== null) {
			ctx.add(`vscode.settings.${name}`, `"${host}" is not a local address`);
		}
	}
};

/** SPEC 3.3: `vscode`, required for the vscode driver and only for it. */
export const validateVscode = (ctx: Context, raw: unknown): VscodeConfig | undefined => {
	if (raw === undefined) {
		if (ctx.driver === "vscode") {
			ctx.add("vscode", "is required");
		}
		return undefined;
	}
	if (ctx.driver !== undefined && ctx.driver !== "vscode") {
		ctx.add("vscode", 'only for driver "vscode"');
	}
	if (!isRecord(raw)) {
		ctx.add("vscode", typeMessage("a map", raw));
		return undefined;
	}
	ctx.read.checkAllowedKeys(raw, "vscode", ["executable", "extension", "settings", "setup", "workspace"]);
	const executable = ctx.read.readString(raw.executable, "vscode.executable");
	const extension = readProjectPath(ctx, raw.extension, "vscode.extension", true);
	if (raw.extension === undefined) {
		ctx.add("vscode.extension", "is required");
	}
	const setup = ctx.read.readString(raw.setup, "vscode.setup");
	const workspace = raw.workspace === undefined ? undefined : readProjectPath(ctx, raw.workspace, "vscode.workspace");
	let settings: Record<string, unknown> = {};
	if (raw.settings !== undefined) {
		if (isRecord(raw.settings)) {
			({ settings } = raw as { settings: Record<string, unknown> });
			checkSettings(ctx, settings);
		} else {
			ctx.add("vscode.settings", typeMessage("a map", raw.settings));
		}
	}
	if (extension === undefined) {
		return undefined;
	}
	return {
		...(executable === undefined ? {} : { executable }),
		extension,
		settings,
		...(setup === undefined ? {} : { setup }),
		...(workspace === undefined ? {} : { workspace }),
	};
};
