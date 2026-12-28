import type { ConfigProblem } from "./types.ts";

export type UnknownRecord = Record<string, unknown>;

/** Records a problem at a yaml path (`journeys[0].steps[2].tap`, or "" for the whole file). */
export type AddProblem = (pathText: string, message: string) => void;

export const isRecord = (value: unknown): value is UnknownRecord =>
	typeof value === "object" && value !== null && !Array.isArray(value);

/** The name SPEC 3.1 uses in "must be <a ...>, got <type>". */
export const typeName = (value: unknown): string => {
	if (value === null) {
		return "null";
	}
	if (Array.isArray(value)) {
		return "a list";
	}
	if (typeof value === "string") {
		return "a string";
	}
	if (typeof value === "number") {
		return Number.isInteger(value) ? "a whole number" : "a number";
	}
	if (typeof value === "boolean") {
		return "true or false";
	}
	return "a map";
};

/** E-type. A string wanted but a number or boolean given also says to use quotes. */
export const typeMessage = (expected: string, value: unknown): string => {
	const quotes = expected === "a string" && (typeof value === "number" || typeof value === "boolean") ? "; put it in quotes" : "";
	return `must be ${expected}, got ${typeName(value)}${quotes}`;
};

/** E-enum */
export const enumMessage = (values: readonly (number | string)[], value: unknown): string =>
	`must be one of ${values.join(", ")}; got ${typeof value === "string" ? `"${value}"` : String(value)}`;

/** E-name */
export const nameMessage = (value: string): string => `"${value}" is not a valid name: use letters, digits, dashes and underscores`;

/** E-range */
export const rangeMessage = (min: number, max: number, value: unknown): string =>
	`must be between ${min} and ${max}, got ${String(value)}`;

export const joinPath = (base: string, key: number | string): string => {
	if (base === "") {
		return String(key);
	}
	return typeof key === "number" ? `${base}[${key}]` : `${base}.${key}`;
};

const displayPath = (pathText: string): string => (pathText === "" ? "(root)" : pathText);

/** The SPEC 3 layout: `Invalid <file>:` then one indented line per problem. */
export const formatProblems = (file: string, problems: readonly ConfigProblem[]): string =>
	[`Invalid ${file}:`, ...problems.map((problem) => `  - ${displayPath(problem.path)}: ${problem.message}`)].join("\n");

/** Message for a key the schema does not know; the allowed keys are listed sorted. */
export const unknownKeyMessage = (key: string, allowed: readonly string[]): string =>
	`unknown key "${key}"; use ${[...allowed].sort().join(", ")}`;

/** A problem in a name that several entries share, compared without case. */
export const usedTwiceMessage = (value: string): string => `"${value}" is used twice`;
