import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({ createServerFn: () => ({ handler: (run: unknown) => run }) }));
vi.mock("@tanstack/react-start/server", () => ({
	getRequestHeader: (name: string) => (name === "cookie" ? "session=1" : undefined),
}));

/** The address the session check asks, with these variables set when the module loads. */
const askedWith = async (env: Record<string, string | undefined>) => {
	vi.resetModules();
	for (const [key, value] of Object.entries(env)) {
		vi.stubEnv(key, value);
	}
	const fetch = vi.fn(() => Promise.resolve(new Response(null, { status: 401 })));
	vi.stubGlobal("fetch", fetch);
	const { getSession } = await import("./session");
	await (getSession as unknown as () => Promise<unknown>)();
	return String((fetch.mock.calls[0] as unknown as [string])[0]);
};

describe("the iam-service address of the session check", () => {
	afterEach(() => {
		vi.unstubAllEnvs();
		vi.unstubAllGlobals();
	});

	it.each([
		[{ IAM_SERVICE_URL: "http://iam.internal", VITE_IAM_SERVICE_URL: "http://localhost:33101" }, "http://iam.internal"],
		[{ IAM_SERVICE_URL: undefined, VITE_IAM_SERVICE_URL: "http://localhost:33101" }, "http://localhost:33101"],
		[{ IAM_SERVICE_URL: undefined, VITE_IAM_SERVICE_URL: undefined }, "http://localhost:33001"],
	])("is chosen from %o", async (env, origin) => {
		expect(await askedWith(env)).toBe(`${origin}/api/auth/get-session`);
	});
});

describe("the answer of the session check", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	const answeredWith = async (response: Response | Error) => {
		vi.resetModules();
		vi.stubGlobal(
			"fetch",
			vi.fn(() => (response instanceof Error ? Promise.reject(response) : Promise.resolve(response)))
		);
		const { getSession } = await import("./session");
		return (getSession as unknown as () => Promise<unknown>)();
	};

	it("is the signed-in person", async () => {
		const user = { email: "ada@example.com", id: "1", name: "Ada" };

		expect(await answeredWith(Response.json({ user }))).toEqual({ user: { ...user, role: "user" } });
	});

	it.each([
		["a refusal", new Response(null, { status: 401 })],
		["no session", Response.json(null)],
		["a body that is not JSON", new Response("oops")],
		["an unreachable service", new Error("down")],
	])("is signed out after %s", async (_, response) => {
		expect(await answeredWith(response)).toBeNull();
	});

	it("is an error, not signed out, when iam-service refuses for too many requests", async () => {
		await expect(answeredWith(new Response(null, { status: 429 }))).rejects.toThrow("Too many session checks");
	});
});
