import type { ReactNode } from "react";

/** Small line glyphs for the landing panels, drawn at one stroke weight on a 16px grid. Decorative only. */
const Glyph = ({ children, className }: { children: ReactNode; className?: string }) => (
	<svg
		aria-hidden="true"
		className={`size-4 shrink-0 ${className ?? ""}`}
		fill="none"
		stroke="currentColor"
		strokeLinecap="round"
		strokeLinejoin="round"
		strokeWidth={1.5}
		viewBox="0 0 16 16"
	>
		{children}
	</svg>
);

export const ArrowGlyph = ({ className }: { className?: string }) => (
	<Glyph className={className}>
		<path d="M3 8h10M9 4l4 4-4 4" />
	</Glyph>
);

export const FolderGlyph = ({ className }: { className?: string }) => (
	<Glyph className={className}>
		<path d="M2 4.5c0-.6.4-1 1-1h3l1.5 1.5H13c.6 0 1 .4 1 1V12c0 .6-.4 1-1 1H3c-.6 0-1-.4-1-1z" />
	</Glyph>
);

export const FileGlyph = ({ className }: { className?: string }) => (
	<Glyph className={className}>
		<path d="M4 2h5l3 3v8.5c0 .3-.2.5-.5.5h-7a.5.5 0 0 1-.5-.5v-11c0-.3.2-.5.5-.5zM9 2v3h3" />
	</Glyph>
);

export const PackageGlyph = ({ className }: { className?: string }) => (
	<Glyph className={className}>
		<path d="M8 2l5.5 3v6L8 14l-5.5-3V5zM2.5 5L8 8l5.5-3M8 8v6" />
	</Glyph>
);

export const SearchGlyph = ({ className }: { className?: string }) => (
	<Glyph className={className}>
		<circle cx="7" cy="7" r="4.25" />
		<path d="M10.25 10.25L13.5 13.5" />
	</Glyph>
);
