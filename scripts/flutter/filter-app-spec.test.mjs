import assert from "node:assert/strict";
import { test } from "node:test";
import { filterAppSpec } from "./filter-app-spec.mjs";

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });

const fixture = () => ({
	components: {
		schemas: {
			Only: { properties: { link: ref("Shared") }, type: "object" },
			Shared: { type: "string" },
			Unused: { type: "number" },
			Visible: { properties: { id: { type: "string" } }, type: "object" },
			WebOnly: { properties: { nested: ref("Only") }, type: "object" },
		},
	},
	paths: {
		"/items": {
			get: { responses: { 200: { content: { "application/json": { schema: ref("Visible") } } } }, tags: ["Items"] },
			post: { responses: { 200: { description: "ok" } }, tags: ["Web", "Items"] },
		},
		"/web": {
			post: { responses: { 200: { content: { "application/json": { schema: ref("WebOnly") } } } }, tags: ["Web"] },
		},
		"/web-only": {
			get: { responses: { 200: { description: "ok" } }, tags: ["Web"] },
		},
	},
});

test("drops operations tagged Web and removes their paths when nothing else remains", () => {
	const spec = filterAppSpec(fixture());
	assert.deepEqual(Object.keys(spec.paths).sort(), ["/items"]);
	assert.deepEqual(Object.keys(spec.paths["/items"]), ["get"]);
});

test("keeps schemas used by remaining operations and schemas nothing referenced", () => {
	const names = Object.keys(filterAppSpec(fixture()).components.schemas).sort();
	assert.deepEqual(names, ["Unused", "Visible"]);
});

test("does not mutate the input document", () => {
	const input = fixture();
	filterAppSpec(input);
	assert.deepEqual(input, fixture());
});

test("honours a custom excluded tag", () => {
	const spec = filterAppSpec(fixture(), { excludedTag: "Items" });
	assert.deepEqual(Object.keys(spec.paths).sort(), ["/web", "/web-only"]);
});
