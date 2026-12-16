#!/usr/bin/env bash
# HOLA_MAPS: independent non-mutating SentinelX HOT deploy readiness gate.
# No sudo, fetch, build, migration, services, environment or secret access.
set -Eeuo pipefail
export LC_ALL=C
[[ "$#" -eq 0 ]] || { echo 'Usage: bash scripts/sentinelx-hot-preflight.sh (no args)' >&2; exit 2; }
ROOT=/var/www/bandohoalac
EXPECTED_ORIGIN=https://github.com/hoanglamvu04/bandohoalac.git
READY_URL=https://maps.dothihoalac.vn/api/ready
PROJECT=HOLA_MAPS
[[ -d "$ROOT/.git" ]] || { echo "$PROJECT checkout not found" >&2; exit 2; }
command -v git >/dev/null && command -v curl >/dev/null || exit 2
failures=0
emit() { printf '%s=%s\n' "$1" "$2"; }
warn() { emit "BLOCKER" "$1"; failures=$((failures+1)); }
emit PROJECT "$PROJECT"
origin="$(git -c safe.directory="$ROOT" -c core.hooksPath=/dev/null -C "$ROOT" remote get-url origin 2>/dev/null || true)"
if [[ "$origin" == "$EXPECTED_ORIGIN" ]]; then emit ORIGIN MATCH; else warn ORIGIN_UNVERIFIED; fi
sha="$(git -c safe.directory="$ROOT" -c core.hooksPath=/dev/null -C "$ROOT" rev-parse --verify HEAD 2>/dev/null || true)"
if [[ "$sha" =~ ^[a-f0-9]{40}$ ]]; then emit WORKTREE_SHA "$sha"; else warn UNREADABLE_CHECKOUT; fi
remote_sha="$(git -c safe.directory="$ROOT" -c core.hooksPath=/dev/null -C "$ROOT" rev-parse --verify refs/remotes/origin/main 2>/dev/null || true)"
if [[ "$remote_sha" =~ ^[a-f0-9]{40}$ ]]; then emit CACHED_ORIGIN_MAIN_SHA "$remote_sha"; else warn MISSING_REMOTE_TRACKING_MAIN; fi
# Do not fetch or checkout a live production tree as part of a preflight.
if [[ -n "$sha" && -n "$remote_sha" && "$sha" != "$remote_sha" ]]; then
  warn WORKTREE_DIFFERS_FROM_CACHED_MAIN
fi
if dirty="$(git -c safe.directory="$ROOT" -c core.hooksPath=/dev/null -C "$ROOT" status --porcelain --untracked-files=no 2>/dev/null)"; then
  if [[ -n "$dirty" ]]; then warn DIRTY_TRACKED_WORKTREE; else emit TRACKED_WORKTREE_CLEAN YES; fi
else
  warn WORKTREE_STATUS_UNREADABLE
fi
if [[ -d "$ROOT/frontend/dist" ]]; then emit DIST_PRESENT YES; else warn DIST_NOT_PRESENT; fi
if [[ -d "$ROOT/backend/backups" ]]; then emit BACKUP_DIRECTORY_PRESENT YES; else warn BACKUP_DIRECTORY_MISSING; fi
code="$(curl --proto '=https' --tlsv1.2 --max-redirs 0 --connect-timeout 5 --max-time 12 -sS -o /dev/null -w '%{http_code}' "$READY_URL" 2>/dev/null || true)"
emit API_HTTP "${code:-000}"
if [[ "$code" != 200 ]]; then warn API_NOT_READY; fi
# Public /release.json may be the HTML SPA fallback; not proof of runtime version.
warn RUNTIME_RELEASE_SHA_NOT_PROVEN
warn BACKUP_RESTORE_NOT_VERIFIED
warn ROLLBACK_DRILL_NOT_VERIFIED
if [[ ! -f "/usr/local/sbin/hola-maps-agent" ]]; then warn SITE_DEPLOY_WRAPPER_MISSING; fi
emit DEPLOY NOT_RUN
emit SCHEMA_READ_ONLY_CHECK NOT_RUN
emit RESULT "$([[ "$failures" -eq 0 ]] && echo PRECHECK_ONLY || echo BLOCKED)"
[[ "$failures" -eq 0 ]]
