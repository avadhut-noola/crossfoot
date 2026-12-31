#!/usr/bin/env bash
# Tags the commit and publishes a GitHub release, once Amplify is serving that commit.
# Needs GH_TOKEN and GITHUB_SHA. With DRY_RUN=1 it only prints the next version.
set -euo pipefail
SITE=https://crossfoot.amplify.app

last=$(git describe --tags --abbrev=0 --match 'v[0-9]*' HEAD)
if [ "$(git rev-list -n1 "$last")" = "$(git rev-parse HEAD)" ]; then
  echo "This commit is already released as $last."
  exit 0
fi

# A "feat:" commit raises the middle number, anything else the last one.
IFS=. read -r major minor patch <<<"${last#v}"
if git log --format=%s "$last..HEAD" | grep -E '^feat(\(.+\))?!?:' >/dev/null; then
  next="v$major.$((minor + 1)).0"
else
  next="v$major.$minor.$((patch + 1))"
fi
echo "$last -> $next"
[ -z "${DRY_RUN:-}" ] || exit 0

for _ in $(seq 60); do
  if curl -fsS "$SITE/?$RANDOM" | grep "$GITHUB_SHA" >/dev/null; then
    gh release create "$next" --target "$GITHUB_SHA" --title "Crossfoot $next" \
      --generate-notes --notes "**Live on Amplify: $SITE**"
    exit 0
  fi
  sleep 10
done
echo "Amplify was not serving $GITHUB_SHA after 10 minutes, so nothing was released." >&2
exit 1
