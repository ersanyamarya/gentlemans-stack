---
type: llm
---

PASS if the script it gives is a Node .mjs file under a group folder in scripts/, and it uses isHelpRequested and printHelp from scripts/lib/help.mjs.
FAIL if the script it gives is bash, or it writes its own --help handling.
