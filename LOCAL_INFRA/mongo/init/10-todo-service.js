// Provisions the todo-service database and its scoped application user.
// Runs once, only against a fresh (empty) ./mongo-data — see LOCAL_INFRA/README.md to re-run it.
db = db.getSiblingDB("todo-service");

db.createUser({
	pwd: "todo_service_local_dev",
	roles: [{ db: "todo-service", role: "readWrite" }],
	user: "todo_service",
});
