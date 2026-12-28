import type { Theme } from "../config/index.ts";
import { parseKey } from "../config/rules.ts";
import type { JourneyJob, PlanStep, ShotJob } from "../protocol.ts";

/** Pictures and videos are drawn at twice the font size, so that text is sharp. */
export const VHS_SCALE = 2;
/** The script, picture and video have fixed names in the job's folder, so no path has to be quoted in the tape. */
export const SCRIPT_FILE = "run.sh";
export const PICTURE_FILE = "shot.png";
export const VIDEO_FILE = "video.mp4";

/** SPEC 5.1: background, foreground, then ANSI 0 to 15. */
const THEME_COLOURS: Record<Theme, readonly string[]> = {
	dark: "0d1117 e6edf3 484f58 ff7b72 3fb950 d29922 58a6ff bc8cff 39c5cf b1bac4 6e7681 ffa198 56d364 e3b341 79c0ff d2a8ff 56d4dd ffffff".split(
		" "
	),
	light:
		"ffffff 1f2328 24292f cf222e 116329 4d2d00 0969da 8250df 1b7c83 6e7781 57606a a40e26 1a7f37 633c01 218bff a475f9 3192aa 8c959f".split(
			" "
		),
};
const ANSI_NAMES = [
	"black",
	"red",
	"green",
	"yellow",
	"blue",
	"magenta",
	"cyan",
	"white",
	"brightBlack",
	"brightRed",
	"brightGreen",
	"brightYellow",
	"brightBlue",
	"brightMagenta",
	"brightCyan",
	"brightWhite",
];
const KEY_COMMANDS: Readonly<Record<string, string>> = {
	backspace: "Backspace",
	delete: "Delete",
	down: "Down",
	enter: "Enter",
	escape: "Escape",
	left: "Left",
	pagedown: "PageDown",
	pageup: "PageUp",
	right: "Right",
	space: "Space",
	tab: "Tab",
	up: "Up",
};
const QUOTES = ['"', "'", "`"];
/** Time for the program to read a key before the next one arrives. */
const KEY_GAP = "Sleep 100ms";
/** The recorder is behind the screen: without this the last change can be missing from a video. */
const TAIL = "Sleep 500ms";
const REGEX_SPECIAL = /[\\^$.*+?()[\]{}|]/gu;
const LINE_BREAKS = /\r\n|\r|\n/u;

const themeOf = (theme: Theme): string => {
	const [background = "", foreground = "", ...ansi] = THEME_COLOURS[theme].map((colour) => `#${colour}`);
	const colours = Object.fromEntries(ANSI_NAMES.map((name, index) => [name, ansi[index]]));
	return JSON.stringify({ background, cursor: foreground, foreground, selection: ansi[8], ...colours });
};

/** The quote character that reaches furthest into the text, and how far. */
const longestSpan = (text: string): { end: number; quote: string } => {
	const spans = QUOTES.map((quote) => {
		const end = text.indexOf(quote);
		return { end: end === -1 ? text.length : end, quote };
	});
	return spans.reduce((best, span) => (span.end > best.end ? span : best));
};

/** VHS strings have no escapes: text that holds all three quote characters is typed in several parts. */
const quotedParts = (text: string): string[] => {
	const parts: string[] = [];
	let rest = text;
	while (rest.length > 0) {
		const { end, quote } = longestSpan(rest);
		parts.push(`${quote}${rest.slice(0, end)}${quote}`);
		rest = rest.slice(end);
	}
	return parts;
};

const typeLines = (text: string): string[] =>
	text
		.split(LINE_BREAKS)
		.flatMap((line, index) => [
			...(index === 0 ? [] : ["Enter"]),
			...line
				.split("\t")
				.flatMap((piece, column) => [...(column === 0 ? [] : ["Tab"]), ...quotedParts(piece).map((part) => `Type ${part}`)]),
		]);

