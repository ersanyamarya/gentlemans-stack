import path from "node:path";
import { KEY_NAMES, LOCAL_HOSTS, MODIFIERS, URL_PROTOCOLS } from "./constants.ts";
import type { Modifier } from "./types.ts";

/** True when `candidate` (relative to `root`, or absolute) is inside `root`; `allowRoot` also accepts `root` itself. */
export const isInside = (root: string, candidate: string, allowRoot: boolean): boolean => {
	const absoluteRoot = path.resolve(root);
	const absolute = path.resolve(absoluteRoot, candidate);
	const relative = path.relative(absoluteRoot, absolute);
	if (relative === "") {
		return allowRoot;
	}
	return !(relative.startsWith("..") || path.isAbsolute(relative));
};

/**
 * The host of a web URL that is not on this computer (SPEC 8.2), or null for a local or non-URL value.
 * Only http, https, ws and wss count as URLs.
 */
export const urlHost = (value: string): string | null => {
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		return null;
	}
	if (!URL_PROTOCOLS.has(url.protocol)) {
		return null;
	}
	const host = url.hostname.toLowerCase();
	if (LOCAL_HOSTS.has(host) || host.endsWith(".localhost")) {
		return null;
	}
	return url.hostname;
};

/** Parses `cmd-shift-p`, `escape`, `7`, `f12` into its modifiers and key. Null when the key is not one the SPEC lists. */
export const parseKey = (value: string): { key: string; modifiers: Modifier[] } | null => {
	const parts = value.split("-");
	const modifiers: Modifier[] = [];
	let index = 0;
	while (index < parts.length - 1 && MODIFIERS.includes(parts[index] as Modifier)) {
		const modifier = parts[index] as Modifier;
		if (modifiers.includes(modifier)) {
			return null;
		}
		modifiers.push(modifier);
		index += 1;
	}
	const key = parts.slice(index).join("-");
	return isKnownKey(key) ? { key, modifiers } : null;
};

/** A named key, or one printable ASCII character other than the minus sign (which is named `minus`). */
const isKnownKey = (key: string): boolean => {
	if ((KEY_NAMES as readonly string[]).includes(key)) {
		return true;
	}
	if (key.length !== 1 || key === "-") {
		return false;
	}
	const code = key.charCodeAt(0);
	return code >= 0x20 && code <= 0x7e;
};

/**
 * What is wrong with an `open` value for Flutter or Playwright, or undefined. A browser may also open a URL listed in
 * `playwright.routes`, and with `playwright.extension` the name of an extension page.
 */
export const openProblem = (
	open: string,
	playwright?: { extension?: string; routes: Record<string, string> }
): string | undefined => {
	if (URL.canParse(open)) {
		const listed = playwright !== undefined && Object.hasOwn(playwright.routes, new URL(open).href);
		return listed ? undefined : 'must start with "/", or be a URL listed in playwright.routes';
	}
	return open.startsWith("/") || playwright?.extension !== undefined ? undefined : 'must start with "/"';
};
