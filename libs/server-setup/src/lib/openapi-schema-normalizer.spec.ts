import {
	MUTATION_RESULT_RESPONSE_EXTENSION,
	MUTATION_RESULT_RESPONSE_KIND,
	NAMED_RESPONSE_SCHEMA_EXTENSION,
	type OperationSpec,
	withMutationResultSpec,
	withResponseSchemaSpec,
} from "@gentlemans-stack/contract-kit/openapi";
import { describe, expect, it } from "vitest";
import { normalizeOpenApiSchemas } from "./openapi-schema-normalizer";

const createOperation = () => ({
	responses: {
		"200": {
			content: {
				"application/json": {
					schema: {
						properties: { value: { type: "string" } },
						required: ["value"],
						type: "object",
					},
				},
			},
			description: "OK",
		},
	},
});

type OperationObject = Parameters<Extract<OperationSpec, (...arguments_: never[]) => unknown>>[0];
type TestOperation = ReturnType<typeof createOperation> & Record<string, unknown>;

const applySpec = (spec: OperationSpec): TestOperation => {
	const operation = createOperation();
	return (typeof spec === "function" ? spec(operation as OperationObject) : spec) as TestOperation;
};

describe("normalizeOpenApiSchemas", () => {
	it("uses a named-response extension to replace the generated response schema", () => {
		const operation = applySpec(withResponseSchemaSpec("Todo"));
		const spec = {
			components: {
				schemas: {
					Todo: {
						properties: { id: { type: "string" } },
						required: ["id"],
						type: "object",
					},
				},
			},
			paths: { "/todos": { get: operation } },
		};

		expect(operation).toHaveProperty(NAMED_RESPONSE_SCHEMA_EXTENSION, "Todo");
		expect(normalizeOpenApiSchemas(spec).paths["/todos"].get.responses["200"].content["application/json"].schema).toEqual({
			$ref: "#/components/schemas/Todo",
		});
	});

	it("uses a mutation-result extension to replace the generated response schema", () => {
		const operation = applySpec(withMutationResultSpec);
		const spec = {
			components: {
				schemas: {
					MutationResult: {
						properties: { affectedCount: { type: "number" } },
						required: ["affectedCount"],
						type: "object",
					},
				},
			},
			paths: { "/todos": { post: operation } },
		};

		expect(operation).toHaveProperty(MUTATION_RESULT_RESPONSE_EXTENSION, MUTATION_RESULT_RESPONSE_KIND);
		expect(normalizeOpenApiSchemas(spec).paths["/todos"].post.responses["200"].content["application/json"].schema).toEqual({
			$ref: "#/components/schemas/MutationResult",
		});
	});
});
