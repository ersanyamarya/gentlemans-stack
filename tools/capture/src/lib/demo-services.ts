import net from "node:net";
import path from "node:path";
import type { ServiceConfig } from "./config/index.ts";
import type { RunningCommand, Stream } from "./run-command.ts";
import { describeExit, startCommand } from "./run-command.ts";

export type EnvLayer = Readonly<Record<string, null | string | undefined>>;

/** Merge environment layers on top of `base`; a `null` value removes the variable. */
export const mergeEnv = (base: NodeJS.ProcessEnv, ...layers: readonly EnvLayer[]): NodeJS.ProcessEnv => {
	const result: NodeJS.ProcessEnv = { ...base };
	for (const layer of layers) {
		for (const [key, value] of Object.entries(layer)) {
			if (value === null || value === undefined) {
				delete result[key];
			} else {
				result[key] = value;
			}
		}
	}
	return result;
};

const URL_PROTOCOLS = new Set(["http:", "https:", "ws:", "wss:"]);

/** The port a URL uses when it names none. */
const DEFAULT_PORTS: Record<string, number> = { "https:": 443, "wss:": 443 };

/** Ports of the local URLs in an environment map, and of a ready URL. */
export const servicePorts = (service: ServiceConfig, demoEnv: EnvLayer = {}): number[] => {
	const ports = new Set<number>(service.ports);
	const addUrl = (value: string): void => {
		let url: URL;
		try {
			url = new URL(value);
		} catch {
			return;
		}
		if (!URL_PROTOCOLS.has(url.protocol)) {
			return;
		}
		const port = url.port === "" ? (DEFAULT_PORTS[url.protocol] ?? 80) : Number(url.port);
		if (Number.isInteger(port) && port >= 1 && port <= 65_535) {
			ports.add(port);
		}
	};
	for (const value of Object.values(demoEnv)) {
		if (typeof value === "string") {
			addUrl(value);
		}
	}
	for (const value of Object.values(service.env)) {
		if (typeof value === "string") {
			addUrl(value);
		}
	}
	if ("url" in service.ready) {
		addUrl(service.ready.url);
	}
	return [...ports];
};

const connectBusy = (port: number, host: string): Promise<boolean> =>
	new Promise((resolve) => {
		const socket = net.connect({ host, port });
		let done = false;
		const finish = (busy: boolean): void => {
			if (done) {
				return;
			}
			done = true;
			socket.destroy();
			resolve(busy);
		};
		socket.setTimeout(300, () => finish(true));
		socket.once("connect", () => finish(true));
		socket.once("error", () => finish(false));
	});

const bindBusy = (port: number): Promise<boolean> =>
	new Promise((resolve) => {
		const server = net.createServer();
		server.unref();
		server.once("error", (error: NodeJS.ErrnoException) => {
			resolve(error.code === "EADDRINUSE");
		});
		server.listen({ host: "127.0.0.1", port }, () => {
			server.close(() => resolve(false));
		});
	});

/** Whether nothing is listening on `port` on this computer. */
export const portIsFree = async (port: number): Promise<boolean> => {
	if (await bindBusy(port)) {
		return false;
	}
	if (await connectBusy(port, "127.0.0.1")) {
		return false;
	}
	return !(await connectBusy(port, "::1"));
};

/** Whether a URL answers with status 200 to 399. */
export const urlAnswers = async (url: string): Promise<boolean> => {
	try {
		const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
		await response.body?.cancel();
		return response.status >= 200 && response.status <= 399;
	} catch {
		return false;
	}
};

export type RunningServices = {
	readonly commands: readonly string[];
	/** The first service that stopped on its own during the capture, if any. */
	problem: () => string | null;
	/** Stop every service in reverse order: SIGTERM to its group, 10 s, SIGKILL. */
	stop: () => Promise<void>;
};

export type StartDemoServicesOptions = {
	demoEnv?: EnvLayer;
	/** Injected port check for tests. */
	isPortFree?: (port: number) => Promise<boolean>;
	/** Injected URL check for tests. */
	urlReady?: (url: string) => Promise<boolean>;
	log?: (line: string, service: number) => void;
	root: string;
	services: readonly ServiceConfig[];
	signal?: AbortSignal;
};

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export const abortError = (): Error => Object.assign(new Error("capture stopped"), { name: "AbortError" });

const isAborted = (signal: AbortSignal | undefined): boolean => signal?.aborted === true;

const isAbortError = (error: unknown): boolean =>
	typeof error === "object" && error !== null && "name" in error && (error as { name?: unknown }).name === "AbortError";

type StartedService = { command: string; running: RunningCommand };

/** What every service start shares: the run's options, the services started so far, and whether a stop has begun. */
type StartContext = {
	aborted: Promise<{ kind: "aborted" }>;
	demoEnv: EnvLayer;
	failures: string[];
	isPortFree: (port: number) => Promise<boolean>;
	log: StartDemoServicesOptions["log"];
	root: string;
	signal: AbortSignal | undefined;
	started: StartedService[];
	stopping: { value: boolean };
	urlReady: (url: string) => Promise<boolean>;
};

/** Every local port of a service must be free before it starts; the first busy one stops the run and is named. */
const checkPorts = async (service: ServiceConfig, context: StartContext): Promise<void> => {
	for (const port of servicePorts(service, context.demoEnv)) {
		if (isAborted(context.signal)) {
			throw abortError();
		}
		// biome-ignore lint/performance/noAwaitInLoops: ports are checked one at a time, so the first busy port is the one reported
		if (!(await context.isPortFree(port))) {
			throw new Error(`Port ${port} is already in use, so "${service.command}" cannot start. Stop the other program first.`);
		}
	}
};

