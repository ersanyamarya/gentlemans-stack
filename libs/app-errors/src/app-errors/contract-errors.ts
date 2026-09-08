import { type AppErrorCodes, appErrorCodes } from "./codes";

export type ContractErrorDefinition<ErrorCode extends AppErrorCodes> = {
	data: (typeof appErrorCodes)[ErrorCode]["metadata"];
	message: (typeof appErrorCodes)[ErrorCode]["description"];
	status: (typeof appErrorCodes)[ErrorCode]["status"];
};

export type ContractErrors<ErrorCodes extends readonly AppErrorCodes[]> = {
	readonly [ErrorCode in ErrorCodes[number]]: ContractErrorDefinition<ErrorCode>;
};

export const defineContractErrors = <const ErrorCodes extends readonly AppErrorCodes[]>(
	...errorCodes: ErrorCodes
): ContractErrors<ErrorCodes> =>
	Object.fromEntries(
		errorCodes.map((errorCode) => {
			const { description: message, metadata: data, status } = appErrorCodes[errorCode];
			return [errorCode, { data, message, status }];
		})
	) as ContractErrors<ErrorCodes>;

export const transportContractErrors = defineContractErrors(
	"CONFIGURATION_ERROR",
	"INPUT_VALIDATION_ERROR",
	"MONGO_DB_ERROR",
	"OUTPUT_VALIDATION_ERROR",
	"SYNTAX_ERROR",
	"UNKNOWN_ERROR"
);

export const commonContractErrors = {
	...transportContractErrors,
	...defineContractErrors("USER_UNAUTHENTICATED", "USER_UNAUTHORIZED"),
};

export const resourceNotFoundContractError = defineContractErrors("RESOURCE_NOT_FOUND");
