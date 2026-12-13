import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_SPEC_URLS, resolveSpecUrls, specNames } from "./lib/api-specs.mjs";

const SEVERAL_SPECS = /several specs/u;
const NO_SPEC_NAMED = /no spec named "billing"/u;
const NO_DEFAULT_URL = /No default URL for billing/u;

const MULTI_YAML = `swagger_parser:
  inputs:
    iam:
      schema_path: schemes/iam.json
    todo:
      schema_path: "schemes/todo.json"
`;

test("reads the spec names from swagger_parser.yaml, or falls back to the single openapi spec", () => {
	assert.deepEqual(specNames(MULTI_YAML), ["iam", "todo"]);
	assert.deepEqual(specNames("swagger_parser:\n  schema_path: schemes/openapi.json\n"), ["openapi"]);
	assert.deepEqual(specNames(""), ["openapi"]);
});

test("uses the default URL for each spec", () => {
	assert.deepEqual(resolveSpecUrls(["iam", "todo"]), [
		{ name: "iam", url: DEFAULT_SPEC_URLS.iam },
		{ name: "todo", url: DEFAULT_SPEC_URLS.todo },
	]);
});

test("overrides one spec with --url <name>=<url>", () => {
	const specs = resolveSpecUrls(["iam", "todo"], ["iam=http://staging/openapi.json"]);

	assert.deepEqual(specs, [
		{ name: "iam", url: "http://staging/openapi.json" },
		{ name: "todo", url: DEFAULT_SPEC_URLS.todo },
	]);
});

test("takes a bare --url only when the app reads one spec", () => {
	assert.deepEqual(resolveSpecUrls(["openapi"], ["http://x/openapi.json"]), [{ name: "openapi", url: "http://x/openapi.json" }]);
	assert.throws(() => resolveSpecUrls(["iam", "todo"], ["http://x/openapi.json"]), SEVERAL_SPECS);
});

test("refuses a --url for a spec the app does not read, and a spec with no URL", () => {
	assert.throws(() => resolveSpecUrls(["iam"], ["billing=http://x"]), NO_SPEC_NAMED);
	assert.throws(() => resolveSpecUrls(["billing"]), NO_DEFAULT_URL);
});
