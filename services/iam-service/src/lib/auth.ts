import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { admin, bearer, openAPI } from "better-auth/plugins";

type AdapterOptions = NonNullable<Parameters<typeof mongodbAdapter>[1]>;

export type CreateIamAuthParams = {
	/** Public URL of the auth endpoints' origin, for example `http://localhost:3001`. */
	baseURL: string;
	/** The client behind `db`. Passing it turns on transactions, so the MongoDB deployment must be a replica set. */
	client: NonNullable<AdapterOptions["client"]>;
	/** The database Better Auth owns. Never the database the service's own Mongoose models use. */
	db: Parameters<typeof mongodbAdapter>[0];
	/** Signing secret for session cookies. Env only, never logged. */
	secret: string;
	/** Browser origins allowed to call the auth endpoints, for example the todo-ui origin. */
	trustedOrigins: string[];
};

/**
 * Builds the Better Auth instance. The adapter gets `client` as well as `db`, so its multi-document writes run in
 * transactions. That needs a replica set: the local infra runs a single-node one (`rs0`), and production must too.
 */
export const createIamAuth = ({ baseURL, client, db, secret, trustedOrigins }: CreateIamAuthParams) =>
	betterAuth({
		baseURL,
		database: mongodbAdapter(db, { client }),
		emailAndPassword: { enabled: true },
		plugins: [admin(), bearer(), openAPI({ disableDefaultReference: true })],
		secret,
		trustedOrigins,
	});

export type IamAuth = ReturnType<typeof createIamAuth>;
