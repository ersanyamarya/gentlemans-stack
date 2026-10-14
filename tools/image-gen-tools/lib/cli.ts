// The shared help module (scripts/lib/help.mjs) is plain JS: its option types are inferred as `never[]`. This wrapper
// types the one shape every script in this tool passes.
import { isHelpRequested as isHelp, printHelp as printUntyped } from "../../../scripts/lib/help.mjs";

export type HelpSpec = {
	readonly description: string;
	readonly options?: readonly { readonly description: string; readonly flag: string }[];
	readonly usage: string;
};

export const isHelpRequested = (args: readonly string[]): boolean => isHelp(args);

export const printHelp = (spec: HelpSpec): void => (printUntyped as (spec: HelpSpec) => void)(spec);
