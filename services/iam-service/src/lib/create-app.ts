import { createAuthenticateMiddleware, createDevAuthProvider } from "@gentlemans-stack/auth";
import type { CacheStore } from "@gentlemans-stack/cache/cache-store";
import type { RateLimiter } from "@gentlemans-stack/rate-limit/rate-limit-provider";
import type { RequestContext } from "@gentlemans-stack/server-setup/context";
import { type GetHealthData, serviceServerApp } from "@gentlemans-stack/server-setup/service-server";
import { implement } from "@orpc/server";
import type { IamAuth } from "./auth";
import { serviceOpenApiSchemas } from "./openapi-schemas";

type CreateIamServiceAppParams = {
	auth: IamAuth;
	cache: CacheStore;
	/** Browser origins allowed to call the auth endpoints with cookies. */
	corsOrigins: string[];
	getHealthData: GetHealthData | undefined;
	rateLimiter: RateLimiter;
	serviceName: string;
	serviceVersion: string;
};

export const createIamServiceApp = ({
	auth,
	cache,
	corsOrigins,
	getHealthData,
	rateLimiter,
	serviceName,
	serviceVersion,
}: CreateIamServiceAppParams) => {
	const authenticate = createAuthenticateMiddleware<RequestContext>(createDevAuthProvider());
	const router = implement({}).$context<RequestContext>().use(authenticate).router({});

	return {
		...serviceServerApp(router, {
			cache,
			commonSchemas: serviceOpenApiSchemas,
			getHealthData,
			includeBearerAuth: true,
			// The password-reset link carries its token in the path; keep it out of the request log.
			logExclude: ["/api/auth/reset-password/**"],
			mounts: [
				{
					corsOrigins,
					handler: auth.handler,
					openApi: { document: () => auth.api.generateOpenAPISchema(), namespace: "Auth" },
					path: "/api/auth",
				},
			],
			rateLimiter,
			serviceName,
			serviceVersion,
		}),
	};
};
