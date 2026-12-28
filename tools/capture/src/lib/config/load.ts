import fs from "node:fs";
import path from "node:path";
import { LineCounter, parseDocument } from "yaml";
import { formatProblems } from "./messages.ts";
import { checkOutputSafety } from "./output-safety.ts";
import type { CaptureConfig, ConfigProblem } from "./types.ts";
import { validateCapture } from "./validate.ts";

/** The location the parser appends to its own message; the tool writes its own location instead. */
const PARSER_LOCATION = /\s*at line \d+, column \d+:?$/u;

/** A YAML syntax problem reads "not valid YAML at line <n>, column <n>: <parser message>" (SPEC 3.1, E-syntax). */
export const parseYamlText = (text: string): { problems: ConfigProblem[]; raw?: unknown } => {
	const lines = new LineCounter();
	const document = parseDocument(text, { lineCounter: lines, prettyErrors: false, uniqueKeys: true });
	const [first] = document.errors;
	if (first !== undefined) {
		const { col, line } = lines.linePos(first.pos[0]);
		const parserMessage = first.message.split("\n")[0]?.replace(PARSER_LOCATION, "").trim() ?? "invalid YAML";
		return {
			problems: [{ message: `not valid YAML at line ${line}, column ${col}: ${parserMessage}`, path: "" }],
		};
	}
	try {
		return { problems: [], raw: document.toJS({ maxAliasCount: 100 }) };
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		return { problems: [{ message: `not valid YAML: ${message}`, path: "" }] };
	}
};

const usageError = (message: string, problems?: ConfigProblem[]): Error =>
	Object.assign(new Error(message), problems === undefined ? { exitCode: 2 } : { exitCode: 2, problems });

/**
 * Reads and validates one capture.yaml. Every problem is listed at once in the thrown error, which has exit code 2
 * (wrong usage or an invalid file: nothing was started).
 */
export const loadConfig = (file: string, root = path.dirname(path.resolve(file)), displayFile = file): CaptureConfig => {
	const absoluteFile = path.resolve(file);
	let text: string;
	try {
		text = fs.readFileSync(absoluteFile, "utf8");
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		throw usageError(`Cannot read ${displayFile}: ${message}`);
	}
	const parsed = parseYamlText(text);
	if (parsed.problems.length > 0) {
		throw usageError(formatProblems(displayFile, parsed.problems), parsed.problems);
	}
	const result = validateCapture(parsed.raw, root);
	const problems = [...result.problems];
	if (problems.length === 0 && result.config !== null) {
		const safety = checkOutputSafety(result.config, absoluteFile, root);
		if (safety !== null) {
			problems.push({ message: safety, path: "output" });
		}
	}
	if (problems.length > 0 || result.config === null) {
		throw usageError(formatProblems(displayFile, problems), problems);
	}
	return result.config;
};
