import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { SectionNav } from "./section-nav";

const meta = { component: SectionNav, title: "Navigation/SectionNav" } satisfies Meta<typeof SectionNav>;

export default meta;

type Story = StoryObj<typeof meta>;

const items = [
	{ id: "profile", label: "Profile" },
	{ id: "security", label: "Security" },
	{ id: "sessions", label: "Sessions" },
	{ id: "accounts", label: "Accounts" },
	{ id: "delete", label: "Delete account" },
] as const;

const Demo = () => {
	const [value, setValue] = useState<(typeof items)[number]["id"]>("profile");

	return (
		<div className="grid w-[40rem] gap-8 lg:grid-cols-[13rem_1fr]">
			<SectionNav ariaLabel="Account sections" items={items} onValueChange={setValue} value={value} />
			<p className="text-muted-foreground text-sm">Section: {value}</p>
		</div>
	);
};

/** Text-only, a raised plate for the current section; a scrolling row below `lg`. Use it beside the page content, not in the app sidebar. */
export const Default: Story = {
	args: { ariaLabel: "Account sections", items, onValueChange: () => undefined, value: "profile" },
	render: () => <Demo />,
};
