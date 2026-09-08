import {
	MUTATION_RESULT_RESPONSE_EXTENSION,
	MUTATION_RESULT_RESPONSE_KIND,
	NAMED_RESPONSE_SCHEMA_EXTENSION,
} from "@gentlemans-stack/global-types/custom-schemas/orpc";

type JsonValue = null | boolean | number | string | JsonValue[] | JsonObject;
type JsonValueMaybe = JsonValue | undefined;
type JsonObject = { [key: string]: JsonValueMaybe };
type OrpcErrorResponseSchema = JsonObject & { oneOf: JsonValue[] };

type OpenApiSpec = JsonObject & {
	components?: JsonObject & {
		schemas?: Record<string, JsonObject>;
	};
	paths?: JsonObject;
};

const COMPONENT_SCHEMA_OVERRIDES = {
	MongoObjectId: {
		pattern: "^[0-9a-fA-F]{24}$",
		type: "string",
	},
} as const satisfies Record<string, JsonObject>;

const applyComponentSchemaOverrides = (schemas: Record<string, JsonObject>): void => {
	for (const [name, override] of Object.entries(COMPONENT_SCHEMA_OVERRIDES)) {
		if (name in schemas) {
			schemas[name] = override;
		}
	}
};

const SCALAR_OBJECT_ID_PROPERTIES = new Set(["_id", "userId"]);
const ARRAY_OBJECT_ID_PROPERTIES = new Set(["_ids"]);

// `@orpc/zod` resolves `required` for a `$ref`'d enum component once, from the bare component schema itself
// (a `ZodDefault`, so `required` is always computed as `false`), and reuses that flag at every call site —
// unlike inline/primitive defaults, which keep their `default` value visible and are handled per property.
// These are the shared enum components that carry a Zod `.default(...)`; on response/entity schemas (as
// opposed to `Create*`/`Update*` input schemas, where "optional, server fills in the default" is correct)
// the field is always present on a real stored document, so we restore `required` for them here. Empty by
// default — add your own project's defaulted-enum component names here as they come up.
const DEFAULTED_ENUM_COMPONENT_NAMES = new Set<string>([]);
const MUTATION_INPUT_SCHEMA_NAME_PATTERN = /^(Create|Update)/;

const defaultedEnumRef = (propertySchema: JsonValueMaybe): string | undefined => {
	if (!isJsonObject(propertySchema) || typeof propertySchema.$ref !== "string") {
		return;
	}
	const componentName = propertySchema.$ref.slice(COMPONENT_REF_PREFIX.length);
	return DEFAULTED_ENUM_COMPONENT_NAMES.has(componentName) ? componentName : undefined;
};

const requireDefaultedEnumProperties = (schemas: Record<string, JsonObject>): void => {
	for (const [name, schema] of Object.entries(schemas)) {
		if (MUTATION_INPUT_SCHEMA_NAME_PATTERN.test(name) || !isJsonObject(schema.properties)) {
			continue;
		}
		const requiredProperties = new Set(Array.isArray(schema.required) ? (schema.required as string[]) : []);
		for (const [propertyName, propertySchema] of Object.entries(schema.properties)) {
			if (defaultedEnumRef(propertySchema)) {
				requiredProperties.add(propertyName);
			}
		}
		if (requiredProperties.size > 0) {
			schema.required = [...requiredProperties];
		}
	}
};

// Friendly identifier names for enum wire values that use colon/dash-delimited strings (e.g. an
// `RbacIntent`-shaped `"resource:action"` enum), following the widely supported `x-enum-varnames`
// convention so generators that honor it (many do) can name enum members after these instead of
// falling back to positional placeholders for values that aren't valid identifiers.
const ENUM_VARNAME_EXTENSION = "x-enum-varnames";
const VALID_IDENTIFIER_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

const ENUM_VARNAME_SEPARATOR_PATTERN = /[:-]/;

const toEnumVarName = (value: string): string =>
	value
		.split(ENUM_VARNAME_SEPARATOR_PATTERN)
		.map((part) => part.charAt(0).toUpperCase() + part.slice(1))
		.join("");

