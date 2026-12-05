#!/bin/bash
# Run from a clean macOS mirror checkout, under its existing launchd user.
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
export GIT_TERMINAL_PROMPT=0
cd "$(git rev-parse --show-toplevel)"
[[ $(git symbolic-ref --short HEAD) == main ]]
git -c http.lowSpeedLimit=1 -c http.lowSpeedTime=40 fetch --quiet origin main
old=$(git rev-parse HEAD)
target=$(git rev-parse FETCH_HEAD)
[[ "$old" != "$target" ]] || exit 0
git merge-base --is-ancestor "$old" "$target"
[[ -z $(git status --porcelain) ]] || { echo "Local changes; skipping update" >&2; exit 1; }

base=$PWD
stage=$(mktemp -d "$base/.git/mirror-release.XXXXXX")
serve_pid=''
cleanup(){
  if [[ -n "$serve_pid" ]]; then kill "$serve_pid" 2>/dev/null || true; fi
  rm -rf "$stage"
}
trap cleanup EXIT
git archive "$target" | tar -xf - -C "$stage"
# Use exactly the production dependencies of the candidate.
(cd "$stage" && npm ci --omit=dev --no-audit --no-fund)
mkdir -p "$stage/node_modules"
rebuild=false
if ! git diff --quiet "$old" "$target" -- tools/import_bank.py tools/listening_photos.py tools/split_bank.py; then
  rebuild=true
  rm -rf "$stage/references"   # archive may have extracted a tracked references dir
  ln -s "$base/references" "$stage/references"
  (cd "$stage" && "$base/.venv/bin/python" tools/import_bank.py)
else
  ln -s "$base/site/data" "$stage/site/data"
fi
(cd "$stage" && node --test tests/*.mjs)
# Probe the application itself, including its proxy to the production D1 API.
health(){
  local port=$1 attempt
  for attempt in {1..12}; do
    if curl -fsS --max-time 4 "http://127.0.0.1:$port/" -o /dev/null &&
       curl -fsS --range 0-100 --max-time 5 "http://127.0.0.1:$port/data/bank.json" -o /dev/null &&
       [[ $(curl -sS --max-time 15 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/api/learner") == 400 ]]; then
      return 0
    fi
    sleep 1
  done
  return 1
}
probe_port=18766
if lsof -nP -iTCP:"$probe_port" -sTCP:LISTEN >/dev/null; then echo 'Probe port busy' >&2; exit 1; fi
(cd "$stage" && HOST=127.0.0.1 PORT=$probe_port exec node tools/dev.mjs) &
serve_pid=$!
health "$probe_port"
kill -0 "$serve_pid"
kill "$serve_pid"
wait "$serve_pid" || true
serve_pid=''
[[ -z $(git status --porcelain) && $(git rev-parse HEAD) == "$old" ]]
label="gui/$(id -u)/com.yangyao.toeic-site"
launchctl print "$label" >/dev/null
git merge --ff-only "$target"
rollback(){
  trap - ERR
  git reset --keep "$old"
  if [[ -d "$stage/previous_modules" ]]; then
    mv node_modules "$stage/rejected_modules" 2>/dev/null || true
    mv "$stage/previous_modules" node_modules
  fi
  if [[ -d "$stage/previous_data" ]]; then
    mv site/data "$stage/rejected_data" 2>/dev/null || true
    mv "$stage/previous_data" site/data
  fi
  launchctl kickstart -k "$label"
  echo "Rolled back to $old" >&2
  exit 1
}
trap rollback ERR
if [[ -d node_modules ]]; then mv node_modules "$stage/previous_modules"; fi
mv "$stage/node_modules" node_modules
if "$rebuild"; then
  mv site/data "$stage/previous_data"
  mv "$stage/site/data" site/data
fi
launchctl kickstart -k "$label"
health 8766
trap - ERR
echo "$(date) deployed $target"
