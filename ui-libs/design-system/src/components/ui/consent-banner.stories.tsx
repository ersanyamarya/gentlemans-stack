import type { Meta, StoryObj } from "@storybook/react-vite";
import { useCallback, useState } from "react";
import { Button } from "./button";
import type { ConsentBannerProps } from "./consent-banner";
import { ConsentBanner, openConsentSettings } from "./consent-banner";

const meta = { component: ConsentBanner, tags: ["autodocs"], title: "Overlays/ConsentBanner" } satisfies Meta<typeof ConsentBanner>;

export default meta;

type Story = StoryObj<typeof meta>;

const args: ConsentBannerProps = {
	acceptAllLabel: "Accept all",
	description: "We would like to remember a few things in your browser. You can change your mind at any time.",
	items: [{ description: "Counts visits, so we know which pages help.", id: "analytics", title: "Analytics" }],
	onChange: () => undefined,
	rejectAllLabel: "Reject all",
	saveSelectionLabel: "Save selection",
	storageKey: "story-consent-one",
	title: "Cookies",
};

const Demo = (props: ConsentBannerProps) => {
	const { storageKey } = props;
	const [accepted, setAccepted] = useState<string[]>([]);
	const handleOpen = useCallback(() => openConsentSettings(storageKey), [storageKey]);
	return (
		<div className="flex min-h-[32rem] flex-col items-start gap-4">
			<p className="text-sm">Accepted: {accepted.join(", ") || "nothing"}</p>
			<Button onClick={handleOpen} variant="link">
				Cookie settings
			</Button>
			<ConsentBanner {...props} onChange={setAccepted} />
		</div>
	);
};

/** One optional item: accept or reject. "Cookie settings" opens the banner again. */
export const OneItem: Story = { args, render: (props) => <Demo {...props} /> };

/** Several items: each optional one can be picked by itself, and a required one is shown but always on. */
export const SeveralItems: Story = {
	args: {
		...args,
		items: [
			{ description: "Keeps you signed in.", id: "session", required: true, title: "Sign-in" },
			{ description: "Counts visits, so we know which pages help.", id: "analytics", title: "Analytics" },
			{ description: "Plays videos hosted by someone else.", id: "video", title: "Embedded videos" },
		],
		storageKey: "story-consent-many",
	},
	render: (props) => <Demo {...props} />,
};
