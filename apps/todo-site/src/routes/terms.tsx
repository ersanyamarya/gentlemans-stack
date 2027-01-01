import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "../features/legal/legal-page";
import { TERMS } from "../features/legal/terms";
import { siteConfig } from "../lib/site-config";
import { getLocale } from "../paraglide/runtime.js";

export const Route = createFileRoute("/terms")({
	component: () => <LegalPage config={siteConfig} document={TERMS[getLocale()]} />,
});
