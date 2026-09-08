import type { OpenAPIV3_1 } from "openapi-types";

export type OperationSpec = OpenAPIV3_1.OperationObject | ((current: OpenAPIV3_1.OperationObject) => OpenAPIV3_1.OperationObject);

export const MUTATION_RESULT_RESPONSE_EXTENSION = "x-gentlemans-stack-response";
export const MUTATION_RESULT_RESPONSE_KIND = "mutation-result";
export const NAMED_RESPONSE_SCHEMA_EXTENSION = "x-gentlemans-stack-response-schema";

export const withBearerAuthSpec: OperationSpec = (current) => {
	current.security = [
		{
			bearerAuth: [],
		},
	];
	return current;
};

export const withMutationResultSpec: OperationSpec = (current) => {
	const operation = current as OpenAPIV3_1.OperationObject & Record<string, unknown>;
	operation[MUTATION_RESULT_RESPONSE_EXTENSION] = MUTATION_RESULT_RESPONSE_KIND;
	return operation;
};

export const withResponseSchemaSpec =
	(componentName: string): OperationSpec =>
	(current) => {
		const operation = current as OpenAPIV3_1.OperationObject & Record<string, unknown>;
		operation[NAMED_RESPONSE_SCHEMA_EXTENSION] = componentName;
		return operation;
	};

export const withBearerAuthAndMutationResultSpec: OperationSpec = (current) => {
	const operation = withBearerAuthSpec(current) as OpenAPIV3_1.OperationObject & Record<string, unknown>;
	operation[MUTATION_RESULT_RESPONSE_EXTENSION] = MUTATION_RESULT_RESPONSE_KIND;
	return operation;
};

export const withBearerAuthAndResponseSchemaSpec =
	(componentName: string): OperationSpec =>
	(current) => {
		const operation = withBearerAuthSpec(current) as OpenAPIV3_1.OperationObject & Record<string, unknown>;
		operation[NAMED_RESPONSE_SCHEMA_EXTENSION] = componentName;
		return operation;
	};

export const withApiKeyAuthSpec: OperationSpec = (current) => {
	current.security = [
		{
			ApiKeyAuth: [],
		},
	];
	return current;
};
