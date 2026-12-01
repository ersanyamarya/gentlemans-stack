import { createFileRoute } from "@tanstack/react-router";
import { createFromSource } from "fumadocs-core/search/server";
import { source } from "../../lib/source";

const server = createFromSource(source, { language: "english" });

// Prerendered to a static file; the search dialog downloads it and searches in the browser.
export const Route = createFileRoute("/api/search.json")({
	server: { handlers: { GET: () => server.staticGET() } },
});
