/**
 * capture.yaml: the types, the constants, the loader and the validation (SPEC section 3). The sections under
 * `sections/` each own one block of the file; `validate.ts` puts them together.
 */
export * from "./constants.ts";
export { loadConfig, parseYamlText } from "./load.ts";
export { formatProblems } from "./messages.ts";
export { checkOutputSafety, realPathOfNearest } from "./output-safety.ts";
export { parseKey } from "./rules.ts";
export { captureSchema } from "./schema.ts";
export type * from "./types.ts";
export { validateCapture as validateConfig } from "./validate.ts";
