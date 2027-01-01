import { defineConfig, devices } from "@playwright/test";

const SITE_URL = "http://localhost:4301";

/** Accessibility and security policy checks on the built pages. No service runs: the account pages are only opened. */
export default defineConfig({
	forbidOnly: true,
	projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
	reporter: "list",
	testDir: "e2e",
	use: { baseURL: SITE_URL },
	webServer: { command: "node e2e/serve.mjs", reuseExistingServer: false, url: SITE_URL },
});
