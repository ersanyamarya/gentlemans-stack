import { spawnSync } from "node:child_process";

/** What a program printed and how it ended. `error` is set when the program could not be started at all. */
export type ProgramResult = { error?: string; status: number | null; stderr: string; stdout: string };

/** Runs one program without a shell. Device code takes one of these, so tests can answer without Xcode. */
export type ProgramRunner = (command: string, args: readonly string[]) => ProgramResult;

export const runProgram: ProgramRunner = (command, args) => {
	const result = spawnSync(command, [...args], { encoding: "utf-8" });
	return {
		...(result.error === undefined ? {} : { error: result.error.message }),
		status: result.status,
		stderr: result.stderr ?? "",
		stdout: result.stdout ?? "",
	};
};

/** The terminal the tool runs in, named in the permission messages of SPEC 5.3. */
export const terminalName = (): string => process.env.TERM_PROGRAM ?? "your terminal";
