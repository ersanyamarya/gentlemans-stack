import type { Preview } from "@storybook/react-vite";
import { ThemeProvider } from "../src/theme/context";
import "../src/styles/globals.css";

const preview: Preview = {
	decorators: [
		(Story) => (
			<ThemeProvider>
				<div className="bg-background p-6 text-foreground">
					<Story />
				</div>
			</ThemeProvider>
		),
	],
	parameters: {
		layout: "centered",
		options: { storySort: { method: "alphabetical", order: ["Inputs", "Overlays", "Display"] } },
	},
	tags: ["autodocs"],
};

export default preview;