const addEnumVarNames = (schemas: Record<string, JsonObject>): void => {
	for (const schema of Object.values(schemas)) {
		const { enum: enumValues } = schema;
		if (!Array.isArray(enumValues) || enumValues.length === 0 || !enumValues.every((value) => typeof value === "string")) {
			continue;
		}
		if ((enumValues as string[]).every((value) => VALID_IDENTIFIER_PATTERN.test(value))) {
			continue;
		}
		schema[ENUM_VARNAME_EXTENSION] = (enumValues as string[]).map(toEnumVarName);
	}
};

const isJsonObject = (value: JsonValueMaybe): value is JsonObject =>
	value !== null && typeof value === "object" && !Array.isArray(value);

const isReference = (value: JsonObject) => typeof value.$ref === "string";

const isInlineDefinition = (value: JsonObject) =>
	(value.type === "object" && isJsonObject(value.properties)) || Array.isArray(value.enum);

const stableStringify = (value: JsonValueMaybe): string => {
	if (value === undefined) {
		return "undefined";
	}
	if (Array.isArray(value)) {
		return `[${(value as JsonValueMaybe[]).map((item) => stableStringify(item)).join(",")}]`;
	}
	if (isJsonObject(value)) {
		return `{${Object.keys(value)
			.sort()
			.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
			.join(",")}}`;
	}
	return JSON.stringify(value);
};

const createComponentLookup = (schemas: Record<string, JsonObject>) =>
	Object.fromEntries(
		Object.entries(schemas)
			.filter(([, schema]) => isInlineDefinition(schema))
			.map(([name, schema]) => [stableStringify(schema), name])
	);

const ref = (name: string): JsonObject => ({ $ref: `#/components/schemas/${name}` });

const isEmptySchema = (schema: JsonValueMaybe) => isJsonObject(schema) && Object.keys(schema).length === 0;

const isNullableEmptySchema = (schema: JsonValueMaybe) =>
	isJsonObject(schema) &&
	Array.isArray(schema.anyOf) &&
	schema.anyOf.some((option) => isEmptySchema(option)) &&
	schema.anyOf.some((option) => isJsonObject(option) && option.type === "null");

const replaceArrayObjectIdItems = (propertyName: string, propertySchema: JsonValueMaybe): JsonValueMaybe => {
	if (
		isJsonObject(propertySchema) &&
		ARRAY_OBJECT_ID_PROPERTIES.has(propertyName) &&
		propertySchema.type === "array" &&
		(isEmptySchema(propertySchema.items) || isNullableEmptySchema(propertySchema.items))
	) {
		return { ...propertySchema, items: ref("MongoObjectId") };
	}
	return propertySchema;
};

const replaceObjectIdProperty = ([propertyName, propertySchema]: [string, JsonValueMaybe]) => {
	if (SCALAR_OBJECT_ID_PROPERTIES.has(propertyName)) {
		return [propertyName, ref("MongoObjectId")];
	}
	return [propertyName, replaceArrayObjectIdItems(propertyName, propertySchema)];
};

const replaceObjectIdProperties = (schema: JsonObject): JsonObject => {
	if (!isJsonObject(schema.properties)) {
		return schema;
	}

	return {
		...schema,
		properties: Object.fromEntries(Object.entries(schema.properties).map(replaceObjectIdProperty)),
	};
};

const getOkResponse = (operation: JsonValueMaybe): JsonObject | undefined => {
	if (!(isJsonObject(operation) && isJsonObject(operation.responses))) {
		return;
	}
	const okResponse = operation.responses["200"];
	return isJsonObject(okResponse) && isJsonObject(okResponse.content) ? okResponse : undefined;
};

const getJsonContentSchema = (response: JsonObject): JsonObject | undefined => {
	if (!isJsonObject(response.content)) {
		return;
	}
	const jsonContent = response.content["application/json"];
	return isJsonObject(jsonContent) && isJsonObject(jsonContent.schema) ? jsonContent.schema : undefined;
};

