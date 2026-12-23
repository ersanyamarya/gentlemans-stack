# Copies the tracked files into the empty folder a case starts in, without the skills: only the plugin may bring those.
set -euo pipefail
workspace=$PWD
cd "$(dirname "$0")/../.."
git ls-files -z -- ':!.claude' | tar --null -T - -cf - | tar -xf - -C "$workspace"
