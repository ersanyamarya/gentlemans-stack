import type { ChangeEvent, FormEvent, ReactNode, SyntheticEvent } from "react";
import { useEffect, useId, useRef, useState } from "react";
import type { Errors, Fields, QuickStart as QuickStartData } from "../../lib/quick-start";
import {
	AGENT_PROMPT,
	buildQuickStart,
	EMPTY_FIELDS,
	hasErrors,
	normalizeSlug,
	slugFromQuery,
	validate,
} from "../../lib/quick-start";
import { Panel } from "./panel";
import { Terminal } from "./terminal";
import { setQuickStartFields, useQuickStartFields } from "./use-quick-start-fields";

const preventSubmit = (event: FormEvent) => event.preventDefault();

const PRODUCTS = [
	{ detail: "TanStack Start app, Better Auth sign-in, admin area, workspaces and APIs.", name: "Web", value: "web" },
	{
		detail: "Flutter app for iOS, Android, macOS and web, a marketing website, Firebase sign-in, workspaces and APIs.",
		name: "App",
		value: "app",
	},
] as const;

/** What the app product asks of you and does not include. */
const AppNotes = () => (
	<div className="text-muted-foreground border-border rounded-md border p-3 text-sm text-pretty">
		<p className="text-foreground font-medium">The app product, before you start</p>
		<ul className="mt-2 grid list-disc gap-1.5 pl-5">
			<li>You need the Flutter SDK. Sign-in runs on a local Firebase Auth emulator until you connect a project.</li>
			<li>
				Before real users: your own Firebase project, the firebase and flutterfire CLIs, then the app's firebase-setup target.
				Production uses a second Firebase project.
			</li>
			<li>Google and Apple sign-in need steps in the Firebase and Apple consoles. The Android app has no Apple sign-in.</li>
			<li>The privacy policy and terms on the website are drafts with gaps to fill in, not legal advice.</li>
			<li>There are no admin screens: no list of users, no banning, in the app or on the website.</li>
		</ul>
	</div>
);

const DEFAULT_COMMANDS = buildQuickStart(EMPTY_FIELDS) as QuickStartData;

export const INPUT =
	"mt-1.5 block w-full rounded-md border border-muted-foreground bg-background px-3 py-2 font-mono text-sm placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-invalid:border-destructive aria-invalid:border-2";

export const Field = ({
	children,
	error,
	hint,
	id,
	label,
}: {
	children: (props: { "aria-describedby": string; "aria-invalid": boolean; id: string }) => ReactNode;
	error?: string;
	hint?: string;
	id: string;
	label: string;
}) => (
	<div>
		<label className="text-sm font-medium" htmlFor={id}>
			{label}
		</label>
		{children({ "aria-describedby": `${id}-note`, "aria-invalid": Boolean(error), id })}
		{/* One polite region per field: an error replaces the hint, and a screen reader hears it once the typing pauses. */}
		<p
			aria-live="polite"
			className={`mt-1.5 min-h-5 text-sm text-pretty ${error ? "text-destructive-container-foreground" : "text-muted-foreground"}`}
			id={`${id}-note`}
		>
			{error ?? hint}
		</p>
	</div>
);

/**
 * The quick start as a small form: a project name drives every command, in copy-ready blocks. The first render is the `my-app`
 * version, so the prerendered page and a visitor without JavaScript see finished commands. When a field is invalid the last
 * valid commands stay on screen, greyed, with Copy off.
 */
