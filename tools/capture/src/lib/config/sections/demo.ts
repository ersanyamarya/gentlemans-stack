import os from "node:os";
import path from "node:path";
import { DEMO_KEYS, DEMO_METHODS } from "../constants.ts";
import type { Context } from "../context.ts";
import { enumMessage, isRecord, joinPath, typeMessage } from "../messages.ts";
import { isInside, urlHost } from "../rules.ts";
import type { DemoConfig, DemoMethod, ServiceConfig } from "../types.ts";
import { validateService } from "./services.ts";

const DEMO_DEFINES_ONLY_FOR = `only for driver "flutter"; use demo.env`;

const readMethod = (ctx: Context, value: unknown): DemoMethod | undefined => {
	if (value === undefined) {
		ctx.add("demo.method", "is required");
		return undefined;
	}
	if (typeof value !== "string") {
		ctx.add("demo.method", typeMessage("a string", value));
		return undefined;
	}
	if (!(DEMO_METHODS as readonly string[]).includes(value)) {
		ctx.add("demo.method", enumMessage(DEMO_METHODS, value));
		return undefined;
	}
	return value as DemoMethod;
};

/** `demo.defines` (Flutter only). `DEMO` is fixed to "true" by the tool. */
const readDefines = (ctx: Context, value: unknown): Record<string, string> => {
	if (value === undefined) {
		return {};
	}
	if (ctx.driver !== undefined && ctx.driver !== "flutter") {
		ctx.add("demo.defines", DEMO_DEFINES_ONLY_FOR);
	}
	if (!isRecord(value)) {
		ctx.add("demo.defines", typeMessage("a map", value));
		return {};
	}
	const result: Record<string, string> = {};
	for (const [key, item] of Object.entries(value)) {
		const keyPath = joinPath("demo.defines", key);
		ctx.read.checkEnvName(key, keyPath);
		if (typeof item !== "string") {
			ctx.add(keyPath, typeMessage("a string", item));
			continue;
		}
		if (key === "DEMO" && item !== "true") {
			ctx.add(keyPath, 'DEMO must be "true"');
		}
		const host = urlHost(item);
		if (host !== null) {
			ctx.add(keyPath, `"${key}" points to ${host}; demo data must come from this computer`);
		}
		result[key] = item;
	}
	return result;
};

/** `demo.env` can not point at the user's own home folder. */
const checkHome = (ctx: Context, env: Record<string, null | string>): void => {
	const home = env.HOME;
	if (typeof home === "string" && path.resolve(home) === path.resolve(os.homedir())) {
		ctx.add("demo.env.HOME", "HOME is your own home folder; use a made-up one");
	}
};

/** SPEC 3.5: `wipesAppData` may be true only for a driver whose app has a sandbox of its own. */
const readWipes = (ctx: Context, value: unknown): boolean | undefined => {
	if (value === undefined) {
		ctx.add("demo.wipesAppData", "is required: true when the demo build clears the app's saved data");
		return undefined;
	}
	const wipes = ctx.read.readBoolean(value, "demo.wipesAppData");
	const { driver } = ctx;
	if (wipes === true && driver !== undefined && driver !== "flutter" && driver !== "maestro") {
		ctx.add("demo.wipesAppData", `only an app in its own sandbox may be wiped; driver "${driver}" must use a folder of its own`);
		return undefined;
	}
	return wipes;
};

const readServices = (ctx: Context, value: unknown): ServiceConfig[] => {
	if (value === undefined) {
		return [];
	}
	if (!Array.isArray(value)) {
		ctx.add("demo.services", typeMessage("a list", value));
		return [];
	}
	const services: ServiceConfig[] = [];
	value.forEach((item, index) => {
		const service = validateService(ctx, item, joinPath("demo.services", index));
		if (service !== undefined) {
			services.push(service);
		}
	});
	return services;
};

/** `demo.seed` is a script for the browser. */
const readSeed = (ctx: Context, value: unknown): string | undefined => {
	if (value === undefined) {
		return undefined;
	}
	if (ctx.driver !== undefined && ctx.driver !== "playwright") {
		ctx.add("demo.seed", 'only for driver "playwright"');
	}
	const seed = ctx.read.readString(value, "demo.seed");
	if (seed !== undefined && !isInside(ctx.root, seed, false)) {
		ctx.add("demo.seed", `"${seed}" must be inside the project root`);
		return undefined;
	}
	return seed;
};

/** SPEC 3.5: the demo block. Returns undefined when a required key is missing or wrong. */
export const validateDemo = (ctx: Context, raw: unknown): DemoConfig | undefined => {
	if (raw === undefined) {
		ctx.add("demo", "is required: say where the made-up data comes from (storage, backend or fakes)");
		return undefined;
	}
	if (!isRecord(raw)) {
		ctx.add("demo", typeMessage("a map", raw));
		return undefined;
	}
	ctx.read.checkAllowedKeys(raw, "demo", DEMO_KEYS);
	const method = readMethod(ctx, raw.method);
	const appId = readAppId(ctx, raw.appId);
	const defines = readDefines(ctx, raw.defines);
	const env = raw.env === undefined ? {} : ctx.read.readEnvMap(raw.env, "demo.env", { allowNull: true, urls: true });
	if (env !== undefined) {
		checkHome(ctx, env);
	}
	const wipesAppData = readWipes(ctx, raw.wipesAppData);
	const services = readServices(ctx, raw.services);
	const seed = readSeed(ctx, raw.seed);
	if (method === "backend" && services.length === 0) {
		ctx.add("demo.services", 'method "backend" needs at least one service');
	}
	if (method === undefined || wipesAppData === undefined || env === undefined) {
		return undefined;
	}
	return {
		defines,
		env,
		method,
		...(seed === undefined ? {} : { seed }),
		services,
		wipesAppData,
		...(appId === undefined ? {} : { appId }),
	};
};

/** `demo.appId` is required for maestro, which installs and drives the app by its ID. */
const readAppId = (ctx: Context, value: unknown): string | undefined => {
	if (value !== undefined) {
		return ctx.read.readString(value, "demo.appId");
	}
	if (ctx.driver === "maestro") {
		ctx.add("demo.appId", 'is required for driver "maestro"');
	}
	return undefined;
};
