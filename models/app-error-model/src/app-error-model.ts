import { z } from "zod";

const UNAUTHENTICATED_CAUSES = ["expired_token", "invalid_token", "missing_token"] as const;
export const unauthenticatedReasonSchema = z.enum(UNAUTHENTICATED_CAUSES).meta({ id: "UnauthenticatedReason" });

/**
 * The unauthorized causes the stack's own code raises, for clients that branch on them. `USER_UNAUTHORIZED` metadata keeps
 * `cause` an open string, so a product can add its own without changing this model.
 */
const UNAUTHORIZED_CAUSES = [
	"email_mismatch",
	"email_unverified",
	"fresh_sign_in_required",
	"impersonating",
	"insufficient_role",
	"not_a_member",
] as const;
export const unauthorizedReasonSchema = z.enum(UNAUTHORIZED_CAUSES).meta({ id: "UnauthorizedReason" });

/**
 * The conflict causes the stack's own procedures raise, for clients that branch on them. `RESOURCE_CONFLICT` metadata keeps
 * `cause` an open string, so a product can add its own without changing this model.
 */
const CONFLICT_CAUSES = [
	"account_not_restorable",
	"already_member",
	"already_owner",
	"idempotency_key_invalid",
	"idempotency_key_reused",
	"invite_expired",
	"invite_used",
	"last_owner",
	"new_owner_required",
	"request_in_progress",
	"version_outdated",
] as const;
export const resourceConflictReasonSchema = z.enum(CONFLICT_CAUSES).meta({ id: "ResourceConflictReason" });

export const validationIssueSchema = z
	.object({
		code: z.string(),
		message: z.string(),
		path: z.array(z.string()),
	})
	.meta({ id: "ValidationIssue" });

export const validationErrorMetadataSchema = z
	.object({
		issues: z.array(validationIssueSchema).default([]),
	})
	.meta({ id: "ValidationErrorMetadata" });

export const syntaxErrorMetadataSchema = z
	.object({
		cause: z.string(),
	})
	.meta({ id: "SyntaxErrorMetadata" });

export const unauthenticatedErrorMetadataSchema = z
	.object({
		cause: unauthenticatedReasonSchema,
	})
	.meta({ id: "UnauthenticatedErrorMetadata" });

export const unauthorizedErrorMetadataSchema = z
	.object({
		cause: z.string(),
	})
	.meta({ id: "UnauthorizedErrorMetadata" });

export const resourceNotFoundErrorMetadataSchema = z
	.object({
		resource: z.string(),
	})
	.meta({ id: "ResourceNotFoundErrorMetadata" });

export const resourceConflictErrorMetadataSchema = z
	.object({
		cause: z.string(),
		resource: z.string(),
	})
	.meta({ id: "ResourceConflictErrorMetadata" });

export const internalServiceErrorMetadataSchema = z.object({}).meta({ id: "InternalServiceErrorMetadata" });

export const rateLimitExceededErrorMetadataSchema = z
	.object({
		cause: z.string(),
	})
	.meta({ id: "RateLimitExceededErrorMetadata" });

export const appErrorDefinitions = {
	INPUT_VALIDATION_ERROR: {
		description: "The request body or parameters failed validation.",
		metadata: validationErrorMetadataSchema,
		name: "InputValidationError",
		openApiComponentName: "ValidationErrorMetadata",
		status: 400,
	},
	INTERNAL_SERVICE_ERROR: {
		description: "An unexpected error occurred while processing the request.",
		metadata: internalServiceErrorMetadataSchema,
		name: "InternalServiceError",
		openApiComponentName: "InternalServiceErrorMetadata",
		status: 500,
	},
	RATE_LIMIT_EXCEEDED: {
		description: "Too many requests were made in a short time. Wait for the Retry-After period and try again.",
		metadata: rateLimitExceededErrorMetadataSchema,
		name: "RateLimitExceededError",
		openApiComponentName: "RateLimitExceededErrorMetadata",
		status: 429,
	},
	RESOURCE_CONFLICT: {
		description: "The resource is in a state that does not allow this operation.",
		metadata: resourceConflictErrorMetadataSchema,
		name: "ResourceConflictError",
		openApiComponentName: "ResourceConflictErrorMetadata",
		status: 409,
	},
	RESOURCE_NOT_FOUND: {
		description: "The requested resource could not be found.",
		metadata: resourceNotFoundErrorMetadataSchema,
		name: "ResourceNotFoundError",
		openApiComponentName: "ResourceNotFoundErrorMetadata",
		status: 404,
	},
	SYNTAX_ERROR: {
		description: "The request body could not be parsed as valid JSON.",
		metadata: syntaxErrorMetadataSchema,
		name: "SyntaxError",
		openApiComponentName: "SyntaxErrorMetadata",
		status: 400,
	},
	USER_UNAUTHENTICATED: {
		description: "Authentication is required and the provided token is missing or invalid.",
		metadata: unauthenticatedErrorMetadataSchema,
		name: "UserUnauthenticatedError",
		openApiComponentName: "UnauthenticatedErrorMetadata",
		status: 401,
	},
	USER_UNAUTHORIZED: {
		description: "The authenticated user is not allowed to perform this operation.",
		metadata: unauthorizedErrorMetadataSchema,
		name: "UserUnauthorizedError",
		openApiComponentName: "UnauthorizedErrorMetadata",
		status: 403,
	},
} as const;

export type AppErrorCode = keyof typeof appErrorDefinitions;

export type AppErrorMetadata<ErrorCode extends AppErrorCode> = z.infer<(typeof appErrorDefinitions)[ErrorCode]["metadata"]>;
