import { addons } from "storybook/manager-api";
import { create } from "storybook/theming";
import { brand } from "./brand.g";

addons.setConfig({
	theme: create({
		base: "light",
		brandImage: "./lockup.svg",
		// The logo links back to the site that serves this Storybook (the docs site at the root), whichever address it has.
		brandTarget: "_self",
		brandUrl: "../",
		brandTitle: brand.name,
		fontBase: brand.fontBase,
		fontCode: brand.fontCode,
	}),
});

// Storybook writes "<story> ⋅ Storybook" into the tab title on every navigation and has no setting for that suffix, so put the
// brand name into it. The new title no longer ends in " ⋅ Storybook", so the observer does not loop.
const SUFFIX = / ⋅ Storybook$/u;
const brandTitle = () => {
	if (SUFFIX.test(document.title)) {
		document.title = document.title.replace(SUFFIX, ` ⋅ ${brand.name} Storybook`);
	}
};
new MutationObserver(brandTitle).observe(document.head, { characterData: true, childList: true, subtree: true });
brandTitle();
