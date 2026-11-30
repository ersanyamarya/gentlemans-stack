import { loader, type MetaData, type VirtualFile } from "fumadocs-core/source";
import { toFumadocsSource } from "fumadocs-mdx/runtime/server";
import { docs, reference } from "../../.source/server";
import { REFERENCE_GROUPS, referencePath } from "./reference-path";

const referencePages = toFumadocsSource(reference, []).files.flatMap((file) =>
	file.type === "page" ? [{ ...file, path: referencePath(file.path) }] : []
);

type ReferencePage = (typeof referencePages)[number]["data"];

const referenceFiles: VirtualFile<{ metaData: MetaData; pageData: ReferencePage }>[] = [
	...referencePages,
	{
		data: { pages: ["overview", ...Object.keys(REFERENCE_GROUPS), "local-infra"], title: "Reference" },
		path: "reference/meta.json",
		type: "meta",
	},
	...Object.entries(REFERENCE_GROUPS).map(([group, title]) => ({
		data: { title },
		path: `reference/${group}/meta.json`,
		type: "meta" as const,
	})),
];

export const source = loader({
	baseUrl: "/docs",
	source: { docs: docs.toFumadocsSource(), reference: { files: referenceFiles } },
});
