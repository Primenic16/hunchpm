#!/bin/zsh
# Ship today's HUNCH work: put the local commits on top of GitHub's main, push, then deploy to Vercel.
# Run from this folder:  zsh ship.sh
# GitHub will ask you to sign in (username Primenic16 + a personal access token, or the browser pop-up).
# Vercel will ask you to log in the first time (it opens your browser).
set -e
cd "$(dirname "$0")"

git remote get-url origin >/dev/null 2>&1 || git remote add origin https://github.com/Primenic16/hunchpm.git
git fetch origin main

# The first local commit is an exact copy of GitHub's main (ddb380f), so replay only the work on top of it.
BASE=$(git rev-list --max-parents=0 HEAD)
if ! git diff --quiet "$BASE" origin/main; then
  echo "GitHub main changed since the copy was made. Stopping so nothing is overwritten."; exit 1
fi
git rebase --onto origin/main "$BASE" main
git push origin main

cd web
npm install --no-audit --no-fund
npm run deploy   # bundles the API and runs: vercel deploy --prod