/** Polls a URL every 100 ms until it answers, or until `done` says to stop. */
const pollUrl = async (
	url: string,
	urlReady: (url: string) => Promise<boolean>,
	done: () => boolean,
	markReady: () => void
): Promise<void> => {
	while (!done()) {
		// biome-ignore lint/performance/noAwaitInLoops: one poll at a time, 100 ms apart
		if (await urlReady(url)) {
			markReady();
			return;
		}
		await sleep(100);
	}
};

/** Starts one service and waits until it is ready; throws with the reason when it is not. */
const startService = async (service: ServiceConfig, index: number, context: StartContext): Promise<void> => {
	await checkPorts(service, context);
	if (isAborted(context.signal)) {
		throw abortError();
	}

	const env = mergeEnv(process.env, context.demoEnv, service.env);
	const { ready } = service;
	const waitingFor = "log" in ready ? ready.log : ready.url;
	let readyNow = false;
	// Set once this service has ended, so a URL poll for it stops instead of running on.
	let serviceEnded = false;
	let resolveReady: (() => void) | undefined;
	const readyPromise = new Promise<void>((resolve) => {
		resolveReady = resolve;
	});

	// What it printed last says why it stopped; nothing else shows it unless the caller logs.
	const lastLines: string[] = [];
	const running = startCommand({
		...(service.args === undefined ? {} : { args: service.args }),
		command: service.command,
		cwd: path.resolve(context.root, service.cwd),
		env,
		killGraceMs: 10_000,
		onLine: (line: string, _stream: Stream) => {
			context.log?.(line, index);
			lastLines.push(line);
			if (lastLines.length > 15) {
				lastLines.shift();
			}
			if ("log" in ready && !readyNow && line.includes(ready.log)) {
				readyNow = true;
				resolveReady?.();
			}
		},
	});

	const exitBeforeReady = running.done.then((exit): { kind: "ended"; message: string } | undefined => {
		serviceEnded = true;
		if (readyNow || context.stopping.value) {
			return undefined;
		}
		const said = lastLines.map((line) => `\n  ${line}`).join("");
		return { kind: "ended", message: `"${service.command}" stopped with ${describeExit(exit)} before it was ready${said}` };
	});

	if ("url" in ready) {
		void pollUrl(
			ready.url,
			context.urlReady,
			() => readyNow || context.stopping.value || serviceEnded,
			() => {
				if (!readyNow) {
					readyNow = true;
					resolveReady?.();
				}
			}
		);
	}

	let timeoutTimer: NodeJS.Timeout | undefined;
	const timeout = new Promise<{ kind: "timeout" }>((resolve) => {
		timeoutTimer = setTimeout(() => resolve({ kind: "timeout" }), service.timeoutMs);
	});

	const outcome = await Promise.race([
		readyPromise.then(() => ({ kind: "ready" as const })),
		exitBeforeReady.then((ended) => (ended === undefined ? new Promise<never>(() => undefined) : ended)),
		timeout,
		context.aborted,
	]);

	if (timeoutTimer !== undefined) {
		clearTimeout(timeoutTimer);
	}

	if (outcome.kind === "aborted" || isAborted(context.signal)) {
		running.stop();
		await running.done;
		throw abortError();
	}
	if (outcome.kind !== "ready") {
		running.stop();
		await running.done;
		if (outcome.kind === "timeout") {
			throw new Error(`"${service.command}" was not ready within ${service.timeoutMs} ms (waiting for ${waitingFor})`);
		}
		throw new Error(outcome.message);
	}

	context.started.push({ command: service.command, running });
	void running.done.then((exit) => {
		if (!context.stopping.value) {
			context.failures.push(`"${service.command}" stopped during the capture (${describeExit(exit)})`);
		}
	});
};

/**
 * Starts the demo services in order and waits until each is ready. A service that is not ready in time, ends before
 * it is ready, or uses a busy port stops the ones already started and throws. Services are stopped in reverse order.
 */
export const startDemoServices = async (options: StartDemoServicesOptions): Promise<RunningServices> => {
	const { demoEnv = {}, root, services, signal } = options;
	if (isAborted(signal)) {
		throw abortError();
	}
	let resolveAbort: (() => void) | undefined;
	const aborted = new Promise<{ kind: "aborted" }>((resolve) => {
		resolveAbort = () => resolve({ kind: "aborted" });
	});
	const onAbort = (): void => resolveAbort?.();
	signal?.addEventListener("abort", onAbort, { once: true });

	const context: StartContext = {
		aborted,
		demoEnv,
		failures: [],
		isPortFree: options.isPortFree ?? portIsFree,
		log: options.log,
		root,
		signal,
		started: [],
		stopping: { value: false },
		urlReady: options.urlReady ?? urlAnswers,
	};

	const stopStarted = async (): Promise<void> => {
		context.stopping.value = true;
		while (context.started.length > 0) {
			const item = context.started.pop();
			if (item === undefined) {
				break;
			}
			item.running.stop();
			// biome-ignore lint/performance/noAwaitInLoops: each service is stopped and waited for before the previous one, in reverse order
			await item.running.done;
		}
	};

	try {
		for (const [index, service] of services.entries()) {
			// biome-ignore lint/performance/noAwaitInLoops: services start one after another; each must be ready before the next starts
			await startService(service, index, context);
		}
	} catch (error) {
		await stopStarted();
		if (isAborted(signal) && !isAbortError(error)) {
			throw abortError();
		}
		throw error;
	} finally {
		signal?.removeEventListener("abort", onAbort);
	}

	return {
		commands: context.started.map((item) => item.command),
		problem: () => context.failures[0] ?? null,
		stop: stopStarted,
	};
};
