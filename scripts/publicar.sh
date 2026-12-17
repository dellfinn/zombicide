#!/usr/bin/env bash
set -euo pipefail
repo=dellfinn/vigilia-de-cinzas
gh auth status
if ! gh repo view "$repo" >/dev/null 2>&1; then
  gh repo create "$repo" --public --description 'Mesa cooperativa medieval em Three.js'
fi
test "$(gh repo view "$repo" --json nameWithOwner,visibility --jq '[.nameWithOwner,.visibility] | join(" ")')" = "$repo PUBLIC"
if ! git remote get-url origin >/dev/null 2>&1; then
  git remote add origin "https://github.com/$repo.git"
fi
test "$(git remote get-url --push --all origin)" = "https://github.com/$repo.git"
git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push -u origin main
if [[ -n "${1:-}" ]]; then
  [[ "$1" =~ ^[a-zA-Z0-9-]+$ ]] || exit 1
  gh api -X PUT "repos/$repo/collaborators/$1" -f permission=push
  gh api "repos/$repo/invitations" --jq '.[].invitee.login'
fi
