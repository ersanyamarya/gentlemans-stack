import { createServer } from "node:net";

const canListen = ({ host, port }: { host: string; port: number }) =>
	new Promise<boolean>((resolve) => {
		const probe = createServer();
		probe.once("error", () => resolve(false));
		probe.listen(port, host, () => probe.close(() => resolve(true)));
	});

/**
 * The first port from `from` upward that `host` can listen on, so a taken port falls through to the next one.
 * `exclude` lists ports already chosen for something else that is not listening yet.
 */
export const findFreePort = async ({
	attempts = 50,
	exclude = [],
	from,
	host,
}: {
	attempts?: number;
	exclude?: readonly number[];
	from: number;
	host: string;
}): Promise<number> => {
	for (let port = from; port < from + attempts; port += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: ports are tried in order and the first free one wins
		if (!exclude.includes(port) && (await canListen({ host, port }))) {
			return port;
		}
	}
	throw new Error(`No free port in ${from}-${from + attempts - 1} on ${host}`);
};
