import type { Brand } from "../kit.ts";
import type { Identity } from "./identity.ts";
import type { Lockup } from "./lockup.ts";

/** A file a target wants written. Text files are compared by `--check`; binary ones are only rewritten. */
export type Output = { readonly data: Buffer | string; readonly file: string };

export type TargetContext = {
	/** The brand as the kit reads it: fonts inlined, both themes. What the `cards` and `shareCard` targets draw with. */
	readonly brand: Brand;
	readonly dir: string;
	readonly identity: Identity;
	readonly lockup: Lockup;
	readonly repoRoot: string;
};