const jsonContentSchema = (operation: JsonValueMaybe): JsonObject | undefined => {
	const okResponse = getOkResponse(operation);
	return okResponse ? getJsonContentSchema(okResponse) : undefined;
};

const COMPONENT_NAME_RENAMES: Record<string, string> = {
	InputValidationErrorMetadata: "ValidationErrorMetadata",
	OutputValidationErrorMetadata: "ValidationErrorMetadata",
	SyntaxErrorMetadata: "GenericCauseErrorMetadata",
	UnknownErrorMetadata: "GenericCauseErrorMetadata",
};

const canonicalizeComponentName = (name: string): string => COMPONENT_NAME_RENAMES[name] ?? name;

const renameErrorMetadataComponents = (schemas: Record<string, JsonObject>): Map<string, string> => {
	const namesToRewrite = new Map<string, string>();

	for (const [name, schema] of Object.entries(schemas)) {
		const canonicalName = canonicalizeComponentName(name);
		if (canonicalName === name) {
			continue;
		}

		if (canonicalName in schemas) {
			delete schemas[name];
			namesToRewrite.set(name, canonicalName);
		} else {
			schemas[canonicalName] = schema;
			delete schemas[name];
			namesToRewrite.set(name, canonicalName);
		}
	}

	return namesToRewrite;
};

const COMPONENT_REF_PREFIX = "#/components/schemas/";

const rewriteComponentRef = (value: JsonObject, namesToRewrite: Map<string, string>): JsonObject => {
	const refValue = value.$ref;
	if (typeof refValue !== "string" || !refValue.startsWith(COMPONENT_REF_PREFIX)) {
		return value;
	}
	const componentName = refValue.slice(COMPONENT_REF_PREFIX.length);
	const canonicalName = namesToRewrite.get(componentName);
	return canonicalName === undefined ? value : { ...value, $ref: `${COMPONENT_REF_PREFIX}${canonicalName}` };
};

const rewriteComponentRefs = (value: JsonValueMaybe, namesToRewrite: Map<string, string>): JsonValueMaybe => {
	if (Array.isArray(value)) {
		return value.map((item) => rewriteComponentRefs(item, namesToRewrite)) as JsonValue;
	}
	if (!isJsonObject(value)) {
		return value;
	}
	const valueWithCanonicalRef = rewriteComponentRef(value, namesToRewrite);
	return Object.fromEntries(
		Object.entries(valueWithCanonicalRef).map(([key, childValue]) => [key, rewriteComponentRefs(childValue, namesToRewrite)])
	);
};

const hasDefinedTrueConst = (properties: JsonObject): boolean => {
	const { defined } = properties;
	return isJsonObject(defined) && defined.const === true;
};

const getOrpcErrorBranchCode = (branch: JsonValueMaybe): string | undefined => {
	if (!(isJsonObject(branch) && isJsonObject(branch.properties) && hasDefinedTrueConst(branch.properties))) {
		return;
	}
	const codeProperty = branch.properties.code;
	const code = isJsonObject(codeProperty) ? codeProperty.const : undefined;
	return typeof code === "string" ? code : undefined;
};

const ORPC_ERROR_BRANCH_PREFIX = "ORPCError";

const getOrpcErrorResponseSchema = (response: JsonObject): OrpcErrorResponseSchema | undefined => {
	if (!isJsonObject(response.content)) {
		return;
	}
	const jsonContent = response.content["application/json"];
	return isJsonObject(jsonContent) && isJsonObject(jsonContent.schema) && Array.isArray(jsonContent.schema.oneOf)
		? (jsonContent.schema as OrpcErrorResponseSchema)
		: undefined;
};

const extractOrpcErrorBranches = (response: JsonObject): JsonObject[] | undefined => {
	const schema = getOrpcErrorResponseSchema(response);
	if (!schema) {
		return;
	}
	const branches = schema.oneOf.filter((branch): branch is JsonObject => isJsonObject(branch));
	return branches.length > 0 ? branches : undefined;
};

