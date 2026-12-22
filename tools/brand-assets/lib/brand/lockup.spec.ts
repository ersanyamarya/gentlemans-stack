import path from "node:path";
import { describe, expect, it } from "vitest";
import { readIdentity } from "./identity.ts";
import { buildLockup, drawLockup, lockupInline } from "./lockup.ts";

const STACK = path.resolve(import.meta.dirname, "../../../..");
const identity = readIdentity(STACK);

describe("drawLockup", () => {
	it("draws what buildLockup draws for the stack's identity, from explicit fields", () => {
		const { accentName, fontFile, mark, name } = identity;
		expect(drawLockup({ accentName, fontFile, mark, name })).toEqual(buildLockup(identity));
	});

	it("puts the whole name in the ink when accentName is off", () => {
		const { fontFile, mark, name } = identity;
		const plain = drawLockup({ accentName: false, fontFile, mark, name });
		expect(plain.signalPath).toBe("");
		expect(plain.inkPath).not.toBe("");
	});

	it("is the inline lockup that loadBrand's themes carry", () => {
		const lockup = buildLockup(identity);
		expect(lockupInline(lockup, identity.dark)).toContain(`fill="${identity.dark.accent}"`);
	});
});
