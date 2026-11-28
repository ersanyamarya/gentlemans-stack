// Provisions the one `gentlemans-stack` database every service shares, and its application user.
// Each domain owns its own collections inside it; Better Auth's collections (user, session, account, ...) live there too.
// Runs once, only against a fresh (empty) ./mongo-data — see LOCAL_INFRA/README.md to re-run it.
db = db.getSiblingDB("gentlemans-stack");

db.createUser({
	pwd: "gentlemans_stack_local_dev",
	roles: [{ db: "gentlemans-stack", role: "readWrite" }],
	user: "gentlemans_stack",
});