export const QuickStart = () => {
	const ids = { displayName: useId(), orgId: useId(), repo: useId(), slug: useId() };
	const fields = useQuickStartFields();
	const lastGood = useRef<QuickStartData>(DEFAULT_COMMANDS);
	const [open, setOpen] = useState(false);

	const errors: Errors = validate(fields);
	const stale = hasErrors(errors);
	const moreInvalid = Boolean(errors.orgId ?? errors.repo);

	const built = buildQuickStart(fields);
	if (built) {
		lastGood.current = built;
	}
	const good = lastGood.current;
	const update = (next: Fields) => setQuickStartFields(next);
	const on = (key: keyof Fields) => (event: ChangeEvent<HTMLInputElement>) => update({ ...fields, [key]: event.target.value });

	// A `?name=` in the address bar prefills the field. It is read after hydration so the prerendered HTML stays the default.
	useEffect(() => {
		const slug = slugFromQuery(new URLSearchParams(location.search).get("name"));
		if (slug) {
			setQuickStartFields({ ...EMPTY_FIELDS, slug });
		}
	}, []);

	const toggle = (event: SyntheticEvent<HTMLDetailsElement>) => setOpen(event.currentTarget.open);

	const typed = normalizeSlug(fields.slug);

	return (
		<div className="mt-10 grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-12">
			<div className="flex min-w-0 flex-col gap-4 self-start">
				<Panel data-qs-form title="your project">
					<form className="grid gap-5 p-5" noValidate onSubmit={preventSubmit}>
						<fieldset>
							<legend className="text-sm font-medium">Product</legend>
							<div className="mt-1.5 grid gap-2">
								{PRODUCTS.map((product) => (
									<label
										className="border-border has-checked:border-primary flex items-start gap-2.5 rounded-md border px-3 py-2"
										key={product.value}
									>
										<input
											checked={fields.product === product.value}
											className="accent-primary mt-1"
											name="product"
											onChange={() => update({ ...fields, product: product.value })}
											type="radio"
											value={product.value}
										/>
										<span className="text-sm">
											<span className="font-medium">{product.name}</span>
											{product.value === "web" ? <span className="text-primary font-mono"> beta</span> : null}
											<span className="text-muted-foreground block text-pretty">{product.detail}</span>
										</span>
									</label>
								))}
							</div>
						</fieldset>
						{fields.product === "app" && (
							<>
								<label className="flex items-start gap-2.5 text-sm">
									<input
										checked={fields.allowGuests}
										className="accent-primary mt-1"
										name="allow-guests"
										onChange={(event) => update({ ...fields, allowGuests: event.target.checked })}
										type="checkbox"
									/>
									<span>
										<span className="font-medium">Let people use the app without signing in</span>
										<span className="text-muted-foreground block text-pretty">Off by default: sign-in is required.</span>
									</span>
								</label>
								<AppNotes />
							</>
						)}
						<Field
							error={errors.slug}
							hint={!stale && typed !== fields.slug ? `Will be used as ${typed}` : "Lowercase letters, digits and dashes."}
							id={ids.slug}
							label="Project name"
						>
							{(a11y) => (
								<input
									{...a11y}
									autoCapitalize="none"
									autoComplete="off"
									autoCorrect="off"
									className={INPUT}
									name="project-name"
									onChange={on("slug")}
									placeholder="my-app"
									required
									spellCheck={false}
									type="text"
									value={fields.slug}
								/>
							)}
						</Field>
						<details onToggle={toggle} open={open || moreInvalid}>
							<summary className="decoration-border hover:decoration-primary focus-visible:outline-ring w-fit cursor-pointer rounded-sm text-sm font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2">
								More options
							</summary>
							<div className="mt-4 grid gap-5">
								<Field hint="Shown in the app. Defaults to the name in Title Case." id={ids.displayName} label="Display name">
									{(a11y) => (
										<input
											{...a11y}
											autoComplete="off"
											className={INPUT}
											maxLength={60}
											name="display-name"
											onChange={on("displayName")}
											placeholder={good.displayName}
											type="text"
											value={fields.displayName}
										/>
									)}
								</Field>
								<Field
									error={errors.orgId}
									hint={`Reverse-domain id ${fields.product === "app" ? "of your app" : "for apps you add later"}. Defaults to com. plus the name.`}
									id={ids.orgId}
									label="Bundle id prefix"
								>
									{(a11y) => (
										<input
											{...a11y}
											autoCapitalize="none"
											autoComplete="off"
											className={INPUT}
											name="org-id"
											onChange={on("orgId")}
											placeholder={good.orgId}
											spellCheck={false}
											type="text"
											value={fields.orgId}
										/>
									)}
								</Field>
								<Field
									error={errors.repo}
									hint="Optional. Rewrites the stack's GitHub links to yours."
									id={ids.repo}
									label="GitHub repo"
								>
									{(a11y) => (
										<input
											{...a11y}
											autoCapitalize="none"
											autoComplete="off"
											className={INPUT}
											name="repo"
											onChange={on("repo")}
											placeholder="owner/name"
											spellCheck={false}
											type="text"
											value={fields.repo}
										/>
									)}
								</Field>
							</div>
						</details>
					</form>
				</Panel>
				<p className="text-muted-foreground text-sm text-pretty">
					Or paste this into your coding agent, such as Claude Code or OpenCode, and say what you want to build.
				</p>
				<Terminal lines={AGENT_PROMPT} shell={false} title="prompt for your agent" />
			</div>

			<div className="flex min-w-0 flex-col gap-4">
				{stale && (
					<p className="text-muted-foreground text-sm text-pretty">
						The commands below are for the last valid name. Fix the field to copy new ones.
					</p>
				)}
				{good.blocks.map((block) => (
					<Terminal disabled={stale} key={block.title} lines={block.lines} title={block.title} />
				))}
			</div>
		</div>
	);
};
