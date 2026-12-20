import { describe, expect, it } from "vitest";
import {
	buildQuickStart,
	DEFAULT_SLUG,
	defaultDisplayName,
	defaultOrgId,
	EMPTY_FIELDS,
	normalizeSlug,
	shellQuote,
	slugFromQuery,
	validate,
} from "./quick-start";

const texts = (fields = EMPTY_FIELDS) =>
	buildQuickStart(fields)?.blocks.map((block) => block.lines.filter((line) => !line.comment).map((line) => line.text)) ?? [];

describe("normalizeSlug", () => {
	it("lowercases and turns whitespace runs into one dash", () => {
		expect(normalizeSlug("  My  Cool App ")).toBe("my-cool-app");
	});

	it("leaves other characters alone so they stay visible as errors", () => {
		expect(normalizeSlug("my_app")).toBe("my_app");
	});
});

describe("derived defaults", () => {
	it("title-cases the slug and joins it for the bundle id", () => {
		expect(defaultDisplayName("my-cool-app")).toBe("My Cool App");
		expect(defaultOrgId("my-cool-app")).toBe("com.mycoolapp");
	});

	it("survives double dashes", () => {
		expect(defaultDisplayName("a--b")).toBe("A B");
	});
});

describe("validate", () => {
	it("accepts the default", () => {
		expect(validate(EMPTY_FIELDS)).toEqual({});
	});

	it.each(["", "1app", "-app", "my_app", "my.app", "MY APP!", "x".repeat(51)])("rejects the slug %j", (slug) => {
		expect(validate({ ...EMPTY_FIELDS, slug }).slug).toBeTypeOf("string");
	});

	it("accepts a slug typed with capitals and spaces, because it is normalised", () => {
		expect(validate({ ...EMPTY_FIELDS, slug: "My App" })).toEqual({});
	});

	it("validates the bundle id and the repo only when given", () => {
		expect(validate({ ...EMPTY_FIELDS, orgId: "com.acme", repo: "acme/my-app" })).toEqual({});
		expect(validate({ ...EMPTY_FIELDS, orgId: "acme" }).orgId).toBeTypeOf("string");
		expect(validate({ ...EMPTY_FIELDS, orgId: "Com.Acme" }).orgId).toBeTypeOf("string");
		expect(validate({ ...EMPTY_FIELDS, repo: "acme" }).repo).toBeTypeOf("string");
		expect(validate({ ...EMPTY_FIELDS, repo: "a b/c" }).repo).toBeTypeOf("string");
	});
});

describe("buildQuickStart", () => {
	it("builds the default commands", () => {
		expect(texts()).toEqual([
			[
				'npx tiged ersanyamarya/gentlemans-stack my-app && node my-app/scripts/project/init-project.mjs --yes --slug my-app --name "My App" --org-id com.myapp',
			],
			["cd my-app", "cp .env.example .env", "pnpm infra:up"],
			["pnpm nx serve iam-service"],
			["pnpm nx serve todo-service"],
			["pnpm nx dev my-app-web-app"],
		]);
	});

	it("never emits --domain", () => {
		expect(JSON.stringify(buildQuickStart(EMPTY_FIELDS))).not.toContain("--domain");
	});

	it("follows the name, and adds --repo only when set", () => {
		const [download, first] = texts({ displayName: "", orgId: "", repo: "acme/shop", slug: "Shop Front" });
		expect(download?.[0]).toBe(
			'npx tiged ersanyamarya/gentlemans-stack shop-front && node shop-front/scripts/project/init-project.mjs --yes --slug shop-front --name "Shop Front" --org-id com.shopfront --repo acme/shop'
		);
		expect(first?.[0]).toBe("cd shop-front");
	});

	it("uses the overrides", () => {
		const [download] = texts({ displayName: "Acme Shop", orgId: "io.acme", repo: "", slug: DEFAULT_SLUG });
		expect(download?.[0]).toContain('--name "Acme Shop" --org-id io.acme');
	});

	it("returns nothing for invalid fields", () => {
		expect(buildQuickStart({ ...EMPTY_FIELDS, slug: "9" })).toBeUndefined();
	});

	it("turns control characters in the display name into spaces", () => {
		const [download] = texts({ ...EMPTY_FIELDS, displayName: "A\nB\tC" });
		expect(download?.[0]).toContain('--name "A B C"');
	});

	it("quotes a display name with shell metacharacters", () => {
		const [download] = texts({ ...EMPTY_FIELDS, displayName: "$(rm -rf ~) `x`" });
		expect(download?.[0]).toContain("--name '$(rm -rf ~) `x`' ");
	});
});

describe("shellQuote", () => {
	it("uses double quotes for plain text", () => {
		expect(shellQuote("Acme & Sons")).toBe('"Acme & Sons"');
	});

	it.each(["a$b", "a`b", "a\\b", 'a"b', "hi!"])("single-quotes %j", (value) => {
		expect(shellQuote(value)).toBe(`'${value}'`);
	});

	it("closes and reopens around a single quote", () => {
		expect(shellQuote("it's $5")).toBe(`'it'\\''s $5'`);
	});
});

describe("slugFromQuery", () => {
	it("accepts and normalises a valid name", () => {
		expect(slugFromQuery("Cool App")).toBe("cool-app");
	});

	it.each([null, "", "9x", "a/b", "--flag; rm"])("ignores %j", (value) => {
		expect(slugFromQuery(value)).toBeUndefined();
	});
});
