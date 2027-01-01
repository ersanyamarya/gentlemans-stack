export type LegalDocument = {
	sections: { heading: string; items?: string[]; paragraphs?: string[] }[];
	title: string;
};
