import { THEMES } from "../constants.ts";
import type { Context } from "../context.ts";
import { enumMessage, joinPath, typeMessage, usedTwiceMessage } from "../messages.ts";
import type { Theme } from "../types.ts";

/** E-enum for one theme, and E-type when it is not a string. Returns undefined when the item is not a theme. */
const readThemeWord = (ctx: Context, item: unknown, itemPath: string): Theme | undefined => {
	if (typeof item !== "string") {
		ctx.add(itemPath, typeMessage("a string", item));
		return undefined;
	}
	if (!(THEMES as readonly string[]).includes(item)) {
		ctx.add(itemPath, enumMessage(THEMES, item));
		return undefined;
	}
	return item as Theme;
};

/** SPEC 3.2: `themes` at the top level. Default light then dark; always listed in that order. */
export const validateThemes = (ctx: Context, raw: unknown): Theme[] => {
	const all = [...THEMES];
	if (raw === undefined) {
		return all;
	}
	if (!Array.isArray(raw)) {
		ctx.add("themes", typeMessage("a list", raw));
		return all;
	}
	if (raw.length === 0) {
		ctx.add("themes", "must not be empty");
		return all;
	}
	const list: Theme[] = [];
	let ok = true;
	raw.forEach((item, index) => {
		const itemPath = joinPath("themes", index);
		const theme = readThemeWord(ctx, item, itemPath);
		if (theme === undefined) {
			ok = false;
		} else if (list.includes(theme)) {
			ctx.add(itemPath, usedTwiceMessage(theme));
			ok = false;
		} else {
			list.push(theme);
		}
	});
	return ok ? all.filter((theme) => list.includes(theme)) : all;
};

/** E-unknown for a theme that the top-level `themes` does not configure. */
export const checkConfiguredTheme = (
	ctx: Context,
	value: unknown,
	itemPath: string,
	configured: readonly Theme[]
): Theme | undefined => {
	const theme = readThemeWord(ctx, value, itemPath);
	if (theme === undefined) {
		return undefined;
	}
	if (!configured.includes(theme)) {
		ctx.add(itemPath, `"${theme}" is not in themes; use ${configured.join(", ")}`);
		return undefined;
	}
	return theme;
};

/**
 * `themes` of one screen: each entry must be configured. A theme given twice is kept once, as the SPEC does not
 * list E-unique for screens. Returns undefined when the list is not usable.
 */
export const readScreenThemes = (
	ctx: Context,
	raw: unknown,
	pathText: string,
	configured: readonly Theme[]
): Theme[] | undefined => {
	if (!Array.isArray(raw)) {
		ctx.add(pathText, typeMessage("a list", raw));
		return undefined;
	}
	if (raw.length === 0) {
		ctx.add(pathText, "must not be empty");
		return undefined;
	}
	const list: Theme[] = [];
	let ok = true;
	raw.forEach((item, index) => {
		const theme = checkConfiguredTheme(ctx, item, joinPath(pathText, index), configured);
		if (theme === undefined) {
			ok = false;
		} else if (!list.includes(theme)) {
			list.push(theme);
		}
	});
	return ok ? THEMES.filter((theme) => list.includes(theme)) : undefined;
};
