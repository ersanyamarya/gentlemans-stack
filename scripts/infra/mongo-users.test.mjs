import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyUsers, usersFor } from "./mongo-users.mjs";

const MUST_DIFFER = /must differ/u;
const EVERY_MISSING = /IAM_SERVICE_AUTH_DATABASE_NAME, IAM_SERVICE_MONGO_PASSWORD, MONGO_APP_PASSWORD/u;
const ENV = { IAM_SERVICE_AUTH_DATABASE_NAME: "auth", IAM_SERVICE_MONGO_PASSWORD: "iam-pw", MONGO_APP_PASSWORD: "app-pw" };

describe("usersFor", () => {
	it("gives only the IAM user the sign-in database", () => {
		assert.deepEqual(usersFor(ENV), {
			database: "gentlemans-stack",
			users: [
				{ name: "app", password: "app-pw", roles: [{ db: "gentlemans-stack", role: "readWrite" }] },
				{
					name: "iam_service",
					password: "iam-pw",
					roles: [
						{ db: "gentlemans-stack", role: "readWrite" },
						{ db: "auth", role: "readWrite" },
					],
				},
			],
		});
	});

	it("takes the database and user names from the environment", () => {
		const { database, users } = usersFor({ ...ENV, IAM_SERVICE_MONGO_USER: "b", MONGO_APP_USER: "a", MONGO_DB_NAME: "shop" });
		assert.equal(database, "shop");
		assert.deepEqual(
			users.map((user) => user.name),
			["a", "b"]
		);
		assert.equal(users[0].roles[0].db, "shop");
	});

	it("names every missing value", () => {
		assert.throws(() => usersFor({}), EVERY_MISSING);
	});

	it("refuses one database or one user for both", () => {
		assert.throws(() => usersFor({ ...ENV, IAM_SERVICE_AUTH_DATABASE_NAME: "gentlemans-stack" }), MUST_DIFFER);
		assert.throws(() => usersFor({ ...ENV, IAM_SERVICE_MONGO_USER: "app" }), MUST_DIFFER);
	});
});

describe("applyUsers", () => {
	it("creates a new user and updates one that exists", async () => {
		const commands = [];
		const db = {
			command: (command) => {
				if (command.usersInfo) {
					return Promise.resolve({ users: command.usersInfo === "old" ? [{}] : [] });
				}
				commands.push(command);
				return Promise.resolve({});
			},
		};
		await applyUsers({
			db,
			users: [
				{ name: "new", password: "1", roles: [{ db: "d", role: "readWrite" }] },
				{ name: "old", password: "2", roles: [] },
			],
		});
		assert.deepEqual(commands, [
			{ createUser: "new", pwd: "1", roles: [{ db: "d", role: "readWrite" }] },
			{ pwd: "2", roles: [], updateUser: "old" },
		]);
	});
});
