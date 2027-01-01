import { AppError, handleError } from "@gentlemans-stack/app-errors";
import { OpenAPIGenerator } from "@orpc/openapi";
import { OpenAPIHandler } from "@orpc/openapi/fetch";
import type { ContractRouter, Router } from "@orpc/server";
import { ORPCError, onError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import { CORSPlugin } from "@orpc/server/plugins";
import { ZodToJsonSchemaConverter } from "@orpc/zod/zod4";
import type { RequestContext } from "./context";
import type { OpenApiNormalizerOptions } from "./openapi-schema-normalizer";
import { createOpenApiNormalizer } from "./openapi-schema-normalizer";

type OpenApiGeneratorOptions = NonNullable<Parameters<OpenAPIGenerator["generate"]>[1]>;

export type OrpcServerOptions = {
	apiUrl: string;
	commonSchemas: NonNullable<OpenApiGeneratorOptions["commonSchemas"]>;
	/** Browser origins allowed to call `/rpc` and `/api` with credentials. Exact origins only, never `*`. Omit to keep oRPC's default CORS. */
	corsOrigins?: readonly string[];
	includeBearerAuth?: boolean;
	openApiNormalizer?: OpenApiNormalizerOptions;
	serviceName: string;
	serviceVersion: string;
};

type OrpcHandlerOptions = NonNullable<ConstructorParameters<typeof RPCHandler<RequestContext>>[1]>;

/**
 * The one path from a thrown value to the client: `handleError` classifies it, the full record is logged, only the public part is
 * sent. `defined` marks a code the contract declares; inside a procedure oRPC sets it itself from the procedure's error map.
 */
const toPublicError = (
	error: unknown,
	logger: RequestContext["logger"],
	procedure: string,
	defined = false
): ORPCError<string, unknown> => {
	const { appErrorCode, data, diagnosticContext, errorMessage, errorName, httpStatus, internalErrorCode, where } =
		handleError(error);
	logger.error(`Error in procedure ${procedure}`, {
		appErrorCode,
		data,
		diagnosticContext,
		errorMessage,
		errorName,
		httpStatus,
		internalErrorCode,
		where,
	});
	return new ORPCError(appErrorCode, {
		cause: error instanceof Error ? error : undefined,
		data,
		defined,
		message: errorMessage,
		status: httpStatus,
	});
};

export const createOrpcServer = <T extends { [k: string]: ContractRouter<Record<string, unknown>> }>(
	router: Router<T, RequestContext>,
	options: OrpcServerOptions
) => {
	const { apiUrl, commonSchemas, corsOrigins, includeBearerAuth = true, openApiNormalizer, serviceName, serviceVersion } = options;
	const openAPIGenerator = new OpenAPIGenerator({
		schemaConverters: [new ZodToJsonSchemaConverter()], // Integrates zod4
	});

	const openApiSpec: Promise<unknown> = Promise.resolve(
		openAPIGenerator.generate(router, {
			commonSchemas,
			...(includeBearerAuth
				? {
						components: {
							securitySchemes: {
								bearerAuth: {
									bearerFormat: "JWT",
									description: "Bearer token for authentication",
									scheme: "bearer",
									type: "http" as const,
								},
							},
						},
					}
				: {}),
			info: { title: serviceName, version: serviceVersion },
			servers: [{ url: apiUrl }],
		})
	).then(createOpenApiNormalizer(openApiNormalizer));

	// RPCHandler's StrictGetMethodPlugin mutates this array, so each transport needs its own instance.
	const createClientInterceptors = (): OrpcHandlerOptions["clientInterceptors"] => [
		onError((error, { context, path }) => {
			throw toPublicError(error, context.logger, path.join("/"));
		}),
	];
	// A body that is not JSON fails while oRPC decodes the input, before any procedure (and the interceptors above) runs. oRPC
	// 1.17 wraps that SyntaxError in a BAD_REQUEST ORPCError (earlier versions threw it bare), so both forms are matched. Input
	// validation is also a BAD_REQUEST, but its cause is a ValidationError, so it is left alone. Anything else reaching this
	// level is already an ORPCError from a procedure, or one oRPC made itself. SYNTAX_ERROR is in contract-kit's
	// `transportContractErrors`, which every contract declares, so the error is marked as defined.
	const syntaxErrorOf = (error: unknown): SyntaxError | undefined => {
		if (error instanceof SyntaxError) {
			return error;
		}
		return error instanceof ORPCError && error.code === "BAD_REQUEST" && error.cause instanceof SyntaxError
			? error.cause
			: undefined;
	};
	const createInterceptors = (): OrpcHandlerOptions["interceptors"] => [
		onError((error, { context, request }) => {
			const syntaxError = syntaxErrorOf(error);
			if (syntaxError) {
				throw toPublicError(
					new AppError("SYNTAX_ERROR", { cause: syntaxError.message }),
					context.logger,
					request.url.pathname,
					true
				);
			}
		}),
	];

	// Request headers are echoed on a preflight (oRPC's default), and only the listed origins get `access-control-allow-origin`.
	const createCorsPlugin = () =>
		new CORSPlugin({
			// A cross-origin page reads only the headers named here; clients need this one to wait out a 429.
			exposeHeaders: ["retry-after"],
			...(corsOrigins ? { credentials: true, origin: [...corsOrigins] } : {}),
		});

	const openAPIHandler = new OpenAPIHandler(router, {
		clientInterceptors: createClientInterceptors(),
		interceptors: createInterceptors(),
		plugins: [createCorsPlugin()],
	});
	const rpcHandler = new RPCHandler(router, {
		clientInterceptors: createClientInterceptors(),
		interceptors: createInterceptors(),
		plugins: [createCorsPlugin()],
	});

	return {
		openAPIHandler,
		openApiSpec,
		rpcHandler,
	};
};

export type OrpcServer = ReturnType<typeof createOrpcServer>;
