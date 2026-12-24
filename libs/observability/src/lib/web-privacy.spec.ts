import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider } from "@opentelemetry/sdk-trace";
import { describe, expect, it } from "vitest";
import { collectorSignalUrl, DEFAULT_SAMPLE_RATIO, resolveSampleRatio } from "./web-config";
import { createOriginMatchers, createRedactingSpanProcessor, sanitizeMessage, sanitizeStack, stripUrl } from "./web-privacy";

const matches = (origins: string[], url: string) => createOriginMatchers(origins).some((matcher) => matcher.test(url));

describe("stripUrl", () => {
	it("removes query string, fragment and credentials", () => {
		expect(stripUrl("https://app.example.com/invite/accept?token=secret#frag")).toBe("https://app.example.com/invite/accept");
		expect(stripUrl("https://user:pass@app.example.com/x?y=1")).toBe("https://app.example.com/x");
		expect(stripUrl("/rpc/todos/list?cursor=abc")).toBe("/rpc/todos/list");
		expect(stripUrl("https://me:p@ss@a.test/x?token=a\nb")).toBe("https://a.test/x");
	});
});

describe("sanitizeMessage", () => {
	it("strips URLs inside the text and caps the length", () => {
		expect(sanitizeMessage("Failed to load https://a.test/x?token=secret now")).toBe("Failed to load https://a.test/x now");
		expect(sanitizeMessage("x".repeat(500))).toHaveLength(200);
	});
});

describe("secrets in free text", () => {
	const JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.s3cr3t-sig_nature";

	it.each([
		["a reset link", "Failed https://a.test/reset#token=s3cr3t now", "Failed https://a.test/reset now"],
		["a relative link", "No route /reset?t=s3cr3t now", "No route /reset now"],
		["a quote and a bracket in a query", "at https://a.test/x?a=O'B)c&t=s3cr3t end", "at https://a.test/x end"],
		["user info with an at sign", "GET https://me:p@s3cr3t@a.test/x failed", "GET https://a.test/x failed"],
		["two URLs in one word", "https://a.test/x,https://me:s3cr3t@b.test/y", "https://a.test/x,https://b.test/y"],
		["closing punctuation after a URL", 'See ("https://a.test/x?t=s3cr3t"), ok', 'See ("https://a.test/x"), ok'],
		["a bearer token", "sent Bearer s3cr3t.abc/+= twice", "sent Bearer [redacted] twice"],
		["an encoded bearer token", "sent bearer%20s3cr3t twice", "sent bearer [redacted] twice"],
		["an authorization header", "authorization: Basic s3cr3t", "authorization: [redacted]"],
		["a cookie header", "Cookie: a=s3cr3t; b=s3cr3t\nnext", "Cookie: [redacted]\nnext"],
		["a JWT", `got ${JWT} here`, "got [redacted] here"],
		["a JWT glued to a word", `sid_${JWT}`, "sid_[redacted]"],
		["a cut-off JWT", "got eyJhbGciOiJIUzI1NiJ9 here", "got [redacted] here"],
		["a token pair", "bad token=s3cr3t&x=1", "bad token=[redacted]&x=1"],
		["a password pair", "bad password=s3cr3t,)s3cr3t x", "bad password=[redacted] x"],
		["a secret pair", "bad client_secret = s3cr3t x", "bad client_secret = [redacted] x"],
		["a code pair", "bad code=s3cr3t x", "bad code=[redacted] x"],
		["a longer key", "newPasswordConfirm=s3cr3t apiKey: s3cr3t", "newPasswordConfirm=[redacted] apiKey: [redacted]"],
		["an upper-case key", "TOKEN=s3cr3t", "TOKEN=[redacted]"],
		["an encoded pair", "token%3Ds3cr3t", "token%3D[redacted]"],
		["a comparison", 'password === "s3cr3t"', "password === [redacted]"],
		["a quoted value with spaces", 'password: "my s3cr3t \\" s3cr3t" x', "password: [redacted] x"],
		["a single-quoted value", "password: 'my s3cr3t' x", "password: [redacted] x"],
		["JSON", '{"token":"s3cr3t","id":5}', '{"token":[redacted],"id":5}'],
		["JSON inside JSON", '{\\"token\\":\\"s3cr3t\\",x}', '{\\"token\\":[redacted],x}'],
	])("masks %s", (_name, input, expected) => {
		expect(sanitizeMessage(input)).toBe(expected);
		expect(sanitizeStack(input)).toBe(expected);
	});

	it.each(["Request failed with status code: 500", '{"code":"NOT_FOUND"}', "Unexpected token '<' in JSON", "and a # b"])(
		"keeps %s",
		(text) => {
			expect(sanitizeMessage(text)).toBe(text);
		}
	);

	it("masks before it cuts, so a secret on the limit leaves no part behind", () => {
		expect(sanitizeMessage(`${"x".repeat(180)} token=s3cr3t`)).toBe(`${"x".repeat(180)} token=[redacted]`);
		expect(sanitizeMessage(`${"x".repeat(185)} https://a.test/#token=s3cr3t`)).not.toContain("token");
	});

	it.each([
		"a",
		"/",
		"//",
		"://",
		"?",
		"/?",
		"/?\n",
		":1",
		":1:1)",
		"/?:1:1)",
		"eyJ",
		"eyJa.",
		"bearer ",
		"bearer",
		"token",
		"token ",
		"token=",
		'token="',
		'token="\\',
		"token-",
		"cookie",
		"cookie ",
		"@",
		"//a@",
		" ",
		"%20",
	])("stays fast on a megabyte of %j", (unit) => {
		const input = unit.repeat(Math.ceil(1_000_000 / unit.length));
		const start = performance.now();
		sanitizeMessage(`/${input}`);
		sanitizeStack(`token${input}`);
		stripUrl(input);
		// A quadratic pattern needs minutes here; a linear one needs well under a second.
		expect(performance.now() - start).toBeLessThan(3000);
	});
});