/** `ctrl-shift-p` is `Ctrl+Shift+p`; a character alone is typed. */
const pressLines = (press: string): string[] => {
	const parsed = parseKey(press);
	if (parsed === null) {
		throw new Error(`unknown key "${press}"`);
	}
	const { key, modifiers } = parsed;
	const character = key === "minus" ? "-" : key;
	const named = KEY_COMMANDS[key];
	if (modifiers.length === 0) {
		return named === undefined ? typeLines(character) : [named];
	}
	const held = ["ctrl", "alt", "shift"].filter((modifier) => modifiers.some((candidate) => candidate === modifier));
	const prefix = held.map((modifier) => `${modifier.charAt(0).toUpperCase()}${modifier.slice(1)}+`).join("");
	return [`${prefix}${named ?? character}`];
};

/** A regular expression that matches the text as it is. A `/` would end it, so it is written as its code. */
export const waitPattern = (text: string): string =>
	text.replace(REGEX_SPECIAL, "\\$&").replaceAll("/", "\\x2F").replace(LINE_BREAKS, " ");

const stepLines = (step: PlanStep): string[] => {
	if ("type" in step) {
		return [...typeLines(step.type.text), KEY_GAP];
	}
	if ("press" in step) {
		return [...pressLines(step.press), KEY_GAP];
	}
	if ("wait" in step) {
		return [`Sleep ${step.wait}ms`];
	}
	if ("waitFor" in step && "text" in step.waitFor) {
		return [`Wait+Screen@${step.waitFor.timeoutMs}ms /${waitPattern(String(step.waitFor.text))}/`];
	}
	throw new Error(`a terminal cannot do the step ${JSON.stringify(step)}`);
};

export type Tape = {
	/** For each `Wait` in the tape, in order, the index of its step. */
	waits: number[];
	text: string;
};

export type TapeOptions = {
	fontSize: number;
	job: JourneyJob | ShotJob;
	size: readonly [number, number];
};

/**
 * One tape per job (SPEC 5.1). The start of the program is not filmed, and neither are the `waitFor` steps that follow
 * a journey's `open`: they are how a slow program says that it is ready.
 */
export const buildTape = ({ fontSize, job, size }: TapeOptions): Tape => {
	const [columns, rows] = size;
	const journey = job.type === "journey";
	const steps = job.steps.map((step, index) => ({ index, lines: stepLines(step), step }));
	const firstFilmed = journey ? steps.findIndex(({ step }) => !("waitFor" in step)) : 0;
	const hidden = firstFilmed === -1 ? steps : steps.slice(0, firstFilmed);
	const shown = steps.slice(hidden.length);
	const lines = [
		'Set Shell "bash"',
		`Set Columns ${columns}`,
		`Set Rows ${rows}`,
		`Set FontSize ${fontSize * VHS_SCALE}`,
		`Set Padding ${fontSize * VHS_SCALE}`,
		"Set Framerate 30",
		"Set CursorBlink false",
		`Set Theme ${themeOf(job.theme)}`,
		...(journey ? [`Output ${VIDEO_FILE}`] : ["Set TypingSpeed 10ms"]),
		"Hide",
		`Type@1ms "sh ${SCRIPT_FILE}"`,
		"Enter",
		`Sleep ${job.settleMs}ms`,
		...hidden.flatMap((step) => step.lines),
		"Show",
		...shown.flatMap((step) => step.lines),
		...(job.type === "shot" ? [`Sleep ${job.waitMs}ms`, `Screenshot ${PICTURE_FILE}`, "Sleep 200ms"] : [TAIL]),
	];
	return { text: `${lines.join("\n")}\n`, waits: steps.filter(({ step }) => "waitFor" in step).map(({ index }) => index) };
};

const shellQuote = (value: string): string => `'${value.replaceAll("'", "'\\''")}'`;

/** Runs `open` in the project folder on a clear screen, and notes a status other than 0. */
export const openScript = (root: string, open: string, statusFile: string): string =>
	[
		`cd ${shellQuote(root)} || exit 1`,
		"printf '\\033[H\\033[2J\\033[3J'",
		`sh -c ${shellQuote(open)}`,
		"status=$?",
		`[ "$status" -eq 0 ] || echo "$status" > ${shellQuote(statusFile)}`,
		"",
	].join("\n");
