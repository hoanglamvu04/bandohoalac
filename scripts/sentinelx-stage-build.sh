#!/usr/bin/env bash
# Isolated OPS-02 build/artefact rehearsal. Not a deploy or DB backup.
set -Eeuo pipefail
umask 077
export LC_ALL=C
[[ $# == 1 && $1 =~ ^[0-9a-f]{40}$ ]] || { echo 'Usage: bash sentinelx-stage-build.sh COMMIT_SHA'; exit 2; }
[[ $(id -u) != 0 ]] || { echo 'BLOCKED: never run build as root'; exit 2; }
SHA=$1
ORIGIN=https://github.com/hoanglamvu04/bandohoalac.git
STAGE=$(mktemp -d /tmp/hola-maps-stage.XXXXXXXX)
trap 'rm -rf -- "$STAGE"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
LOCKDIR="/tmp/ops02-stage-$UID"
mkdir -m 700 -- "$LOCKDIR" 2>/dev/null || true
[[ -d "$LOCKDIR" && ! -L "$LOCKDIR" && -O "$LOCKDIR" && $(stat -c %a "$LOCKDIR") == 700 ]] || { echo "BLOCKED: unsafe lock directory"; exit 2; }
exec 9>"$LOCKDIR/build.lock"
flock -n 9 || { echo 'BLOCKED: another staging build'; exit 2; }
[[ $(df -Pk "$STAGE" | awk 'NR==2 {print $4}') -ge 8388608 ]] || { echo 'BLOCKED: less than 8 GiB free'; exit 2; }
[[ $(awk '/^MemAvailable:/ {print $2}' /proc/meminfo) -ge 921600 ]] || { echo 'BLOCKED: less than 900 MiB available'; exit 2; }
mkdir -p "$STAGE/home" "$STAGE/cache" "$STAGE/source"
clean() { env -i PATH="$PATH" HOME="$STAGE/home" LC_ALL=C GIT_TERMINAL_PROMPT=0 GIT_CONFIG_NOSYSTEM=1 npm_config_cache="$STAGE/cache" npm_config_jobs=1 NODE_OPTIONS=--max-old-space-size=640 nice -n 10 "$@"; }
clean git -C "$STAGE/source" init -q
clean git -C "$STAGE/source" -c core.hooksPath=/dev/null fetch --no-tags --depth=1 "$ORIGIN" "$SHA"
clean git -C "$STAGE/source" -c core.hooksPath=/dev/null checkout --quiet --detach FETCH_HEAD
[[ $(clean git -C "$STAGE/source" rev-parse HEAD) == "$SHA" ]]
echo "SOURCE_SHA=$SHA"
cd "$STAGE/source"
# Refuse real dotenv files; never source production configuration.
if find . -type f \( -name .env -o -name .env.local -o -name .env.production -o -name .env.production.local \) -print -quit | grep -q .; then echo 'BLOCKED: tracked dotenv file'; exit 2; fi
clean npm --prefix backend ci --ignore-scripts --no-audit --no-fund
find backend/src -type f -name '*.js' -print0 | xargs -0 -r -n 1 node --check
echo BACKEND_SYNTAX=PASS
clean npm --prefix frontend ci --no-audit --no-fund
clean npm --prefix frontend run build
DIST=frontend/dist
test -s "$DIST/index.html"
echo BUILD=PASS
# Rehearse artefact archive and restore in staging only.
tar -C "$DIST" -cf "$STAGE/dist.tar" .
(cd "$STAGE" && sha256sum dist.tar > dist.tar.sha256 && sha256sum -c dist.tar.sha256)
mkdir "$STAGE/restored"
tar -C "$STAGE/restored" -xf "$STAGE/dist.tar"
diff -qr "$DIST" "$STAGE/restored"
echo ARTIFACT_RESTORE=PASS
echo DATABASE_BACKUP_RESTORE=NOT_RUN
echo LIVE_ROLLBACK=NOT_RUN
echo DEPLOY=NOT_RUN
echo RESULT=STAGING_PASS
