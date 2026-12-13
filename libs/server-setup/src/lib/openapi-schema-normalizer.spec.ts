import type { OperationSpec } from "@gentlemans-stack/contract-kit/openapi";
import {
	MUTATION_RESULT_RESPONSE_EXTENSION,
	MUTATION_RESULT_RESPONSE_KIND,
	NAMED_RESPONSE_SCHEMA_EXTENSION,
	withMutationResultSpec,
	withResponseSchemaSpec,
} from "@gentlemans-stack/contract-kit/openapi";
import { describe, expect, it } from "vitest";
import { createOpenApiNormalizer } from "./openapi-schema-normalizer";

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

const normalizeOpenApiSchemas = createOpenApiNormalizer();

describe("createOpenApiNormalizer", () => {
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

	it("names only the items when a named response is an array", () => {
		const operation = applySpec(withResponseSchemaSpec("Todo"));
		operation.responses["200"].content["application/json"].schema = {
			items: { properties: { value: { type: "string" } }, required: ["value"], type: "object" },
			type: "array",
		} as unknown as ReturnType<typeof createOperation>["responses"]["200"]["content"]["application/json"]["schema"];
		const spec = {
			components: {
				schemas: {
					Todo: { properties: { value: { type: "string" } }, required: ["value"], type: "object" },
				},
			},
			paths: { "/todos": { get: operation } },
		};

		expect(normalizeOpenApiSchemas(spec).paths["/todos"].get.responses["200"].content["application/json"].schema).toEqual({
			items: { $ref: "#/components/schemas/Todo" },
			type: "array",
		});
	});

	describe("config", () => {
		const objectIdSpec = () => ({
			components: {
				schemas: {
					Item: {
						properties: { _id: {}, authorId: {}, brokers: { items: {}, type: "array" }, userId: {} },
						type: "object",
					},
					MongoObjectId: { type: "string" },
				},
			},
		});

		it("treats _id and userId as scalar ObjectIds and _ids as an ObjectId array by default", () => {
			const { properties } = normalizeOpenApiSchemas(objectIdSpec()).components.schemas.Item;

			expect(properties._id).toEqual({ $ref: "#/components/schemas/MongoObjectId" });
			expect(properties.userId).toEqual({ $ref: "#/components/schemas/MongoObjectId" });
			expect(properties.authorId).toEqual({});
			expect(properties.brokers).toEqual({ items: {}, type: "array" });
		});

		it("adds the MongoObjectId component when a replaced property refers to it and the spec has none", () => {
			const spec = { components: { schemas: { Item: { properties: { userId: {} }, type: "object" } } } };

			const { schemas } = normalizeOpenApiSchemas(spec).components;

			expect(schemas.Item.properties.userId).toEqual({ $ref: "#/components/schemas/MongoObjectId" });
			expect((schemas as Record<string, unknown>).MongoObjectId).toEqual({ pattern: "^[0-9a-fA-F]{24}$", type: "string" });
		});

		it("replaces the ObjectId property names it is given", () => {
			const normalize = createOpenApiNormalizer({
				arrayObjectIdProperties: ["brokers"],
				scalarObjectIdProperties: ["_id", "authorId"],
			});
			const { properties } = normalize(objectIdSpec()).components.schemas.Item;

			expect(properties.authorId).toEqual({ $ref: "#/components/schemas/MongoObjectId" });
			expect(properties.userId).toEqual({});
			expect(properties.brokers).toEqual({ items: { $ref: "#/components/schemas/MongoObjectId" }, type: "array" });
		});

		it("overrides a component schema, such as an integer enum Zod emitted without a type", () => {
			const spec = { components: { schemas: { Qos: { enum: [0, 1, 2] } } } };
			const normalize = createOpenApiNormalizer({
				componentSchemaOverrides: { Qos: { default: 0, enum: [0, 1, 2], type: "integer" } },
			});

			expect(normalize(spec).components.schemas.Qos).toEqual({ default: 0, enum: [0, 1, 2], type: "integer" });
			expect(normalizeOpenApiSchemas({ components: { schemas: { Qos: { enum: [0, 1, 2] } } } }).components.schemas.Qos).toEqual({
				enum: [0, 1, 2],
			});
		});

		it("requires defaulted enum components on response schemas but not on Create/Update inputs", () => {
			const makeSpec = (): {
				components: { schemas: Record<string, { enum?: string[]; properties?: object; required?: string[]; type: string }> };
			} => ({
				components: {
					schemas: {
						CreateItem: { properties: { role: { $ref: "#/components/schemas/Role" } }, type: "object" },
						Item: { properties: { role: { $ref: "#/components/schemas/Role" } }, type: "object" },
						Role: { enum: ["admin", "user"], type: "string" },
					},
				},
			});
			const { schemas } = createOpenApiNormalizer({ defaultedEnumComponentNames: ["Role"] })(makeSpec()).components;

			expect(schemas.Item.required).toEqual(["role"]);
			expect(schemas.CreateItem.required).toBeUndefined();
			expect(normalizeOpenApiSchemas(makeSpec()).components.schemas.Item.required).toBeUndefined();
		});

		it("merges the configured fields into one operation's response schema in order", () => {
			const spec = {
				components: { schemas: {} },
				paths: { "/user/me": { get: createOperation() } },
			};
			const normalize = createOpenApiNormalizer({
				operationResponseSchemas: [
					{
						method: "get",
						path: "/user/me",
						schema: {
							anyOf: [{ $ref: "#/components/schemas/Me" }, { type: "null" }],
							properties: undefined,
							required: undefined,
							type: undefined,
						},
					},
				],
			});
			const { schema } = normalize(spec).paths["/user/me"].get.responses["200"].content["application/json"];

			expect(JSON.parse(JSON.stringify(schema))).toEqual({ anyOf: [{ $ref: "#/components/schemas/Me" }, { type: "null" }] });
		});

		it("leaves an unknown operation alone", () => {
			const spec = { components: { schemas: {} }, paths: { "/other": { get: createOperation() } } };
			const normalize = createOpenApiNormalizer({
				operationResponseSchemas: [{ method: "get", path: "/missing", schema: { type: "array" } }],
			});

			expect(normalize(spec).paths["/other"].get.responses["200"].content["application/json"].schema.type).toBe("object");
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
