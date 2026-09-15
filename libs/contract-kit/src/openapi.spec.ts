import { describe, expect, it } from "vitest";
import {
	MUTATION_RESULT_RESPONSE_EXTENSION,
	MUTATION_RESULT_RESPONSE_KIND,
	NAMED_RESPONSE_SCHEMA_EXTENSION,
	withBearerAuthSpec,
	withMutationResultSpec,
	withResponseSchemaSpec,
} from "./openapi";

const applySpec = (spec: typeof withBearerAuthSpec) => (typeof spec === "function" ? spec({ responses: {} }) : spec);

describe("OpenAPI operation helpers", () => {
	it("adds bearer authentication without discarding operation metadata", () => {
		expect(applySpec(withBearerAuthSpec)).toMatchObject({ responses: {}, security: [{ bearerAuth: [] }] });
	});

	it("marks mutation-result responses with the stable extension protocol", () => {
		expect(applySpec(withMutationResultSpec)).toMatchObject({
			[MUTATION_RESULT_RESPONSE_EXTENSION]: MUTATION_RESULT_RESPONSE_KIND,
		});
	});

	it("associates a response with a named component", () => {
		expect(applySpec(withResponseSchemaSpec("Todo"))).toMatchObject({
			[NAMED_RESPONSE_SCHEMA_EXTENSION]: "Todo",
		});
	});
});