const collectBranchesFromResponse = (response: JsonObject, branchesByCode: Map<string, JsonObject>) => {
	const branches = extractOrpcErrorBranches(response);
	if (!branches) {
		return;
	}
	for (const branch of branches) {
		const code = getOrpcErrorBranchCode(branch);
		if (code) {
			branchesByCode.set(code, branch);
		}
	}
};

const forEachResponseInOperations = (operations: JsonObject, callback: (response: JsonObject) => void): void => {
	for (const operation of Object.values(operations)) {
		if (!(isJsonObject(operation) && isJsonObject(operation.responses))) {
			continue;
		}
		for (const response of Object.values(operation.responses)) {
			if (isJsonObject(response)) {
				callback(response);
			}
		}
	}
};

const collectBranchesFromOperations = (operations: JsonObject, branchesByCode: Map<string, JsonObject>) => {
	forEachResponseInOperations(operations, (response) => collectBranchesFromResponse(response, branchesByCode));
};

const collectOrpcErrorBranches = (paths: JsonObject): Map<string, JsonObject> => {
	const branchesByCode = new Map<string, JsonObject>();

	for (const operations of Object.values(paths)) {
		if (isJsonObject(operations)) {
			collectBranchesFromOperations(operations, branchesByCode);
		}
	}

	return branchesByCode;
};

const registerOrpcErrorBranchComponents = (schemas: Record<string, JsonObject>, branchesByCode: Map<string, JsonObject>) => {
	for (const [code, branch] of branchesByCode) {
		schemas[`${ORPC_ERROR_BRANCH_PREFIX}_${code}`] = branch;
	}
};

const replaceOrpcErrorBranches = (schema: JsonObject, codes: string[]) => {
	schema.discriminator = { propertyName: "code" };
	schema.oneOf = codes.map((code) => ref(`${ORPC_ERROR_BRANCH_PREFIX}_${code}`));
	schema.properties = undefined;
	schema.required = undefined;
	schema.type = undefined;
};

const rewriteResponseToOrpcErrorRefs = (response: JsonObject) => {
	const schema = getOrpcErrorResponseSchema(response);
	if (!schema) {
		return;
	}
	const codes = schema.oneOf.map((branch) => getOrpcErrorBranchCode(branch)).filter((code): code is string => code !== undefined);

	if (codes.length > 0) {
		replaceOrpcErrorBranches(schema, codes);
	}
};

const replaceMutationResponseSchemas = (paths: JsonObject) => {
	for (const pathItem of Object.values(paths)) {
		if (!isJsonObject(pathItem)) {
			continue;
		}
		for (const operation of Object.values(pathItem)) {
			if (!isJsonObject(operation) || operation[MUTATION_RESULT_RESPONSE_EXTENSION] !== MUTATION_RESULT_RESPONSE_KIND) {
				continue;
			}
			const responseSchema = jsonContentSchema(operation);
			if (responseSchema) {
				responseSchema.$ref = "#/components/schemas/MutationResult";
				responseSchema.properties = undefined;
				responseSchema.required = undefined;
				responseSchema.type = undefined;
			}
		}
	}
};

const replaceNamedResponseSchemas = (paths: JsonObject, schemas: Record<string, JsonObject>) => {
	for (const pathItem of Object.values(paths)) {
		if (!isJsonObject(pathItem)) {
			continue;
		}
		for (const operation of Object.values(pathItem)) {
			if (!isJsonObject(operation) || typeof operation[NAMED_RESPONSE_SCHEMA_EXTENSION] !== "string") {
				continue;
			}
			const componentName = operation[NAMED_RESPONSE_SCHEMA_EXTENSION];
			const responseSchema = jsonContentSchema(operation);
			if (typeof componentName === "string" && responseSchema && componentName in schemas) {
				for (const key of Object.keys(responseSchema)) {
					delete responseSchema[key];
				}
				responseSchema.$ref = `#/components/schemas/${componentName}`;
			}
		}
	}
};

const replaceEndpointResponseSchemas = (paths: JsonObject, schemas: Record<string, JsonObject>) => {
	replaceMutationResponseSchemas(paths);
	replaceNamedResponseSchemas(paths, schemas);
};