describe("sanitizeStack", () => {
	it("keeps line and column in Chrome frames", () => {
		const stack = [
			"Error: bad link https://app.test/reset-password#token=s3cr3t",
			"    at submit (https://me:s3cr3t@a.test/x.js?v=1:10:5)",
			"    at https://a.test/x.js?token=s3cr3t:11:6",
			"    at eval (eval at run (https://a.test/x.js?v=1:12:7), <anonymous>:1:2)",
			"    at resetPassword (https://app.test/reset-password#token=s3cr3t:13:8)",
			"    at Form.#send (webpack-internal:///./src/form.tsx:14:9)",
			"    at async Promise.all (index 0)",
		];
		expect(sanitizeStack(stack.join("\n")).split("\n")).toEqual([
			"Error: bad link https://app.test/reset-password",
			"    at submit (https://a.test/x.js:10:5)",
			"    at https://a.test/x.js:11:6",
			"    at eval (eval at run (https://a.test/x.js:12:7), <anonymous>:1:2)",
			"    at resetPassword (https://app.test/reset-password:13:8)",
			"    at Form.#send (webpack-internal:///./src/form.tsx:14:9)",
			"    at async Promise.all (index 0)",
		]);
	});

	it("keeps line and column in Firefox frames", () => {
		const stack = [
			"submit@https://a.test/x.js?v=1:10:5",
			"onClick/<@https://a.test/x.js?token=s3cr3t#s3cr3t:11:6",
			"@https://app.test/reset-password#token=s3cr3t:12:7",
			"run@https://a.test/x.js?v=1 line 3 > eval:1:2",
			"",
		];
		expect(sanitizeStack(stack.join("\n")).split("\n")).toEqual([
			"submit@https://a.test/x.js:10:5",
			"onClick/<@https://a.test/x.js:11:6",
			"@https://app.test/reset-password:12:7",
			"run@https://a.test/x.js line 3 > eval:1:2",
			"",
		]);
	});

	it("keeps line and column in Safari frames", () => {
		const stack = [
			"submit@https://a.test/x.js?v=1:10:5",
			"global code@https://app.test/reset-password#token=s3cr3t:11:6",
			"module code@https://a.test/cookies:12:7",
			"map@[native code]",
			"https://a.test/x.js?v=1:13:8",
		];
		expect(sanitizeStack(stack.join("\n")).split("\n")).toEqual([
			"submit@https://a.test/x.js:10:5",
			"global code@https://app.test/reset-password:11:6",
			"module code@https://a.test/cookies:12:7",
			"map@[native code]",
			"https://a.test/x.js:13:8",
		]);
	});

	it("does not take the next line for the value of a key", () => {
		const stack = "Error: Invalid token:\n    at submit (https://a.test/x.js:10:5)";
		expect(sanitizeStack(stack)).toBe(stack);
	});

	it("cuts at 8 KB on a whole line, counted in bytes", () => {
		const line = `${"é".repeat(511)}x`;
		const lines = (count: number) => Array.from({ length: count }, () => line).join("\n");
		// Each line is 1024 bytes with its newline, so eight lines need 8191 bytes.
		expect(sanitizeStack(lines(8))).toBe(lines(8));
		expect(sanitizeStack(lines(9))).toBe(lines(8));
		expect(sanitizeStack(`${lines(8)}yy`)).toBe(lines(7));
	});

	it("cuts inside a first line that is over the limit, never inside a character", () => {
		expect(sanitizeStack("x".repeat(9000))).toBe("x".repeat(8192));
		// A newline at the very start is not a whole line to stop at.
		expect(sanitizeStack(`\n${"x".repeat(9000)}`)).toBe(`\n${"x".repeat(8191)}`);
		expect(sanitizeStack(`x${"é".repeat(9000)}`)).toBe(`x${"é".repeat(4095)}`);
	});

	it("masks before it cuts", () => {
		expect(sanitizeStack(`${"x".repeat(8180)} token=s3cr3t`)).not.toContain("s3");
	});
});

