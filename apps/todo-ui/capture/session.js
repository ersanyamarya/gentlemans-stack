// Runs in the page before every screen and journey: takes the demo user's session cookie from `seed.mjs`.
fetch("http://localhost:35099/session", { credentials: "include" }).then((response) => {
	if (!response.ok) {
		throw new Error(`no demo session: HTTP ${response.status}`);
	}
});
