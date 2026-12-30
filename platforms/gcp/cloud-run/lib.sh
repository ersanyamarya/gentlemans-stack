#!/usr/bin/env bash
# Shared helpers for the Cloud Run scripts: logging, required settings and the --dry-run switch.
# Sourced, never executed. Set DRY_RUN=true (or pass --dry-run) to print commands instead of running them.

RED='\033[0;31m'
YELLOW='\033[0;33m'
GREEN='\033[0;32m'
NC='\033[0m'

DRY_RUN="${DRY_RUN:-false}"

_timestamp() {
   date '+%Y-%m-%d %H:%M:%S'
}

log_info() {
   echo -e "${GREEN}[$(_timestamp)] [INFO]${NC} $*"
}

log_warn() {
   echo -e "${YELLOW}[$(_timestamp)] [WARN]${NC} $*" >&2
}

log_error() {
   echo -e "${RED}[$(_timestamp)] [ERROR]${NC} $*" >&2
}

# The nearest folder at or above the current one with a pnpm-workspace.yaml, else the current folder.
project_root() {
   local dir="$PWD"
   while [[ "$dir" != "/" ]]; do
      # A generated service has a workspace file of its own for its image; that is not the project root.
      if [[ -f "$dir/pnpm-workspace.yaml" ]] && ! grep -q workspace_modules "$dir/pnpm-workspace.yaml"; then
         printf '%s\n' "$dir"
         return 0
      fi
      dir="$(dirname "$dir")"
   done
   printf '%s\n' "$PWD"
}

# Print the first lines of the calling script's header comment as help text.
print_help() {
   awk 'NR == 1 && /^#!/ {next} /^#/{sub(/^# ?/,""); print; next} /^$/{if (NR>1) print ""; next} {exit}' "$0"
}

# Fail unless every named variable is set and non-empty.
require_vars() {
   local name missing=0
   for name in "$@"; do
      if [[ -z "${!name:-}" ]]; then
         log_error "Set $name (environment variable or flag); there is no default."
         missing=1
      fi
   done
   [[ "$missing" == "0" ]] || exit 1
}

# Fail unless every named command is installed (skipped in a dry run, which only prints).
require_commands() {
   local command_name
   for command_name in "$@"; do
      if ! command -v "$command_name" >/dev/null 2>&1; then
         if [[ "$DRY_RUN" == "true" ]]; then
            log_warn "Command not found (dry run continues): $command_name"
         else
            log_error "Required command not found: $command_name"
            exit 1
         fi
      fi
   done
}

# Run a mutating command, or print it with --dry-run.
run() {
   if [[ "$DRY_RUN" == "true" ]]; then
      { printf '[dry-run]'; printf ' %q' "$@"; printf '\n'; } >&2
      return 0
   fi
   "$@"
}

# Like run, but feeds the first argument to the command's stdin. The value is never printed.
run_with_stdin() {
   local value="$1"
   shift
   if [[ "$DRY_RUN" == "true" ]]; then
      { printf '[dry-run] (value on stdin, not shown)'; printf ' %q' "$@"; printf '\n'; } >&2
      return 0
   fi
   printf '%s' "$value" | "$@"
}

# Run a read-only query. With --dry-run it is printed and skipped, and the caller sees success with no output.
query() {
   if [[ "$DRY_RUN" == "true" ]]; then
      { printf '[dry-run] (query, skipped)'; printf ' %q' "$@"; printf '\n'; } >&2
      return 0
   fi
   "$@"
}
