import { passkeyClient } from "@better-auth/passkey/client";
import { adminClient, twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

const IAM_SERVICE_URL = import.meta.env.VITE_IAM_SERVICE_URL ?? "http://localhost:33001";

/** Talks to iam-service. The session cookie is httpOnly and set by IAM; `credentials: "include"` sends it cross-origin. */
export const authClient = createAuthClient({
	baseURL: IAM_SERVICE_URL,
	fetchOptions: { credentials: "include" },
	plugins: [adminClient(), passkeyClient(), twoFactorClient()],
});
