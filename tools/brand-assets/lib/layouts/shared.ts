/** What the built-in layouts share: reading a layout's `data`, and resolving token names against the card's brand. */
import type { z } from "zod";
import type { LayoutBrand } from "../kit.ts";

/** Validates a card's `data` against a layout's schema; a mistake names the layout and every field at fault. */
export const parseData = <T extends z.ZodType>(layout: string, schema: T, data: unknown): z.infer<T> => {
	const parsed = schema.safeParse(data);
	if (!parsed.success) {
		const lines = parsed.error.issues.map((issue) => `  - ${issue.path.join(".") || "(data)"}: ${issue.message}`);
		throw new Error(`The ${layout} layout's data is not valid:\n${lines.join("\n")}`);
	}
	return parsed.data;
};

/** Escapes text for HTML. The built-in layouts draw `data` strings as plain text. */
export const escapeHtml = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** A length in CSS pixels scaled by `k`, rounded to two decimals so it stays short. */
export const px = (value: number, k: number): string => `${Math.round(value * k * 100) / 100}px`;

/** A colour token of the card's theme. `field` names the `data` key, so a missing token fails naming it. */
export const colorToken = (brand: LayoutBrand, field: string, token: string): string => {
	const value = brand.colors[token];
	if (value === undefined) {
		throw new Error(`data.${field}: no colour token "${token}" in this theme. Known: ${Object.keys(brand.colors).join(", ")}.`);
	}
	return value;
};

/** The family of a font token. `field` names the `data` key, so a missing token fails naming it. */
export const fontToken = (brand: LayoutBrand, field: string, token: string): string => {
	const font = brand.fonts[token];
	if (!font) {
		throw new Error(`data.${field}: no font token "${token}". Known: ${Object.keys(brand.fonts).join(", ")}.`);
	}
	return font.family;
};
