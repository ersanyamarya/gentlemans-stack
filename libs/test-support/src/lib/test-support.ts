import { os } from "@orpc/server";
import { ObjectId } from "bson";
import type { Mock } from "vitest";
import { vi } from "vitest";

type Callable = (...args: never[]) => unknown;

type MethodKeys<T> = {
	[K in keyof T]-?: T[K] extends Callable ? K : never;
}[keyof T];

type MethodMock<T> = T extends (...args: infer Args) => infer Result ? Mock<(...args: Args) => Result> : never;

/** A Vitest mock for every callable property selected from a dependency contract. */
export type DependencyDouble<T> = {
	[K in MethodKeys<T>]: MethodMock<T[K]>;
};

/** Structural logger spies used without initializing a production logger. */
export type RequestLoggerDouble = {
	appendStep: Mock;
	error: Mock;
	info: Mock;
	set: Mock;
	setContext: Mock;
	setUser: Mock;
	warn: Mock;
};

/**
 * Structural authenticated context used by isolated handler tests — shaped like the `id` and
 * `roles` of `libs/auth`'s `Principal` flattened onto the request context, so handler tests don't need a
 * real `AuthProvider` to exercise `requireRole(...)`-guarded procedures.
 */
export type TestRequestContext<TLogger extends object = RequestLoggerDouble> = {
	headers: Record<string, string | undefined>;
	id: string;
	logger: TLogger;
	roles: string[];
};

/** Creates a serialized MongoDB ObjectId for tests that need realistic identifiers. */
export const generateObjectId = (): string => new ObjectId().toHexString();

/** Creates fresh typed mocks for the named methods of an injected dependency. */
export const createDependencyDouble = <T>(methodNames: readonly MethodKeys<T>[]): DependencyDouble<T> =>
	Object.fromEntries(methodNames.map((methodName) => [methodName, vi.fn()])) as DependencyDouble<T>;

/** Creates a structural request-logger double assignable to a caller-provided logger type. */
export const createRequestLoggerDouble = <TLogger extends object = RequestLoggerDouble>(): TLogger & RequestLoggerDouble =>
	({
		appendStep: vi.fn(),
		error: vi.fn(),
		info: vi.fn(),
		set: vi.fn(),
		setContext: vi.fn(),
		setUser: vi.fn(),
		warn: vi.fn(),
	}) as TLogger & RequestLoggerDouble;

/** Creates a complete authenticated context with type-safe id/roles defaults. */
export const createRequestContext = <TContext extends TestRequestContext<object> = TestRequestContext>(
	overrides: Partial<TContext> = {}
): TContext =>
	({
		headers: {},
		id: generateObjectId(),
		logger: createRequestLoggerDouble(),
		roles: [],
		...overrides,
	}) as unknown as TContext;

/** Creates an oRPC middleware that forwards context unchanged for isolated handler tests. */
export const createPassThroughMiddleware = <
	TContext extends Record<PropertyKey, unknown>,
	TMiddleware = ReturnType<typeof os.middleware>,
>(): TMiddleware => os.$context<TContext>().middleware(({ context, next }) => next({ context })) as unknown as TMiddleware;
