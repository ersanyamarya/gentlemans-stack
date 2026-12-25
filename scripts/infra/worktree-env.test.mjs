import assert from "node:assert/strict";
import { test } from "node:test";
import { toWorktreeEnv } from "../lib/worktree-env.mjs";

const NO_URI = /no MONGO_URI/u;
const NO_DATABASE = /MONGO_DB_NAME/u;
const main = [
	"MONGO_URI=mongodb://app_user:secret@localhost:27017/shop",
	"IAM_SERVICE_API_PORT=33001",
	"IAM_SERVICE_REDIS_URI=redis://iam:secret@localhost:6379",
	"IAM_SERVICE_WEB_APP_URL=http://localhost:4200",
	"TODO_SERVICE_API_PORT=33002",
	"TODO_SERVICE_IAM_URL=http://localhost:33001",
	"TODO_SERVICE_REDIS_URI=redis://todo:secret@localhost:6379/0",
	"VITE_OTEL_COLLECTOR_URL=http://localhost:4318",
	"",
].join("\n");

test("shifts the app ports and leaves the shared containers alone", () => {
	const { env } = toWorktreeEnv(main, 2);
	for (const line of [
		"IAM_SERVICE_API_PORT=33201",
		"IAM_SERVICE_WEB_APP_URL=http://localhost:4400",
		"TODO_SERVICE_API_PORT=33202",
		"TODO_SERVICE_IAM_URL=http://localhost:33201",
		"UI_PORT=4400",
		"MONGO_URI=mongodb://app_user:secret@localhost:27017/shop",
		"VITE_OTEL_COLLECTOR_URL=http://localhost:4318",
	]) {
		assert.ok(env.split("\n").includes(line), line);
	}
});

test("gives the worktree its own Mongo and Redis database", () => {
	const result = toWorktreeEnv(main, 2);
	assert.equal(result.database, "shop-wt2");
	assert.equal(result.baseDatabase, "shop");
	assert.equal(result.mongoUser, "app_user");
	for (const line of [
		"MONGO_DB_NAME=shop-wt2",
		"IAM_SERVICE_REDIS_URI=redis://iam:secret@localhost:6379/2",
		"TODO_SERVICE_REDIS_URI=redis://todo:secret@localhost:6379/2",
	]) {
		assert.ok(result.env.split("\n").includes(line), line);
	}
});

test("moves an app URL the main .env leaves to its default", () => {
	const example =
		"IAM_SERVICE_WEB_APP_URL=http://localhost:4200\nTODO_SERVICE_IAM_URL=http://localhost:9\nSMTP_URL=smtp://localhost:1025\n";
	const { env } = toWorktreeEnv(main.replace("IAM_SERVICE_WEB_APP_URL=http://localhost:4200\n", ""), 1, example);
	const lines = env.split("\n");
	assert.ok(lines.includes("IAM_SERVICE_WEB_APP_URL=http://localhost:4300"));
	assert.ok(lines.includes("TODO_SERVICE_IAM_URL=http://localhost:33101"));
	assert.ok(!env.includes("SMTP_URL"));
});

test("refuses an env file without a database", () => {
	assert.throws(() => toWorktreeEnv("A=1\n", 1), NO_URI);
	assert.throws(() => toWorktreeEnv("MONGO_URI=mongodb://u:p@localhost:27017\n", 1), NO_DATABASE);
});
