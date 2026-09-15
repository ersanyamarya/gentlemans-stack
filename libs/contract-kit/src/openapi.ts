import type { OpenAPIV3_1 } from "openapi-types";

export type OperationSpec = OpenAPIV3_1.OperationObject | ((current: OpenAPIV3_1.OperationObject) => OpenAPIV3_1.OperationObject);

export const MUTATION_RESULT_RESPONSE_EXTENSION = "x-gentlemans-stack-response";
export const MUTATION_RESULT_RESPONSE_KIND = "mutation-result";
export const NAMED_RESPONSE_SCHEMA_EXTENSION = "x-gentlemans-stack-response-schema";

export const withBearerAuthSpec: OperationSpec = (current) => ({
	...current,
	security: [{ bearerAuth: [] }],
});

export const withMutationResultSpec: OperationSpec = (current) => ({
	...current,
	[MUTATION_RESULT_RESPONSE_EXTENSION]: MUTATION_RESULT_RESPONSE_KIND,
});

export const withResponseSchemaSpec =
	(componentName: string): OperationSpec =>
	(current) => ({
		...current,
		[NAMED_RESPONSE_SCHEMA_EXTENSION]: componentName,
	});
