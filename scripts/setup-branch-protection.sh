#!/usr/bin/env bash
# One-time repository setup by the maintainer (needs admin rights; uses the gh CLI's login).
# Makes the three CI checks required on main, so no pull request merges without passing tests, guards and
# the agentic review sign-off, plus one human approval from someone other than the last pusher (admins
# included); turns on Dependabot alerts and security updates. The approver needs Write access.
set -euo pipefail
REPO="${1:-doraemius/doraemius-chrome-extension}"
gh api -X PUT "repos/$REPO/branches/main/protection" --input - <<'JSON'
{
  "required_status_checks": { "strict": true, "contexts": ["verify", "e2e", "Agentic review sign-off"] },
  "enforce_admins": true,
  "required_pull_request_reviews": { "required_approving_review_count": 1, "dismiss_stale_reviews": true,
    "require_code_owner_reviews": false, "require_last_push_approval": true },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON
gh api -X PUT "repos/$REPO/vulnerability-alerts"
gh api -X PUT "repos/$REPO/automated-security-fixes"
for l in "cve:B60205:Known vulnerability or unsupported runtime" "cve-fix:B60205:Only patches a known vulnerability" "dependencies:0366d6:Dependency update"; do
  IFS=: read -r name color desc <<<"$l"; gh label create "$name" --color "$color" --description "$desc" --repo "$REPO" 2>/dev/null || true
done
echo "done: main needs verify, e2e, Agentic review sign-off and 1 approval; Dependabot alerts + security updates on"