const deduplicateInlineSchemas = (schemas: Record<string, JsonObject>): Record<string, string> => {
	const componentLookup = createComponentLookup(schemas);
	for (const [name, schema] of Object.entries(schemas)) {
		schemas[name] = replaceInlineDefinitions(schema, componentLookup, false) as JsonObject;
	}
	return createComponentLookup(schemas);
};

const canonicalizeErrorMetadataComponents = (
	schemas: Record<string, JsonObject>
): { namesToRewrite: Map<string, string>; schemas: Record<string, JsonObject> } => {
	const namesToRewrite = renameErrorMetadataComponents(schemas);
	return { namesToRewrite, schemas: rewriteComponentRefs(schemas, namesToRewrite) as Record<string, JsonObject> };
};

const normalizePaths = (
	paths: JsonObject,
	schemas: Record<string, JsonObject>,
	componentLookup: Record<string, string>,
	namesToRewrite: Map<string, string>
): JsonObject => {
	let normalizedPaths = replaceInlineDefinitions(paths, componentLookup, true) as JsonObject;
	normalizedPaths = rewriteComponentRefs(normalizedPaths, namesToRewrite) as JsonObject;
	const branchesByCode = collectOrpcErrorBranches(normalizedPaths);
	registerOrpcErrorBranchComponents(schemas, branchesByCode);
	rewriteOrpcErrorResponsesInPaths(normalizedPaths);
	replaceEndpointResponseSchemas(normalizedPaths, schemas);
	return normalizedPaths;
};

const matchingComponentReference = (value: JsonObject, componentLookup: Record<string, string>, canReplace: boolean) => {
	if (!(canReplace && isInlineDefinition(value))) {
		return;
	}
	const componentName = componentLookup[stableStringify(value)];
	return componentName ? ref(componentName) : undefined;
};

const replaceInlineDefinitions = (
	value: JsonValueMaybe,
	componentLookup: Record<string, string>,
	canReplace: boolean
): JsonValueMaybe => {
	if (Array.isArray(value)) {
		return value.map((item) => replaceInlineDefinitions(item, componentLookup, true)) as JsonValue;
	}

	if (!isJsonObject(value) || isReference(value)) {
		return value;
	}

	const componentReference = matchingComponentReference(value, componentLookup, canReplace);
	if (componentReference) {
		return componentReference;
	}

	const normalizedValue = Object.fromEntries(
		Object.entries(replaceObjectIdProperties(value)).map(([key, childValue]) => [
			key,
			replaceInlineDefinitions(childValue, componentLookup, true),
		])
	);
	return matchingComponentReference(normalizedValue, componentLookup, canReplace) ?? normalizedValue;
};

const rewriteOrpcErrorResponsesInOperations = (operations: JsonObject) => {
	forEachResponseInOperations(operations, rewriteResponseToOrpcErrorRefs);
};

const rewriteOrpcErrorResponsesInPaths = (paths: JsonObject) => {
	for (const operations of Object.values(paths)) {
		if (isJsonObject(operations)) {
			rewriteOrpcErrorResponsesInOperations(operations);
		}
	}
};

export const normalizeOpenApiSchemas = <TSpec>(spec: TSpec): TSpec => {
	const openApiSpec = spec as OpenApiSpec;
	const { components } = openApiSpec;
	if (!components) {
		return spec;
	}
	const { schemas: initialSchemas } = components;
	if (!initialSchemas) {
		return spec;
	}
	applyComponentSchemaOverrides(initialSchemas);
	let componentLookup = deduplicateInlineSchemas(initialSchemas);

	const { namesToRewrite, schemas } = canonicalizeErrorMetadataComponents(initialSchemas);
	components.schemas = schemas;
	componentLookup = createComponentLookup(schemas);
	requireDefaultedEnumProperties(schemas);
	addEnumVarNames(schemas);

	if (openApiSpec.paths) {
		openApiSpec.paths = normalizePaths(openApiSpec.paths, schemas, componentLookup, namesToRewrite);
	}

	return spec;
};