describe("createOriginMatchers", () => {
	const origins = ["http://localhost:33001", "https://api.example.com"];

	it("matches the listed origins with any path, query or fragment", () => {
		expect(matches(origins, "http://localhost:33001")).toBe(true);
		expect(matches(origins, "http://localhost:33001/rpc/workspaces/create")).toBe(true);
		expect(matches(origins, "https://api.example.com/api/auth?x=1")).toBe(true);
	});

	it("never matches a look-alike host, another port, another scheme or a third party", () => {
		expect(matches(origins, "https://api.example.com.evil.test/x")).toBe(false);
		expect(matches(origins, "https://api.example.com@evil.test/x")).toBe(false);
		expect(matches(origins, "http://localhost:30011/x")).toBe(false);
		expect(matches(origins, "http://api.example.com/x")).toBe(false);
		expect(matches(origins, "https://fonts.googleapis.com/css")).toBe(false);
	});

	it("skips invalid and opaque origins instead of throwing or matching everything", () => {
		expect(createOriginMatchers(["", "not a url", "data:text/plain,hi"])).toEqual([]);
		expect(matches(["not a url"], "https://anything.test/")).toBe(false);
	});

	it("accepts a full URL and uses only its origin", () => {
		expect(matches(["https://api.example.com/some/path?x=1"], "https://api.example.com/other")).toBe(true);
	});
});

describe("createRedactingSpanProcessor", () => {
	it("strips URL attributes and blanks query and fragment attributes before export", () => {
		const exporter = new InMemorySpanExporter();
		const provider = new TracerProvider({
			spanProcessors: [createRedactingSpanProcessor(), new SimpleSpanProcessor({ exporter })],
		});
		const span = provider.getTracer("spec").startSpan("GET", {
			attributes: {
				"http.url": "https://a.test/p?token=secret",
				"url.fragment": "secret",
				"url.full": "https://a.test/invite?token=secret#frag",
				"url.query": "token=secret",
			},
		});
		span.end();
		const [finished] = exporter.getFinishedSpans();
		expect(finished?.attributes).toMatchObject({
			"http.url": "https://a.test/p",
			"url.fragment": "",
			"url.full": "https://a.test/invite",
			"url.query": "",
		});
	});
});

describe("createRedactingSpanProcessor naming", () => {
	it("names a fetch span after its method and masked route", () => {
		const exporter = new InMemorySpanExporter();
		const provider = new TracerProvider({
			spanProcessors: [createRedactingSpanProcessor(), new SimpleSpanProcessor({ exporter })],
		});
		provider
			.getTracer("spec")
			.startSpan("POST", {
				attributes: { "http.request.method": "PATCH", "url.full": "http://a.test/workspaces/65f0a1b2c3d4e5f6a7b8c9d0?x=1" },
			})
			.end();
		expect(exporter.getFinishedSpans()[0]?.name).toBe("PATCH /workspaces/:id");
	});
});

describe("web config", () => {
	it("samples everything in development and the clamped ratio elsewhere", () => {
		expect(resolveSampleRatio({ dev: true, ratio: 0.01 })).toBe(1);
		expect(resolveSampleRatio({ dev: false })).toBe(DEFAULT_SAMPLE_RATIO);
		expect(resolveSampleRatio({ dev: false, ratio: Number.NaN })).toBe(DEFAULT_SAMPLE_RATIO);
		expect(resolveSampleRatio({ dev: false, ratio: 5 })).toBe(1);
		expect(resolveSampleRatio({ dev: false, ratio: -1 })).toBe(0);
		expect(resolveSampleRatio({ dev: false, ratio: 0.25 })).toBe(0.25);
	});

	it("builds the signal URL from the Collector base URL", () => {
		expect(collectorSignalUrl("http://localhost:4318/", "traces")).toBe("http://localhost:4318/v1/traces");
		expect(collectorSignalUrl("http://localhost:4318", "metrics")).toBe("http://localhost:4318/v1/metrics");
		expect(collectorSignalUrl("http://localhost:4318/", "logs")).toBe("http://localhost:4318/v1/logs");
	});
});
