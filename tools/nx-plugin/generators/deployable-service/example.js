/**
 * The handlers and tests of a service whose contract and domain of the same name are still the generated example: `create`,
 * `get` and `update` of a record with a version, replayed by `Idempotency-Key`.
 */
const EXAMPLE_MARKER = "// Generated example";

const carriesMarker = (tree, path) => tree.exists(path) && tree.read(path, "utf8").startsWith(EXAMPLE_MARKER);

/** The contracts whose procedures the generator knows, sorted by name. */
const findExamples = (tree, { contracts, domains }) =>
	contracts
		.filter(
			({ fileName, projectRoot }) =>
				carriesMarker(tree, `${projectRoot}/src/${fileName}.contract.ts`) &&
				domains.some(
					(domain) => domain.fileName === fileName && carriesMarker(tree, `${domain.projectRoot}/src/${fileName}.repository.ts`)
				)
		)
		.sort((left, right) => left.propertyName.localeCompare(right.propertyName));

const createHandlers = ({ fileName, propertyName }) => `		${propertyName}: {
			create: procedures.${propertyName}.create.handler(({ context, input }) =>
				domains.${propertyName}.create({ name: input.name, ownerId: callerId(context), session: context.dbSession })
			),
			get: procedures.${propertyName}.get.handler(async ({ context, input }) => {
				const record = await domains.${propertyName}.findById({ id: input.id, ownerId: callerId(context), session: context.dbSession });
				if (!record) {
					throw new AppError("RESOURCE_NOT_FOUND", { resource: "${fileName}" });
				}
				return record;
			}),
			update: procedures.${propertyName}.update.handler(({ context, input }) =>
				domains.${propertyName}.update({
					id: input.id,
					name: input.name,
					ownerId: callerId(context),
					session: context.dbSession,
					version: input.version,
				})
			),
		},`;

const createCallerId = () => `	const callerId = (context: { principal?: Principal<unknown> }): string => {
		/* v8 ignore next 3 -- \`authenticate\` has set it */
		if (!context.principal) {
			throw new AppError("USER_UNAUTHENTICATED", { cause: "missing_token" });
		}
		return context.principal.id;
	};
`;

const createDoubles = (
	examples
) => `const RECORD = { id: "507f1f77bcf86cd799439011", name: "First", ownerId: "user-1", version: 0 };
const CHANGED = { ...RECORD, name: "Second", version: 1 };

const createDomains = () => ({
${examples
	.map(
		({ propertyName }) => `	${propertyName}: {
		create: vi.fn().mockResolvedValue(RECORD),
		findById: vi.fn(({ id }: { id: string }) => Promise.resolve(id === RECORD.id ? RECORD : undefined)),
		update: vi.fn().mockResolvedValue(CHANGED),
	},`
	)
	.join("\n")}
});
`;

const createExampleTests = ({ fileName, propertyName }) => `
	it("creates a ${fileName} once when the call is repeated with its key", async () => {
		const domains = createDomains();
		const app = createApp(domains);
		const key = { "idempotency-key": "6f9b1f0e-2f0a-4c1e-9d3b-1a2b3c4d5e6f" };
		const first = await send(app, "POST", "/${fileName}s", { name: "First" }, key);
		const repeated = await send(app, "POST", "/${fileName}s", { name: "First" }, key);
		const reused = await send(app, "POST", "/${fileName}s", { name: "Other" }, key);

		expect(await first.json()).toEqual(RECORD);
		expect(await repeated.json()).toEqual(RECORD);
		expect(reused.status).toBe(409);
		expect(domains.${propertyName}.create).toHaveBeenCalledExactlyOnceWith({ name: "First", ownerId: "user-1", session: undefined });
	});

	it("reads a ${fileName} and answers 404 for a missing one", async () => {
		const app = createApp();

		expect(await (await send(app, "GET", \`/${fileName}s/\${RECORD.id}\`)).json()).toEqual(RECORD);
		expect((await send(app, "GET", "/${fileName}s/507f1f77bcf86cd799439099")).status).toBe(404);
	});

	it("updates a ${fileName} with the version that was read", async () => {
		const domains = createDomains();
		const response = await send(createApp(domains), "PATCH", \`/${fileName}s/\${RECORD.id}\`, { name: "Second", version: 0 });

		expect(await response.json()).toEqual(CHANGED);
		expect(domains.${propertyName}.update).toHaveBeenCalledExactlyOnceWith({
			id: RECORD.id,
			name: "Second",
			ownerId: "user-1",
			session: undefined,
			version: 0,
		});
	});

	it("refuses to read a ${fileName} without credentials", async () => {
		const response = await createApp().fetch(new Request(\`http://localhost/api/${fileName}s/\${RECORD.id}\`));

		expect(response.status).toBe(401);
	});
`;

const createSendHelper = () => `const send = (
	app: ReturnType<typeof createApp>,
	method: string,
	path: string,
	body?: object,
	headers: Record<string, string> = {}
) =>
	app.fetch(
		new Request(\`http://localhost/api\${path}\`, {
			body: body ? JSON.stringify(body) : undefined,
			headers: { authorization: "Bearer user-1", "content-type": "application/json", ...headers },
			method,
		})
	);
`;

const listPaths = (examples) =>
	examples
		.flatMap(({ fileName }) => [`"/${fileName}s"`, `"/${fileName}s/{id}"`])
		.sort()
		.join(", ");

module.exports = {
	createCallerId,
	createDoubles,
	createExampleTests,
	createHandlers,
	createSendHelper,
	findExamples,
	listPaths,
};
