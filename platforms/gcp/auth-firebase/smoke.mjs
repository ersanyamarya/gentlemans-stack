// biome-ignore-all lint/suspicious/noMisplacedAssertion: a smoke script that runs on its own, not a test file
// Runs inside an empty project that installed the tarballs: `./jwks` must not need `firebase-admin`. `pack-smoke` has already
// imported every export with it installed.
import assert from "node:assert/strict";
import { rmSync } from "node:fs";

rmSync("node_modules/firebase-admin", { force: true, recursive: true });
const jwks = await import("@gentlemans-stack/auth-firebase/jwks");
assert.equal(typeof jwks.createFirebaseJwksAuthProvider, "function");

const emulator = await import("@gentlemans-stack/auth-firebase/emulator");
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
process.env.NODE_ENV = "production";
assert.throws(() => emulator.createFirebaseEmulatorAuthProvider({ projectId: "my-product" }), /NODE_ENV/u);
