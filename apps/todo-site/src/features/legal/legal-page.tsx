import type { SiteConfig } from "../../lib/site-config";
import { m } from "../../paraglide/messages.js";
import { SiteLayout } from "../site/site-layout";
import type { LegalDocument } from "./types";

const GAP = /(?<gap>\[[^\]]+\])/u;

/** A `[…]` in a legal text is a gap the operator has to fill in. It is marked so that it cannot be missed. */
const withGaps = (text: string) =>
	text.split(GAP).map((part, index) =>
		part.startsWith("[") ? (
			// biome-ignore lint/suspicious/noArrayIndexKey: the parts of a fixed text never move
			<mark className="bg-muted text-foreground rounded px-1 font-medium" key={index}>
				{part}
			</mark>
		) : (
			part
		)
	);

export const LegalPage = ({ config, document }: { config: SiteConfig; document: LegalDocument }) => (
	<SiteLayout supportEmail={config.supportEmail}>
		<h1 className="text-3xl font-bold tracking-tight">{document.title}</h1>
		<p className="rounded-md border p-3 text-sm" role="note">
			{m.legal_draft()}
		</p>
		{document.sections.map(({ heading, items, paragraphs }) => (
			<section className="flex flex-col gap-3" key={heading}>
				<h2 className="text-xl font-semibold">{heading}</h2>
				{paragraphs?.map((paragraph) => (
					<p className="leading-7" key={paragraph}>
						{withGaps(paragraph)}
					</p>
				))}
				{items ? (
					<ul className="list-disc pl-6 leading-7">
						{items.map((item) => (
							<li key={item}>{withGaps(item)}</li>
						))}
					</ul>
				) : null}
			</section>
		))}
	</SiteLayout>
);
