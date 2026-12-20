/**
 * Where a Flutter app's OpenAPI documents come from: the default URLs, the spec names in `swagger_parser.yaml` and the `--url`
 * overrides.
 *
 * Used by: `sync-api-schema.mjs`.
 */
/** Where each named spec is fetched from when no `--url` overrides it. `openapi` is the single-spec layout. */
export const DEFAULT_SPEC_URLS = {
	iam: "http://localhost:33001/openapi.json",
	openapi: "http://localhost:33002/openapi.json",
	todo: "http://localhost:33002/openapi.json",
};

const NAMED_URL = /^(?<name>[a-z][a-z0-9_]*)=(?<url>.+)$/u;
const SCHEMA_PATH = /schema_path:\s*['"]?schemes\/(?<name>[a-z][a-z0-9_]*)\.json/gu;

/** The spec names an app's swagger_parser.yaml reads (`schemes/<name>.json`), or `openapi` when it names none. */
export const specNames = (swaggerParserYaml = "") => {
	const names = [...swaggerParserYaml.matchAll(SCHEMA_PATH)].map((match) => match[1]);
	return names.length > 0 ? [...new Set(names)] : ["openapi"];
};

/**
 * Pairs each spec name with its URL. `--url <name>=<url>` overrides one spec; a bare `--url <url>` is accepted only when
 * the app reads a single spec.
 */
export const resolveSpecUrls = (names, urlArgs = []) => {
	const urls = Object.fromEntries(names.map((name) => [name, DEFAULT_SPEC_URLS[name]]));
	for (const arg of urlArgs) {
		const named = NAMED_URL.exec(arg);
		if (named) {
			if (!names.includes(named[1])) {
				throw new Error(`--url ${arg}: this app reads no spec named "${named[1]}" (it reads ${names.join(", ")}).`);
			}
			urls[named[1]] = named[2];
		} else if (names.length === 1) {
			urls[names[0]] = arg;
		} else {
			throw new Error(`--url ${arg}: this app reads several specs; use --url <name>=<url> (${names.join(", ")}).`);
		}
	}
	const missing = names.filter((name) => !urls[name]);
	if (missing.length > 0) {
		throw new Error(`No default URL for ${missing.join(", ")}; pass --url <name>=<url>.`);
	}
	return names.map((name) => ({ name, url: urls[name] }));
};
