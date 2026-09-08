import httpStatusCodes from "http-status-codes";
import { z } from "zod";

const UNAUTHENTICATED_CAUSES = ["expired_token", "invalid_token", "missing_token"] as const;
export const unauthenticatedReasonZodSchema = z.enum(UNAUTHENTICATED_CAUSES).meta({ id: "UnauthenticatedReason" });

const UNAUTHORIZED_CAUSES = ["insufficient_role"] as const;
export const unauthorizedReasonZodSchema = z.enum(UNAUTHORIZED_CAUSES).meta({ id: "UnauthorizedReason" });

const CONFIGURATION_ERROR_CAUSES = ["missing_role_metadata"] as const;
export const configurationErrorReasonZodSchema = z.enum(CONFIGURATION_ERROR_CAUSES).meta({ id: "ConfigurationErrorReason" });

export const validationErrorZodSchema = z
	.object({
		code: z.string(),
		message: z.string(),
		path: z.array(z.string()),
	})
	.meta({ id: "ValidationError" });

const configurationErrorMetadataZodSchema = z
	.object({
		cause: configurationErrorReasonZodSchema,
	})
	.meta({ id: "ConfigurationErrorMetadata" });

const mongoDbErrorMetadataZodSchema = z
	.object({
		code: z.number(),
		errmsg: z.string().optional(),
	})
	.meta({ id: "MongoDbErrorMetadata" });

const validationErrorMetadataZodSchema = z
	.object({
		issues: z.array(validationErrorZodSchema).default([]),
	})
	.meta({ id: "ValidationErrorMetadata" });

const resourceNotFoundErrorMetadataZodSchema = z
	.object({
		resource: z.string(),
	})
	.meta({ id: "ResourceNotFoundErrorMetadata" });

const genericCauseErrorMetadataZodSchema = z
	.object({
		cause: z.string(),
	})
	.meta({ id: "GenericCauseErrorMetadata" });

const unauthenticatedErrorMetadataZodSchema = z
	.object({
		cause: unauthenticatedReasonZodSchema,
	})
	.meta({ id: "UnauthenticatedErrorMetadata" });

const unauthorizedErrorMetadataZodSchema = z
	.object({
		cause: unauthorizedReasonZodSchema,
	})
	.meta({ id: "UnauthorizedErrorMetadata" });

export const appErrorCodes = {
	CONFIGURATION_ERROR: {
		description: "The API is misconfigured for the requested operation.",
		metadata: configurationErrorMetadataZodSchema,
		name: "ConfigurationError",
		openApiComponentName: "ConfigurationErrorMetadata",
		status: httpStatusCodes.INTERNAL_SERVER_ERROR,
	},
	INPUT_VALIDATION_ERROR: {
		description: "The request body or parameters failed validation.",
		metadata: validationErrorMetadataZodSchema,
		name: "InputValidationError",
		openApiComponentName: "ValidationErrorMetadata",
		status: httpStatusCodes.BAD_REQUEST,
	},
	MONGO_DB_ERROR: {
		description: "A database error occurred while processing the request.",
		metadata: mongoDbErrorMetadataZodSchema,
		name: "MongoDBError",
		openApiComponentName: "MongoDbErrorMetadata",
		status: httpStatusCodes.INTERNAL_SERVER_ERROR,
	},
	OUTPUT_VALIDATION_ERROR: {
		description: "The response failed validation against the contract.",
		metadata: validationErrorMetadataZodSchema,
		name: "OutputValidationError",
		openApiComponentName: "ValidationErrorMetadata",
		status: httpStatusCodes.INTERNAL_SERVER_ERROR,
	},
	RESOURCE_NOT_FOUND: {
		description: "The requested resource could not be found.",
		metadata: resourceNotFoundErrorMetadataZodSchema,
		name: "ResourceNotFoundError",
		openApiComponentName: "ResourceNotFoundErrorMetadata",
		status: httpStatusCodes.NOT_FOUND,
	},
	SYNTAX_ERROR: {
		description: "The request body could not be parsed as valid JSON.",
		metadata: genericCauseErrorMetadataZodSchema,
		name: "SyntaxError",
		openApiComponentName: "GenericCauseErrorMetadata",
		status: httpStatusCodes.BAD_REQUEST,
	},
	UNKNOWN_ERROR: {
		description: "An unexpected error occurred.",
		metadata: genericCauseErrorMetadataZodSchema,
		name: "UnknownError",
		openApiComponentName: "GenericCauseErrorMetadata",
		status: httpStatusCodes.INTERNAL_SERVER_ERROR,
	},
	USER_UNAUTHENTICATED: {
		description: "Authentication is required and the provided token is missing or invalid.",
		metadata: unauthenticatedErrorMetadataZodSchema,
		name: "UserUnauthenticatedError",
		openApiComponentName: "UnauthenticatedErrorMetadata",
		status: httpStatusCodes.UNAUTHORIZED,
	},
	USER_UNAUTHORIZED: {
		description: "The authenticated user is not allowed to perform this operation.",
		metadata: unauthorizedErrorMetadataZodSchema,
		name: "UserUnauthorizedError",
		openApiComponentName: "UnauthorizedErrorMetadata",
		status: httpStatusCodes.FORBIDDEN,
	},
};

export type AppErrorCodes = keyof typeof appErrorCodes;
