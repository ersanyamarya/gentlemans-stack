import type { AppErrorCode } from "@gentlemans-stack/app-error-model";
import {
	appErrorDefinitions,
	unauthenticatedReasonSchema,
	unauthorizedReasonSchema,
	validationIssueSchema,
} from "@gentlemans-stack/app-error-model";

export type ContractErrorDefinition<ErrorCode extends AppErrorCode> = {
	data: (typeof appErrorDefinitions)[ErrorCode]["metadata"];
	message: (typeof appErrorDefinitions)[ErrorCode]["description"];
	status: (typeof appErrorDefinitions)[ErrorCode]["status"];
};

export type ContractErrors<ErrorCodes extends readonly AppErrorCode[]> = {
	readonly [ErrorCode in ErrorCodes[number]]: ContractErrorDefinition<ErrorCode>;
};

export const defineContractErrors = <const ErrorCodes extends readonly AppErrorCode[]>(
	...errorCodes: ErrorCodes
): ContractErrors<ErrorCodes> =>
	Object.fromEntries(
		errorCodes.map((errorCode) => {
			const { description: message, metadata: data, status } = appErrorDefinitions[errorCode];
			return [errorCode, { data, message, status }];
		})
	) as ContractErrors<ErrorCodes>;

export const transportContractErrors = defineContractErrors("INPUT_VALIDATION_ERROR", "INTERNAL_SERVICE_ERROR", "SYNTAX_ERROR");

export const authenticationContractErrors = defineContractErrors("USER_UNAUTHENTICATED", "USER_UNAUTHORIZED");

export const commonContractErrors = {
	...authenticationContractErrors,
	...transportContractErrors,
};

export const resourceConflictContractError = defineContractErrors("RESOURCE_CONFLICT");

export const resourceNotFoundContractError = defineContractErrors("RESOURCE_NOT_FOUND");

export const rateLimitContractError = defineContractErrors("RATE_LIMIT_EXCEEDED");

export const appErrorOpenApiCommonSchemas = Object.fromEntries([
	...Object.values(appErrorDefinitions).map(({ metadata: schema, openApiComponentName }) => [openApiComponentName, { schema }]),
	["UnauthenticatedReason", { schema: unauthenticatedReasonSchema }],
	["UnauthorizedReason", { schema: unauthorizedReasonSchema }],
	["ValidationIssue", { schema: validationIssueSchema }],
]);
