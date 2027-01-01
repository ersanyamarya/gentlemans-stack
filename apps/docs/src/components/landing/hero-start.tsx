import { Link } from "@tanstack/react-router";
import type { ChangeEvent, FormEvent } from "react";
import { useId, useRef } from "react";
import type { QuickStart as QuickStartData } from "../../lib/quick-start";
import { buildQuickStart, hasErrors, normalizeSlug, validate } from "../../lib/quick-start";
import { Panel } from "./panel";
import { Field, INPUT } from "./quick-start";
import { goToStart } from "./scroll-to-start";
import { setQuickStartFields, useQuickStartFields } from "./use-quick-start-fields";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/**
 * The hero's one action: name the project, then jump to the commands. The field is the same one the quick start below uses, so
 * the name carries over. The line under it says what the name becomes.
 */
export const HeroStart = () => {
	const id = useId();
	const fields = useQuickStartFields();
	const lastGood = useRef<QuickStartData | undefined>(undefined);
	const built = buildQuickStart(fields);
	if (built) {
		lastGood.current = built;
	}
	const slug = (built ?? lastGood.current)?.slug ?? normalizeSlug(fields.slug);
	const error = validate(fields).slug;
	const stale = hasErrors(validate(fields));

	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (!stale) {
			goToStart();
		}
	};
	const rename = (event: ChangeEvent<HTMLInputElement>) => setQuickStartFields({ ...fields, slug: event.target.value });

	return (
		<Panel data-reveal title="start here">
			<form className="grid gap-5 p-5 md:p-6" noValidate onSubmit={submit}>
				<p className="text-muted-foreground text-sm">
					A mobile app, or a web app in <span className="text-primary font-mono">beta</span>. Choose below.
				</p>
				<Field
					error={error}
					hint={
						error
							? undefined
							: `Creates ${slug}/ with ${fields.product === "app" ? `the app ${slug}-mobile` : `the web app ${slug}-web-app`}.`
					}
					id={id}
					label="Name your project"
				>
					{(a11y) => (
						<input
							{...a11y}
							autoCapitalize="none"
							autoComplete="off"
							autoCorrect="off"
							className={INPUT}
							name="hero-project-name"
							onChange={rename}
							placeholder="my-app"
							required
							spellCheck={false}
							type="text"
							value={fields.slug}
						/>
					)}
				</Field>
				<div className="flex flex-wrap items-center gap-x-5 gap-y-3">
					<button
						className={`bg-primary text-primary-foreground enabled:hover:bg-primary/90 inline-flex items-center gap-2 rounded-lg px-6 py-3 text-base font-semibold transition-colors disabled:opacity-50 ${FOCUS}`}
						disabled={stale}
						type="submit"
					>
						Show my commands
						<svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 16 16">
							<path
								d="M8 3v10m0 0 4-4m-4 4L4 9"
								stroke="currentColor"
								strokeLinecap="round"
								strokeLinejoin="round"
								strokeWidth="1.75"
							/>
						</svg>
					</button>
					<Link
						className={`text-muted-foreground decoration-border hover:text-foreground rounded-sm text-sm underline underline-offset-4 ${FOCUS}`}
						params={{ _splat: "overview" }}
						to="/docs/$"
					>
						Read the docs first
					</Link>
				</div>
			</form>
		</Panel>
	);
};
