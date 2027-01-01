import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
	AGENT_PROMPT,
	buildQuickStart,
	defaultDisplayName,
	defaultOrgId,
	EMPTY_FIELDS,
	normalizeSlug,
	RELEASE_TAG,
	SKILL_URL,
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
				`npx tiged "ersanyamarya/gentlemans-stack#${RELEASE_TAG}" my-app && node my-app/scripts/project/init-project.mjs --yes --product web --slug my-app --name "My App" --org-id com.myapp`,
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
		const [download, first] = texts({ ...EMPTY_FIELDS, repo: "acme/shop", slug: "Shop Front" });
		expect(download?.[0]).toBe(
			`npx tiged "ersanyamarya/gentlemans-stack#${RELEASE_TAG}" shop-front && node shop-front/scripts/project/init-project.mjs --yes --product web --slug shop-front --name "Shop Front" --org-id com.shopfront --repo acme/shop`
		);
		expect(first?.[0]).toBe("cd shop-front");
	});

	it("uses the overrides", () => {
		const [download] = texts({ ...EMPTY_FIELDS, displayName: "Acme Shop", orgId: "io.acme" });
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

describe("the app product", () => {
	const app = { ...EMPTY_FIELDS, product: "app" } as const;

	it("adds the emulator, the Flutter app and the website to the run commands", () => {
		expect(texts(app).slice(2)).toEqual([
			["pnpm infra:firebase"],
			["pnpm nx serve iam-service"],
			["pnpm nx serve todo-service"],
			["pnpm nx run my-app-mobile:run-web -- --dart-define=AUTH_EMULATOR=true"],
			["pnpm nx dev my-app-site"],
		]);
	});

	it("passes --allow-guests only when asked for, and only for the app product", () => {
		expect(texts(app)[0]?.[0]).not.toContain("--allow-guests");
		expect(texts({ ...app, allowGuests: true })[0]?.[0]).toContain("--allow-guests");
		expect(texts({ ...EMPTY_FIELDS, allowGuests: true })[0]?.[0]).not.toContain("--allow-guests");
	});
});

const PRODUCTS = [
	{ allowGuests: false, product: "web" },
	{ allowGuests: false, product: "app" },
	{ allowGuests: true, product: "app" },
] as const;

describe("the copied command", () => {
	const root = path.resolve(import.meta.dirname, "../../../..");
	const script = path.join(root, "scripts/project/init-project.mjs");
	const parts = (choice: (typeof PRODUCTS)[number]) => {
		const command =
			texts({ ...choice, displayName: "Bob's $HOME app", orgId: "io.acme", repo: "acme/shop", slug: "shop-front" })[0]?.[0] ?? "";
		const [download, init] = command.split(" && ");
		return { args: init?.replace("node shop-front/scripts/project/init-project.mjs ", "") ?? "", download };
	};

	it("downloads the release tag of the root version", () => {
		const { version } = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
		expect(parts(PRODUCTS[0]).download).toBe(`npx tiged "ersanyamarya/gentlemans-stack#v${version}" shop-front`);
	});

	it.each(PRODUCTS)("passes only flags that init-project lists in its help ($product, guests: $allowGuests)", (choice) => {
		const help = execFileSync("node", [script, "--help"], { encoding: "utf8" });
		const flags = parts(choice).args.match(/--[a-z-]+/gu) ?? [];
		expect(flags).toContain("--product");
		for (const flag of flags) {
			expect(help).toContain(`  ${flag}`);
		}
	});

	// The shell reads the arguments, so the quoting is tested too. A dry run writes nothing.
	it.each(PRODUCTS)(
		"is accepted by init-project ($product, guests: $allowGuests)",
		(choice) => {
			const run = spawnSync("sh", ["-c", `node "${script}" ${parts(choice).args} --dry-run`], { encoding: "utf8" });
			expect(run.stderr).toBe("");
			expect(run.status).toBe(0);
			expect(JSON.parse(run.stdout).dryRun).toBe(true);
		},
		60_000
	);
});

describe("the prompt for an agent", () => {
	it("gives the skill's address at the release tag, and the skill is at that path", () => {
		const [, address] = SKILL_URL.split(`/${RELEASE_TAG}/`);
		expect(AGENT_PROMPT.map((line) => line.text)).toContain(SKILL_URL);
		expect(address).toBe("skills/gentlemans-stack/SKILL.md");
		expect(existsSync(path.resolve(import.meta.dirname, "../../../..", address ?? ""))).toBe(true);
	});

	it("leaves a place for what the user wants, and asks before installing", () => {
		const text = AGENT_PROMPT.map((line) => line.text).join("\n");
		expect(text).toContain("What I want to build:");
		expect(text).toContain("install nothing without asking me");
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
