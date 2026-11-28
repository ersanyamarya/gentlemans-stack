import { fileURLToPath } from "node:url";
import type { StorybookConfig } from "@storybook/react-vite";
import tailwindcss from "@tailwindcss/vite";
import { mergeConfig } from "vite";

const config: StorybookConfig = {
	addons: ["@storybook/addon-docs"],
	core: { disableTelemetry: true },
	framework: "@storybook/react-vite",
	stories: ["../src/**/*.stories.@(ts|tsx)"],
	viteFinal: (viteConfig) =>
		mergeConfig(viteConfig, {
			plugins: [tailwindcss()],
			resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
		}),
};

export default config;
