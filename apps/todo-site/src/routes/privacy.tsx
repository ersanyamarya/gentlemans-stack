import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "../features/legal/legal-page";
import { PRIVACY } from "../features/legal/privacy";
import { siteConfig } from "../lib/site-config";
import { getLocale } from "../paraglide/runtime.js";

export const Route = createFileRoute("/privacy")({
	component: () => <LegalPage config={siteConfig} document={PRIVACY[getLocale()]} />,
});
