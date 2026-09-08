import {
	appErrorCodes,
	configurationErrorReasonZodSchema,
	unauthenticatedReasonZodSchema,
	unauthorizedReasonZodSchema,
	validationErrorZodSchema,
} from "./codes";

export const appErrorOpenApiCommonSchemas = Object.fromEntries([
	...Object.values(appErrorCodes).map(({ metadata: schema, openApiComponentName }) => [openApiComponentName, { schema }]),
	["ConfigurationErrorReason", { schema: configurationErrorReasonZodSchema }],
	["UnauthenticatedReason", { schema: unauthenticatedReasonZodSchema }],
	["UnauthorizedReason", { schema: unauthorizedReasonZodSchema }],
	["ValidationError", { schema: validationErrorZodSchema }],
]);
