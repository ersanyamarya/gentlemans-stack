import { addons } from "storybook/manager-api";
import { create } from "storybook/theming";
import { brand } from "./brand.g";

addons.setConfig({
	theme: create({
		base: "light",
		brandImage: "/lockup.svg",
		brandTitle: brand.name,
		fontBase: brand.fontBase,
		fontCode: brand.fontCode,
	}),
});
