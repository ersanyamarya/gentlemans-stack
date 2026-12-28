import type { AddProblem } from "./messages.ts";
import type { Reader } from "./reader.ts";
import type { Driver, PlaywrightConfig } from "./types.ts";

/** What every section of capture.yaml validation needs: where to report, how to read, and the chosen driver. */
export type Context = {
	add: AddProblem;
	driver: Driver | undefined;
	/** Set once the `playwright` block is read; `open` depends on it. */
	playwright?: PlaywrightConfig;
	read: Reader;
	root: string;
};
