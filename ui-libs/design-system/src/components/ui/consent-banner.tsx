import type { ReactNode } from "react";
import { useCallback, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { cn } from "../../lib/utils";
import { Button } from "./button";
import { Checkbox } from "./checkbox";
import { Label } from "./label";

const SETTINGS_EVENT = "design-system:consent-settings";

export type ConsentItem = {
	description?: string;
	id: string;
	/** Always on: shown so people know about it, never a choice. */
	required?: boolean;
	title: string;
};

export type ConsentBannerProps = {
	acceptAllLabel: string;
	className?: string;
	/** What is asked and why. Put the link to the privacy page here. */
	description: ReactNode;
	/** What the visitor decides on. Adding an optional item later asks everyone again. */
	items: readonly ConsentItem[];
	/**
	 * Gets the ids that may run now, required ones included. Called once on load, with the stored choice or only the required
	 * ids while there is none, and again after every decision.
	 */
	onChange: (acceptedIds: string[]) => void;
	rejectAllLabel: string;
	/** Shown only with more than one optional item. */
	saveSelectionLabel: string;
	/** The localStorage key the choice is kept under. */
	storageKey: string;
	title: string;
};

/** `asked` is what the visitor was asked about, so an item added later counts as undecided. */
type StoredConsent = { accepted: string[]; asked: string[] };

const isStringArray = (value: unknown): value is string[] =>
	Array.isArray(value) && value.every((entry) => typeof entry === "string");

// Storage throws when the browser blocks site data, and anyone can edit what is in it. Both count as "no choice yet".
const readConsent = (storageKey: string): StoredConsent | null => {
	try {
		const stored: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? "null");
		if (stored && typeof stored === "object" && "accepted" in stored && "asked" in stored) {
			const { accepted, asked } = stored;
			return isStringArray(accepted) && isStringArray(asked) ? { accepted, asked } : null;
		}
	} catch {
		// Fall through: ask.
	}
	return null;
};

const writeConsent = (storageKey: string, consent: StoredConsent) => {
	try {
		window.localStorage.setItem(storageKey, JSON.stringify(consent));
	} catch {
		// The choice holds until the page is left; the next visit asks again.
	}
};

/** Shows the banner with this `storageKey` again, for a "Cookie settings" link: withdrawing must be as easy as accepting. */
export const openConsentSettings = (storageKey: string) => {
	window.dispatchEvent(new CustomEvent(SETTINGS_EVENT, { detail: storageKey }));
};

type ItemRowProps = { checked: boolean; item: ConsentItem; onCheckedChange: (id: string, checked: boolean) => void };

const ItemRow = ({ checked, item, onCheckedChange }: ItemRowProps) => {
	const id = useId();
	const handleChange = useCallback(
		(next: boolean | "indeterminate") => onCheckedChange(item.id, next === true),
		[item.id, onCheckedChange]
	);
	return (
		<li className="flex items-start gap-3">
			<Checkbox
				aria-describedby={item.description ? `${id}-description` : undefined}
				checked={checked}
				className="mt-0.5"
				disabled={item.required}
				id={id}
				onCheckedChange={handleChange}
			/>
			<div className="flex min-w-0 flex-col gap-1">
				<Label htmlFor={id}>{item.title}</Label>
				{item.description ? (
					<p className="text-muted-foreground text-sm" id={`${id}-description`}>
						{item.description}
					</p>
				) : null}
			</div>
		</li>
	);
};

/**
 * Asks for consent and remembers the answer. It knows nothing about what the consent is for: `onChange` gets the accepted ids and
 * the app turns things on or off. It renders nothing on the server and while there is a choice. Mount it once per `storageKey`.
 */
