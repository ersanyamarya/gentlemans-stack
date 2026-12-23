import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { loadConfigFromEnv } from "./configuration";
import { numberTransformSchema } from "./configuration-schemas";

/** The message `loadConfigFromEnv` throws, so each test can assert on the parts it cares about. */
const failureOf = (schema: z.ZodObject<z.ZodRawShape>): string => {
	try {
		loadConfigFromEnv(schema);
	} catch (error) {
		return (error as Error).message;
	}
	throw new Error("Expected the configuration to be refused");
};

describe("loadConfigFromEnv", () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it("reads each field, nested ones too, from the variable its description names", () => {
		vi.stubEnv("SPEC_NAME", "todo");
		vi.stubEnv("SPEC_PORT", "3000");
		const schema = z.object({
			name: z.string().describe("SPEC_NAME"),
			server: z.object({ port: numberTransformSchema.describe("SPEC_PORT") }),
		});

		expect(loadConfigFromEnv(schema)).toEqual({ name: "todo", server: { port: 3000 } });
	});

	it("falls back to the field's own name when it has no description", () => {
		vi.stubEnv("SPEC_PLAIN", "value");

		expect(loadConfigFromEnv(z.object({ SPEC_PLAIN: z.string() }))).toEqual({ SPEC_PLAIN: "value" });
	});

	it("uses the default only when the variable is not set", () => {
		const schema = z.object({
			host: z.string().default("0.0.0.0").describe("SPEC_HOST"),
			port: numberTransformSchema.default(8080).describe("SPEC_PORT"),
		});
		expect(loadConfigFromEnv(schema)).toEqual({ host: "0.0.0.0", port: 8080 });

		vi.stubEnv("SPEC_HOST", "localhost");
		vi.stubEnv("SPEC_PORT", "9090");
		expect(loadConfigFromEnv(schema)).toEqual({ host: "localhost", port: 9090 });
	});

	it("leaves an optional variable out when it is not set", () => {
		expect(loadConfigFromEnv(z.object({ domain: z.string().optional().describe("SPEC_DOMAIN") }))).toEqual({});
	});

	it("strips one pair of surrounding quotes and the space around the value, and keeps quotes inside it", () => {
		const schema = z.object({ value: z.string().describe("SPEC_VALUE") });

		vi.stubEnv("SPEC_VALUE", '" it\'s here "');
		expect(loadConfigFromEnv(schema)).toEqual({ value: "it's here" });
		vi.stubEnv("SPEC_VALUE", "'single'");
		expect(loadConfigFromEnv(schema)).toEqual({ value: "single" });
	});

	it("builds a value from several variables, and leaves an unset one as written", () => {
		vi.stubEnv("SPEC_HOST", "localhost");
		vi.stubEnv("SPEC_PORT", "3000");
		// biome-ignore lint/security/noSecrets: a template of variable names, not a credential
		const schema = z.object({ url: z.string().describe("http://$SPEC_HOST:$SPEC_PORT/$SPEC_UNSET") });

		expect(loadConfigFromEnv(schema)).toEqual({ url: "http://localhost:3000/$SPEC_UNSET" });
	});

	it("names every missing variable with its path, not only the first", () => {
		const message = failureOf(
			z.object({
				mongoUri: z.string().describe("SPEC_MONGO_URI"),
				server: z.object({ address: z.string().describe("SPEC_ADDRESS") }),
			})
		);

		expect(message).toContain("Missing required environment variable: SPEC_MONGO_URI::mongoUri\n");
		expect(message).toContain("Missing required environment variable: SPEC_ADDRESS::server.address\n");
	});

	it("says why a variable that is set was refused, instead of calling it missing", () => {
		vi.stubEnv("SPEC_LEVEL", "loud");
		const message = failureOf(z.object({ level: z.enum(["info", "debug"]).describe("SPEC_LEVEL") }));

		expect(message).toContain("Error with environment variable: SPEC_LEVEL::level::");
		expect(message).not.toContain("Missing required");
	});

	it("never repeats a refused value, which may be a secret", () => {
		vi.stubEnv("SPEC_SECRET", "too-short");
		const message = failureOf(z.object({ secret: z.string().min(32).describe("SPEC_SECRET") }));

		expect(message).toContain("SPEC_SECRET::secret::");
		expect(message).not.toContain("too-short");
	});
});
