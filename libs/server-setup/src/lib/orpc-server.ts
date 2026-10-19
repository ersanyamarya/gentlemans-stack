import { handleError } from "@gentlemans-stack/app-errors";
import { OpenAPIGenerator } from "@orpc/openapi";
import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { type ContractRouter, ORPCError, onError, type Router } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import { CORSPlugin } from "@orpc/server/plugins";
import { ZodToJsonSchemaConverter } from "@orpc/zod/zod4";
import type { RequestContext } from "./context";
import { createOpenApiNormalizer, type OpenApiNormalizerOptions } from "./openapi-schema-normalizer";

type OpenApiGeneratorOptions = NonNullable<Parameters<OpenAPIGenerator["generate"]>[1]>;

export type OrpcServerOptions = {
	apiUrl: string;
	commonSchemas: NonNullable<OpenApiGeneratorOptions["commonSchemas"]>;
	includeBearerAuth?: boolean;
	openApiNormalizer?: OpenApiNormalizerOptions;
	serviceName: string;
	serviceVersion: string;
};

type OrpcClientInterceptors = NonNullable<ConstructorParameters<typeof RPCHandler<RequestContext>>[1]>["clientInterceptors"];

export const createOrpcServer = <T extends { [k: string]: ContractRouter<Record<string, unknown>> }>(
	router: Router<T, RequestContext>,
	options: OrpcServerOptions
) => {
	const { apiUrl, commonSchemas, includeBearerAuth = true, openApiNormalizer, serviceName, serviceVersion } = options;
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
	const createClientInterceptors = (): OrpcClientInterceptors => [
		onError((error, { context, path }) => {
			const { logger: contextLogger } = context;
			const { appErrorCode, data, diagnosticContext, errorMessage, errorName, httpStatus, internalErrorCode, where } =
				handleError(error);
			contextLogger.error(`Error in procedure ${path}`, {
				appErrorCode,
				data,
				diagnosticContext,
				errorMessage,
				errorName,
				httpStatus,
				internalErrorCode,
				where,
			});
			throw new ORPCError(appErrorCode, {
				cause: error instanceof Error ? error : undefined,
				data,
				message: errorMessage,
				status: httpStatus,
			});
		}),
	];

	const openAPIHandler = new OpenAPIHandler(router, {
		clientInterceptors: createClientInterceptors(),
		plugins: [new CORSPlugin()],
	});
	const rpcHandler = new RPCHandler(router, { clientInterceptors: createClientInterceptors(), plugins: [new CORSPlugin()] });

	return {
		openAPIHandler,
		openApiSpec,
		rpcHandler,
	};
};

export type OrpcServer = ReturnType<typeof createOrpcServer>;
