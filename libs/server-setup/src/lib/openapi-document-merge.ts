/**
 * Merges extra OpenAPI documents (for example Better Auth's `auth.api.generateOpenAPISchema()`) into the document a service
 * generates from its oRPC router, so `/openapi.json` describes every route the service answers.
 *
 * The merge runs after `createOpenApiNormalizer`, on a copy of its output, and the normalizer never sees an extra document.
 * The normalizer swaps inline schemas for a `$ref` to any same-shaped component and renames or overrides components by name,
 * so running it over a foreign document could silently rewrite that document's schemas.
 */

type JsonRecord = Record<string, unknown>;

type MergePlacement = {
	/** Prefixed to every component name of the document (`Auth` turns `User` into `AuthUser`). */
	namespace: string;
	/** Prefixed to every path of the document, relative to the service's `/api` server (`/auth` for a `/api/auth` mount). */
	pathPrefix: string;
};

export type ExtraOpenApiDocument = MergePlacement & {
	/** Returns the document; called on the first `/openapi.json` request, so it may read an instance built after the server. */
	document: () => unknown | Promise<unknown>;
};

type ResolvedExtraDocument = MergePlacement & { document: unknown };

const HTTP_METHODS = new Set(["delete", "get", "head", "options", "patch", "post", "put", "trace"]);
const COMPONENT_REF_PATTERN = /^#\/components\/(?<section>[^/]+)\/(?<name>.+)$/u;

const isRecord = (value: unknown): value is JsonRecord => typeof value === "object" && value !== null && !Array.isArray(value);

const requireRecord = (value: unknown, description: string): JsonRecord => {
	if (!isRecord(value)) {
		throw new Error(`${description} is not an object`);
	}
	return value;
};

const childRecord = (parent: JsonRecord, key: string): JsonRecord => {
	const child = isRecord(parent[key]) ? parent[key] : {};
	parent[key] = child;
	return child;
};

const recordEntries = (value: unknown): [string, unknown][] => (isRecord(value) ? Object.entries(value) : []);

const namespacedName = (namespace: string, name: string) => `${namespace}${name.charAt(0).toUpperCase()}${name.slice(1)}`;

/** Rewrites every `#/components/<section>/<name>` reference whose target `renames` knows (keyed `<section>/<name>`). */
const rewriteComponentRefs = (value: unknown, renames: ReadonlyMap<string, string>): unknown => {
	if (Array.isArray(value)) {
		return value.map((item) => rewriteComponentRefs(item, renames));
	}
	if (!isRecord(value)) {
		return value;
	}
	return Object.fromEntries(
		Object.entries(value).map(([key, child]) => {
			const match = key === "$ref" && typeof child === "string" ? COMPONENT_REF_PATTERN.exec(child) : null;
			const renamed = match ? renames.get(`${match[1]}/${match[2]}`) : undefined;
			return [key, renamed && match ? `#/components/${match[1]}/${renamed}` : rewriteComponentRefs(child, renames)];
		})
	);
};

/** Security requirements name schemes by key rather than by `$ref`, so they need their own rename. */
const renameSecurityRequirements = (requirements: unknown, renames: ReadonlyMap<string, string>): unknown =>
	Array.isArray(requirements)
		? requirements.map((requirement) =>
				Object.fromEntries(
					recordEntries(requirement).map(([name, scopes]) => [renames.get(`securitySchemes/${name}`) ?? name, scopes])
				)
			)
		: requirements;

const forEachOperation = (paths: unknown, callback: (operation: JsonRecord) => void): void => {
	for (const [, pathItem] of recordEntries(paths)) {
		for (const [method, operation] of recordEntries(pathItem)) {
			if (HTTP_METHODS.has(method) && isRecord(operation)) {
				callback(operation);
			}
		}
	}
};

const collectOperationIds = (paths: unknown): Set<string> => {
	const operationIds = new Set<string>();
	forEachOperation(paths, ({ operationId }) => {
		if (typeof operationId === "string") {
			operationIds.add(operationId);
		}
	});
	return operationIds;
};

