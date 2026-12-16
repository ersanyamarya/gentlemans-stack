import { fileURLToPath } from "node:url";
import type { StorybookConfig } from "@storybook/react-vite";
import tailwindcss from "@tailwindcss/vite";
import { mergeConfig } from "vite";
import { brand } from "./brand.g.ts";

const config: StorybookConfig = {
	addons: ["@storybook/addon-docs"],
	core: { disableTelemetry: true },
	framework: "@storybook/react-vite",
	// The generated lockup and favicon, and the token fonts served where manager-head.html expects them.
	staticDirs: ["./static", { from: "../../design-tokens/fonts", to: "/fonts" }],
	stories: ["../src/**/*.stories.@(ts|tsx)"],
	// The browser tab reads "<brand> - Storybook"; without this Storybook falls back to a package name.
	title: brand.name,
	viteFinal: (viteConfig) =>
		mergeConfig(viteConfig, {
			plugins: [tailwindcss()],
			resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
		}),
};

export default config;
