/**
 * What each consumer asks of `pnpm brand`: a `brand.targets.json` next to the app or library that needs brand files. The
 * brand itself (name, mark, font, colours) lives once in docs/brand/brand.identity.json.
 */
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { cardEntry, duplicateFiles } from "../kit/card-schema.ts";
import { bannerOptions } from "./banner.ts";
import { composeMarkOptions } from "./compose-mark.ts";
import { flutterIconsOptions } from "./flutter-icons.ts";
import { flutterMarkOptions } from "./flutter-mark.ts";
import { shareCardOptions } from "./share-card.ts";
import { storybookOptions } from "./storybook-head.ts";

const dir = z.strictObject({ dir: z.string().min(1) });
const fileOption = z.strictObject({ file: z.string().min(1) });

export const consumerSchema = z.strictObject({
	/** The JSON Schema this file follows; only the editor reads it. */
	$schema: z.string().optional(),
	targets: z.strictObject({
		apiDocs: fileOption.optional(),
		banner: z.union([bannerOptions, z.array(bannerOptions).min(1)]).optional(),
		cards: z
			.array(cardEntry)
			.min(1)
			.refine((entries) => duplicateFiles(entries).length === 0, { error: "Two cards write the same file; give each its own." })
			.optional(),
		composeMark: composeMarkOptions.optional(),
		favicons: dir.optional(),
		flutterIcons: flutterIconsOptions.optional(),
		flutterMark: flutterMarkOptions.optional(),
		react: fileOption.optional(),
		shareCard: shareCardOptions.optional(),
		storybook: storybookOptions.optional(),
	}),
});
export type CardEntry = z.infer<typeof cardEntry>;
export type Consumer = { readonly config: z.infer<typeof consumerSchema>; readonly dir: string };

const SKIP = new Set(["node_modules", "dist", "build", "coverage", "out-tsc", "ios", "android", "LOCAL_INFRA", "slop-auditor"]);
const FILE = "brand.targets.json";
const MAX_DEPTH = 4;

/** Every folder with a brand.targets.json. */
export const findConsumers = (repoRoot: string): readonly Consumer[] => {
	const found: Consumer[] = [];
	const walk = (dirPath: string, depth: number): void => {
		for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
			if (entry.isDirectory() && !SKIP.has(entry.name) && !entry.name.startsWith(".") && depth < MAX_DEPTH) {
				walk(path.join(dirPath, entry.name), depth + 1);
			} else if (entry.name === FILE) {
				const file = path.join(dirPath, FILE);
				const parsed = consumerSchema.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
				if (!parsed.success) {
					const lines = parsed.error.issues.map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`);
					throw new Error(`${path.relative(repoRoot, file)} is not valid:\n${lines.join("\n")}`);
				}
				found.push({ config: parsed.data, dir: dirPath });
			}
		}
	};
	walk(repoRoot, 0);
	return found.sort((a, b) => a.dir.localeCompare(b.dir));
};
