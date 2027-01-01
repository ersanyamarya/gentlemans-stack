import { m } from "../../paraglide/messages.js";

/**
 * The store pictures. `brand-assets website` writes them into `public/shots/` from the app's captures
 * (`apps/todo-mobile`, `capture.yaml`), one per theme.
 */
export const PICTURES = [
	{ caption: m.picture_todos, screen: "todos" },
	{ caption: m.picture_workspaces, screen: "home" },
	{ caption: m.picture_settings, screen: "settings" },
];