const mergeComponents = (target: JsonRecord, source: JsonRecord, namespace: string): void => {
	const targetComponents = childRecord(target, "components");
	for (const [section, entries] of recordEntries(source.components)) {
		const targetSection = childRecord(targetComponents, section);
		for (const [name, entry] of recordEntries(entries)) {
			const targetName = namespacedName(namespace, name);
			if (Object.hasOwn(targetSection, targetName)) {
				throw new Error(`OpenAPI component ${section}/${targetName} from "${namespace}" already exists in the service document`);
			}
			targetSection[targetName] = entry;
		}
	}
};

const mergePaths = (target: JsonRecord, source: JsonRecord, extra: MergePlacement, renames: ReadonlyMap<string, string>) => {
	const targetPaths = childRecord(target, "paths");
	const operationIds = collectOperationIds(targetPaths);
	// The extra document's top-level `security` would apply to the service's own operations, so it moves onto each extra operation.
	forEachOperation(source.paths, (operation) => {
		const security = operation.security ?? source.security;
		if (security !== undefined) {
			operation.security = renameSecurityRequirements(security, renames);
		}
		const { operationId } = operation;
		if (typeof operationId === "string") {
			if (operationIds.has(operationId)) {
				throw new Error(`OpenAPI operationId "${operationId}" from "${extra.namespace}" already exists in the service document`);
			}
			operationIds.add(operationId);
		}
	});
	for (const [path, pathItem] of recordEntries(source.paths)) {
		const targetPath = path === "/" ? extra.pathPrefix : `${extra.pathPrefix}${path}`;
		if (Object.hasOwn(targetPaths, targetPath)) {
			throw new Error(`OpenAPI path ${targetPath} from "${extra.namespace}" already exists in the service document`);
		}
		targetPaths[targetPath] = pathItem;
	}
};

const mergeTags = (target: JsonRecord, source: JsonRecord): void => {
	if (!Array.isArray(source.tags)) {
		return;
	}
	const tags: unknown[] = Array.isArray(target.tags) ? target.tags : [];
	const names = new Set(tags.map((tag) => (isRecord(tag) ? tag.name : undefined)));
	const newTags = source.tags.filter((tag) => isRecord(tag) && !names.has(tag.name));
	if (newTags.length > 0) {
		target.tags = [...tags, ...newTags];
	}
};

/**
 * Returns a copy of `base` with each extra document merged in: paths prefixed, component names (in every component section)
 * namespaced with their `$ref`s and security requirements rewritten, and new tags appended. The extra documents' `info`,
 * `servers`, `openapi` and top-level `security` are dropped. A path, component or operationId that would overwrite one already
 * present throws instead.
 */
export const mergeOpenApiDocuments = (base: unknown, extras: readonly ResolvedExtraDocument[]): JsonRecord => {
	const merged = structuredClone(requireRecord(base, "The service OpenAPI document"));
	for (const extra of extras) {
		const original = requireRecord(extra.document, `The "${extra.namespace}" OpenAPI document`);
		const renames = new Map(
			recordEntries(original.components).flatMap(([section, entries]) =>
				recordEntries(entries).map(([name]): [string, string] => [`${section}/${name}`, namespacedName(extra.namespace, name)])
			)
		);
		// The rewrite builds a new tree, so the steps below may mutate `source` without touching the caller's document.
		const source = rewriteComponentRefs(original, renames) as JsonRecord;
		mergeComponents(merged, source, extra.namespace);
		mergePaths(merged, source, extra, renames);
		mergeTags(merged, source);
	}
	return merged;
};

/**
 * Serves `baseSpec` unchanged when there is nothing to merge. Otherwise the merge runs on the first call and is cached; a failed
 * merge (for example a document function that rejects) is not cached, so the next call tries again.
 */
export const createOpenApiSpecLoader = (baseSpec: Promise<unknown>, extras: readonly ExtraOpenApiDocument[]) => {
	if (extras.length === 0) {
		return () => baseSpec;
	}
	let mergedSpec: Promise<unknown> | undefined;
	const merge = async () =>
		mergeOpenApiDocuments(
			await baseSpec,
			await Promise.all(extras.map(async (extra) => ({ ...extra, document: await extra.document() })))
		);
	return (): Promise<unknown> => {
		mergedSpec ??= merge().catch((error: unknown) => {
			mergedSpec = undefined;
			throw error;
		});
		return mergedSpec;
	};
};
