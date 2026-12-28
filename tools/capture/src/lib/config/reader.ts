import { NAME_PATTERN, SECRET_PATTERN } from "./constants.ts";
import type { AddProblem } from "./messages.ts";
import { isRecord, joinPath, nameMessage, rangeMessage, typeMessage, unknownKeyMessage } from "./messages.ts";
import { urlHost } from "./rules.ts";

export type StringOptions = { name?: boolean; nonEmpty?: boolean; required?: boolean; requiredMessage?: string };
export type WholeOptions = { even?: boolean; max?: number; min?: number; required?: boolean };
export type RangeOptions = { max?: number; min?: number };
export type EnvOptions = { allowNull: boolean; urls?: boolean };

export type Reader = {
	/** E-name, E-key and the CAPTURE_ and secret rules that apply to every name in `env` or `defines`. */
	checkEnvName: (key: string, keyPath: string) => void;
	checkAllowedKeys: (value: Record<string, unknown>, base: string, allowed: readonly string[]) => void;
	readBoolean: (value: unknown, pathText: string) => boolean | undefined;
	readEnvMap: (value: unknown, pathText: string, options: EnvOptions) => Record<string, null | string> | undefined;
	readNumber: (value: unknown, pathText: string, options?: RangeOptions) => number | undefined;
	readString: (value: unknown, pathText: string, options?: StringOptions) => string | undefined;
	readStringList: (value: unknown, pathText: string, options?: { nonEmpty?: boolean }) => string[] | undefined;
	readWhole: (value: unknown, pathText: string, options?: WholeOptions) => number | undefined;
};

/** Typed readers that record every problem through `add` and return `undefined` for a value that is not usable. */
export const createReader = (add: AddProblem): Reader => {
	const readString = (value: unknown, pathText: string, options: StringOptions = {}): string | undefined => {
		if (value === undefined) {
			if (options.required) {
				add(pathText, options.requiredMessage ?? "is required");
			}
			return undefined;
		}
		if (typeof value !== "string") {
			add(pathText, typeMessage("a string", value));
			return undefined;
		}
		if (options.nonEmpty !== false && value.length === 0) {
			add(pathText, "must not be empty");
			return undefined;
		}
		if (options.name && !NAME_PATTERN.test(value)) {
			add(pathText, nameMessage(value));
			return undefined;
		}
		return value;
	};

	const readNumber = (value: unknown, pathText: string, options: RangeOptions = {}): number | undefined => {
		if (typeof value !== "number" || !Number.isFinite(value)) {
			add(pathText, typeMessage("a number", value));
			return undefined;
		}
		if (outOfRange(value, options)) {
			add(pathText, rangeMessage(options.min ?? value, options.max ?? value, value));
			return undefined;
		}
		return value;
	};

	const readWhole = (value: unknown, pathText: string, options: WholeOptions = {}): number | undefined => {
		if (value === undefined) {
			if (options.required) {
				add(pathText, "is required");
			}
			return undefined;
		}
		if (typeof value !== "number" || !Number.isInteger(value)) {
			add(pathText, typeMessage("a whole number", value));
			return undefined;
		}
		if (options.even && value % 2 !== 0) {
			add(pathText, `must be even, got ${value}`);
			return undefined;
		}
		if (outOfRange(value, options)) {
			add(pathText, rangeMessage(options.min ?? value, options.max ?? value, value));
			return undefined;
		}
		return value;
	};

	const readBoolean = (value: unknown, pathText: string): boolean | undefined => {
		if (typeof value !== "boolean") {
			add(pathText, typeMessage("true or false", value));
			return undefined;
		}
		return value;
	};

	const readStringList = (value: unknown, pathText: string, options: { nonEmpty?: boolean } = {}): string[] | undefined => {
		if (!Array.isArray(value)) {
			add(pathText, typeMessage("a list", value));
			return undefined;
		}
		if (options.nonEmpty && value.length === 0) {
			add(pathText, "must not be empty");
			return undefined;
		}
		const result: string[] = [];
		let ok = true;
		value.forEach((item, index) => {
			if (typeof item === "string") {
				result.push(item);
			} else {
				add(joinPath(pathText, index), typeMessage("a string", item));
				ok = false;
			}
		});
		return ok ? result : undefined;
	};

	const checkEnvName = (key: string, keyPath: string): void => {
		if (key.startsWith("CAPTURE_")) {
			add(keyPath, `"${key}" is set by the tool`);
		}
		if (SECRET_PATTERN.test(key)) {
			add(keyPath, `"${key}" looks like a secret; keep secrets out of capture.yaml`);
		}
	};

	const readEnvEntry = (key: string, item: unknown, keyPath: string, options: EnvOptions): null | string | undefined => {
		if (item === null && options.allowNull) {
			return null;
		}
		if (typeof item !== "string") {
			add(keyPath, typeMessage("a string", item));
			return undefined;
		}
		const host = options.urls ? urlHost(item) : null;
		if (host !== null) {
			add(keyPath, `"${key}" points to ${host}; demo data must come from this computer`);
		}
		return item;
	};

	const readEnvMap = (value: unknown, pathText: string, options: EnvOptions): Record<string, null | string> | undefined => {
		if (!isRecord(value)) {
			add(pathText, typeMessage("a map", value));
			return undefined;
		}
		const result: Record<string, null | string> = {};
		for (const [key, item] of Object.entries(value)) {
			const keyPath = joinPath(pathText, key);
			checkEnvName(key, keyPath);
			const entry = readEnvEntry(key, item, keyPath, options);
			if (entry !== undefined) {
				result[key] = entry;
			}
		}
		return result;
	};

	const checkAllowedKeys = (value: Record<string, unknown>, base: string, allowed: readonly string[]): void => {
		for (const key of Object.keys(value)) {
			if (!allowed.includes(key)) {
				add(joinPath(base, key), unknownKeyMessage(key, allowed));
			}
		}
	};

	return {
		checkAllowedKeys,
		checkEnvName,
		readBoolean,
		readEnvMap,
		readNumber,
		readString,
		readStringList,
		readWhole,
	};
};

const outOfRange = (value: number, options: RangeOptions): boolean =>
	options.min !== undefined && options.max !== undefined && (value < options.min || value > options.max);
