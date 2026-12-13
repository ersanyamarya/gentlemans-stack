import { Badge, Button, Card, Input, Tabs, TabsList, TabsTrigger } from "@gentlemans-stack/design-system";
import { Check, Mail, Plus, Smartphone } from "lucide-react";
import type { CSSProperties } from "react";
import { useCallback, useMemo, useState } from "react";
import { m } from "../../paraglide/messages.js";

const SIGNALS = [
	{ hex: "#0A7A3C", id: "green", label: () => m.landing_color_green() },
	{ hex: "#C2410C", id: "orange", label: () => m.landing_color_orange() },
	{ hex: "#1D4ED8", id: "cobalt", label: () => m.landing_color_cobalt() },
	{ hex: "#6D28D9", id: "violet", label: () => m.landing_color_violet() },
	{ hex: "#BE123C", id: "rose", label: () => m.landing_color_rose() },
] as const;

const CORNERS = { default: 8, round: 16, sharp: 2 } as const;
type Corner = keyof typeof CORNERS;

const isCorner = (value: string): value is Corner => value in CORNERS;

type Signal = (typeof SIGNALS)[number];

const SignalButton = ({ active, item, onSelect }: { active: boolean; item: Signal; onSelect: (id: Signal["id"]) => void }) => {
	const handleClick = useCallback(() => onSelect(item.id), [item.id, onSelect]);

	return (
		<button
			aria-label={item.label()}
			aria-pressed={active}
			className="border-foreground/20 ring-offset-card focus-visible:ring-ring aria-pressed:ring-foreground flex size-8 items-center justify-center rounded-full border ring-offset-2 transition-shadow outline-none focus-visible:ring-2 aria-pressed:ring-2"
			onClick={handleClick}
			style={{ background: item.hex }}
			type="button"
		>
			{active ? <Check className="size-4 text-white" /> : null}
		</button>
	);
};

/** The web card is the real design-system components; only the two CSS variables the tokens generate are overridden. */
const WebPreview = () => (
	<Card className="gap-4 p-5">
		<div className="flex items-center justify-between">
			<span className="font-semibold">{m.landing_preview_title()}</span>
			<Badge>{m.landing_rebrand_web()}</Badge>
		</div>
		<p className="text-muted-foreground text-sm">{m.landing_preview_body()}</p>
		<Input aria-label={m.landing_preview_field()} placeholder="teammate@company.com" readOnly tabIndex={-1} />
		<Button tabIndex={-1}>{m.landing_preview_action()}</Button>
	</Card>
);

/** A hand-drawn Flutter screen: the app bar, a list row and the action button read the same two tokens. */
const PhonePreview = ({ radius, signal }: { radius: number; signal: string }) => (
	<div
		className="border-foreground/80 bg-background mx-auto flex h-72 w-44 flex-col overflow-hidden border-4 shadow-md"
		style={{ borderRadius: radius + 16 }}
	>
		<div className="flex h-10 items-center gap-2 px-3 text-xs text-white" style={{ background: signal }}>
			<Smartphone className="size-3.5" />
			<span className="font-medium">{m.landing_preview_title()}</span>
		</div>
		<div className="flex flex-1 flex-col gap-2 p-3">
			{[0, 1].map((row) => (
				<div className="bg-card flex items-center gap-2 border p-2" key={row} style={{ borderRadius: radius }}>
					<span className="size-5 shrink-0" style={{ background: signal, borderRadius: radius / 2 }} />
					<span className="bg-muted-foreground/30 h-2 flex-1 rounded-full" />
				</div>
			))}
		</div>
		<div className="flex justify-end p-3">
			<span
				className="flex size-10 items-center justify-center text-white shadow-sm"
				style={{ background: signal, borderRadius: radius + 4 }}
			>
				<Plus className="size-4" />
			</span>
		</div>
	</div>
);

/** An email: literal hex values, because mail clients cannot read CSS variables. */
const EmailPreview = ({ radius, signal }: { radius: number; signal: string }) => (
	<div className="bg-card flex flex-col gap-3 border p-5 shadow-sm" style={{ borderRadius: radius + 4 }}>
		<div className="text-muted-foreground flex items-center gap-2 text-xs">
			<Mail className="size-3.5" />
			<span>{m.landing_rebrand_email()}</span>
		</div>
		<span className="font-semibold">{m.landing_preview_title()}</span>
		<p className="text-muted-foreground text-sm">{m.landing_preview_body()}</p>
		<span
			className="inline-flex w-fit items-center px-4 py-2 text-sm font-medium text-white"
			style={{ background: signal, borderRadius: radius }}
		>
			{m.landing_preview_action()}
		</span>
	</div>
);

export const RebrandStage = () => {
	const [signalId, setSignalId] = useState<Signal["id"]>("green");
	const [corner, setCorner] = useState<Corner>("default");
	const signal = SIGNALS.find((item) => item.id === signalId)?.hex ?? SIGNALS[0].hex;
	const radius = CORNERS[corner];
	const handleCorner = useCallback((value: string) => {
		if (isCorner(value)) {
			setCorner(value);
		}
	}, []);
	const themed = useMemo(
		() =>
			({ "--primary": signal, "--primary-foreground": "#FFFFFF", "--radius": `${radius}px`, "--ring": signal }) as CSSProperties,
		[radius, signal]
	);

	return (
		<section aria-labelledby="rebrand-title" className="flex flex-col gap-6">
			<div className="flex flex-col gap-1">
				<h2 className="text-2xl font-semibold tracking-tight" id="rebrand-title">
					{m.landing_rebrand_title()}
				</h2>
				<p className="text-muted-foreground">{m.landing_rebrand_hint()}</p>
			</div>
			<div className="bg-border grid gap-px overflow-hidden rounded-xl border lg:grid-cols-[18rem_1fr]" style={themed}>
				<div className="bg-card flex flex-col gap-6 p-6">
					<fieldset className="flex flex-col gap-3">
						<legend className="mb-3 text-sm font-medium">{m.landing_rebrand_color()}</legend>
						<div className="flex gap-2">
							{SIGNALS.map((item) => (
								<SignalButton active={item.id === signalId} item={item} key={item.id} onSelect={setSignalId} />
							))}
						</div>
					</fieldset>
					<div className="flex flex-col gap-3">
						<span className="text-sm font-medium">{m.landing_rebrand_corners()}</span>
						<Tabs onValueChange={handleCorner} value={corner}>
							<TabsList>
								<TabsTrigger value="sharp">{m.landing_rebrand_sharp()}</TabsTrigger>
								<TabsTrigger value="default">{m.landing_rebrand_default()}</TabsTrigger>
								<TabsTrigger value="round">{m.landing_rebrand_round()}</TabsTrigger>
							</TabsList>
						</Tabs>
					</div>
					<div className="flex flex-col gap-2">
						<pre className="bg-muted overflow-x-auto rounded-md p-3 text-xs leading-relaxed">
							<code>{`"accent": "${signal}",\n"radius": { "control": ${radius} }`}</code>
						</pre>
						<span className="text-muted-foreground text-xs">{m.landing_rebrand_command()}</span>
						<code className="bg-muted rounded-md px-2 py-1.5 text-xs">pnpm nx run design-tokens:generate</code>
					</div>
				</div>
				<div className="bg-muted/60 grid items-start gap-6 p-6 md:grid-cols-[1fr_11rem_1fr]">
					<WebPreview />
					<PhonePreview radius={radius} signal={signal} />
					<EmailPreview radius={radius} signal={signal} />
				</div>
			</div>
		</section>
	);
};