export const ConsentBanner = ({
	acceptAllLabel,
	className,
	description,
	items,
	onChange,
	rejectAllLabel,
	saveSelectionLabel,
	storageKey,
	title,
}: ConsentBannerProps) => {
	const titleId = useId();
	const banner = useRef<HTMLElement>(null);
	const openedFrom = useRef<Element | null>(null);
	const [open, setOpen] = useState(false);
	const [accepted, setAccepted] = useState<readonly string[]>([]);

	const optional = items.filter((item) => !item.required).map(({ id }) => id);
	const canSelect = optional.length > 1;

	const report = (chosen: readonly string[]) =>
		onChange(items.filter((item) => item.required || chosen.includes(item.id)).map(({ id }) => id));

	const load = useEffectEvent(() => {
		const stored = readConsent(storageKey);
		const decided = optional.every((id) => stored?.asked.includes(id));
		// An answer from before an item was added is no answer to the new question, so nothing runs on it.
		const chosen = decided && stored ? stored.accepted : [];
		setAccepted(chosen);
		setOpen(!decided);
		report(chosen);
	});

	// biome-ignore lint/correctness/useExhaustiveDependencies: another key is another choice, so it is read again
	useEffect(() => load(), [storageKey]);

	useEffect(() => {
		const handleOpen = (event: Event) => {
			if ((event as CustomEvent<string>).detail === storageKey) {
				openedFrom.current = document.activeElement;
				setOpen(true);
				// Already on screen: there is no opening for the effect below to react to.
				banner.current?.focus();
			}
		};
		window.addEventListener(SETTINGS_EVENT, handleOpen);
		return () => window.removeEventListener(SETTINGS_EVENT, handleOpen);
	}, [storageKey]);

	// Someone who asked for the settings is taken to them. On a first visit the banner never steals the focus.
	useEffect(() => {
		if (open && openedFrom.current) {
			banner.current?.focus();
		}
	}, [open]);

	const decide = (chosen: readonly string[]) => {
		writeConsent(storageKey, { accepted: [...chosen], asked: optional });
		setAccepted(chosen);
		setOpen(false);
		if (openedFrom.current instanceof HTMLElement) {
			openedFrom.current.focus();
		}
		openedFrom.current = null;
		report(chosen);
	};

	const handleCheckedChange = useCallback(
		(id: string, checked: boolean) =>
			setAccepted((current) => (checked ? [...current, id] : current.filter((entry) => entry !== id))),
		[]
	);

	if (!open) {
		return null;
	}

	return (
		<section
			aria-labelledby={titleId}
			className={cn(
				"bg-card text-card-foreground fixed inset-x-4 bottom-4 z-50 mx-auto flex max-h-[calc(100dvh-2rem)] max-w-xl flex-col gap-4 overflow-y-auto rounded-xl border p-4 shadow-lg outline-none sm:p-6",
				className
			)}
			data-slot="consent-banner"
			ref={banner}
			tabIndex={-1}
		>
			<div className="flex flex-col gap-2">
				<h2 className="font-semibold" id={titleId}>
					{title}
				</h2>
				<div className="text-muted-foreground text-sm">{description}</div>
			</div>
			{canSelect ? (
				<ul className="flex flex-col gap-3">
					{items.map((item) => (
						<ItemRow
							checked={item.required || accepted.includes(item.id)}
							item={item}
							key={item.id}
							onCheckedChange={handleCheckedChange}
						/>
					))}
				</ul>
			) : (
				<dl className="flex flex-col gap-3 text-sm">
					{items.map((item) => (
						<div key={item.id}>
							<dt className="font-medium">{item.title}</dt>
							{item.description ? <dd className="text-muted-foreground">{item.description}</dd> : null}
						</div>
					))}
				</dl>
			)}
			{/* Same size and look for both answers: a quieter Reject would push people to Accept. */}
			<div className="flex flex-wrap gap-2 *:flex-1">
				<Button onClick={() => decide([])} type="button">
					{rejectAllLabel}
				</Button>
				<Button onClick={() => decide(optional)} type="button">
					{acceptAllLabel}
				</Button>
				{canSelect ? (
					<Button className="basis-full" onClick={() => decide(accepted)} type="button" variant="outline">
						{saveSelectionLabel}
					</Button>
				) : null}
			</div>
		</section>
	);
};
