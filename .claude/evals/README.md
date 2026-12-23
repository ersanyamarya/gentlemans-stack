# Skill evals

These cases check that an AI agent picks the right skill and then follows it. `claude plugin eval`, which is built into Claude
Code, runs them; `../.claude-plugin/plugin.json` exists only so it can load `.claude/skills`.

- `triggers/<skill>/`: a request in a user's words, and a check that the agent opened that skill. Every tracked skill needs one, and
  `docs-lint` fails without it. The `no-skill-*` cases check that ordinary questions open no skill.
- `behavior/<case>/`: a request with a trap in it, answered in a copy of the repo, and checks on the answer.

## Running them

```bash
pnpm eval:skills --tag form-builder        # one skill, after you change it
pnpm eval:skills --tag triggers --runs 1   # every trigger once, after you change a description
pnpm eval:skills                           # everything, three runs each
pnpm eval:skills --tag behavior --ablation with-without   # also run without the skills, to see what they add
```

Every run is a real model call on your Claude plan or API key, so nothing runs them for you: not the hooks, not CI. The command
stops at an estimated $10. Results go to `results/`, which git ignores.

## Adding a case

1. Copy the folder of a similar case. Write the prompt the way a user would, without naming the skill.
2. Prefer a `regex` or `tool_used` grader. Use `llm` when wording can vary, and write what passes and what fails.
3. Run the case with `--ablation with-without`. When it scores the same without the skill, it proves nothing about the skill.

`AGENTS.md` is not loaded in these runs, so they test the skills and not the rules in that file.
