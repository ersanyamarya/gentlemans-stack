import { SERVICE_KEYS } from "../constants.ts";
import type { Context } from "../context.ts";
import { isRecord, joinPath, typeMessage } from "../messages.ts";
import { isInside, urlHost } from "../rules.ts";
import type { ServiceConfig } from "../types.ts";

const DEFAULT_SERVICE_TIMEOUT_MS = 180_000;

/** SPEC 3.5: `ready` is a map with exactly one of `log` and `url`. */
const readReady = (ctx: Context, value: unknown, readyPath: string): ServiceConfig["ready"] | undefined => {
	if (value === undefined) {
		ctx.add(readyPath, "is required");
		return undefined;
	}
	if (!isRecord(value)) {
		ctx.add(readyPath, typeMessage("a map", value));
		return undefined;
	}
	ctx.read.checkAllowedKeys(value, readyPath, ["log", "url"]);
	const hasLog = value.log !== undefined;
	const hasUrl = value.url !== undefined;
	if (hasLog === hasUrl) {
		ctx.add(readyPath, "use exactly one of log and url");
		return undefined;
	}
	if (hasLog) {
		const log = ctx.read.readString(value.log, joinPath(readyPath, "log"));
		return log === undefined ? undefined : { log };
	}
	return readReadyUrl(ctx, value.url, joinPath(readyPath, "url"));
};

const readReadyUrl = (ctx: Context, value: unknown, urlPath: string): ServiceConfig["ready"] | undefined => {
	const url = ctx.read.readString(value, urlPath);
	if (url === undefined) {
		return undefined;
	}
	if (!URL.canParse(url)) {
		ctx.add(urlPath, `must be a URL, got "${url}"`);
		return undefined;
	}
	const host = urlHost(url);
	if (host !== null) {
		ctx.add(urlPath, `"ready.url" points to ${host}; demo data must come from this computer`);
		return undefined;
	}
	return { url };
};

const readPorts = (ctx: Context, value: unknown, servicePath: string): number[] => {
	const portsPath = joinPath(servicePath, "ports");
	if (value === undefined) {
		return [];
	}
	if (!Array.isArray(value)) {
		ctx.add(portsPath, typeMessage("a list", value));
		return [];
	}
	const ports: number[] = [];
	value.forEach((item, index) => {
		const port = ctx.read.readWhole(item, joinPath(portsPath, index), { max: 65_535, min: 1 });
		if (port !== undefined) {
			ports.push(port);
		}
	});
	return ports;
};

const readServiceCwd = (ctx: Context, value: unknown, cwdPath: string): string => {
	if (value === undefined) {
		return ".";
	}
	const given = ctx.read.readString(value, cwdPath);
	if (given === undefined) {
		return ".";
	}
	if (isInside(ctx.root, given, true)) {
		return given;
	}
	ctx.add(cwdPath, `"${given}" must be a folder inside the project root`);
	return ".";
};

/** SPEC 3.5 `demo.services[]`: a background process that must be ready before the app starts. */
export const validateService = (ctx: Context, raw: unknown, servicePath: string): ServiceConfig | undefined => {
	if (!isRecord(raw)) {
		ctx.add(servicePath, typeMessage("a map", raw));
		return undefined;
	}
	ctx.read.checkAllowedKeys(raw, servicePath, SERVICE_KEYS);
	const command = ctx.read.readString(raw.command, joinPath(servicePath, "command"), { required: true });
	const args = raw.args === undefined ? undefined : ctx.read.readStringList(raw.args, joinPath(servicePath, "args"));
	const cwd = readServiceCwd(ctx, raw.cwd, joinPath(servicePath, "cwd"));
	const env =
		raw.env === undefined ? {} : ctx.read.readEnvMap(raw.env, joinPath(servicePath, "env"), { allowNull: true, urls: true });
	const ready = readReady(ctx, raw.ready, joinPath(servicePath, "ready"));
	const ports = readPorts(ctx, raw.ports, servicePath);
	const timeoutMs =
		raw.timeoutMs === undefined
			? DEFAULT_SERVICE_TIMEOUT_MS
			: ctx.read.readWhole(raw.timeoutMs, joinPath(servicePath, "timeoutMs"), { max: 7_200_000, min: 1000 });
	if (command === undefined || ready === undefined || env === undefined || timeoutMs === undefined) {
		return undefined;
	}
	return { command, cwd, env, ports, ready, timeoutMs, ...(args === undefined ? {} : { args }) };
};
