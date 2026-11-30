import { describe, expect, it } from "vitest";
import { referencePath, referenceUrl } from "./reference-path";

describe("referencePath", () => {
	it("groups a package README under its top-level folder", () => {
		expect(referencePath("libs/auth/README.md")).toBe("reference/libs/auth.md");
		expect(referencePath("platforms/gcp/cloud-run/README.md")).toBe("reference/platforms/cloud-run.md");
	});

	it("gives the root, local infrastructure and group READMEs their own pages", () => {
		expect(referencePath("README.md")).toBe("reference/overview.md");
		expect(referencePath("LOCAL_INFRA/README.md")).toBe("reference/local-infra.md");
		expect(referencePath("connectors/README.md")).toBe("reference/connectors/index.md");
	});
});

describe("referenceUrl", () => {
	it("drops the extension and a trailing index", () => {
		expect(referenceUrl("libs/auth/README.md")).toBe("/docs/reference/libs/auth");
		expect(referenceUrl("connectors/README.md")).toBe("/docs/reference/connectors");
		expect(referenceUrl("README.md")).toBe("/docs/reference/overview");
	});
});
