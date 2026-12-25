# Task: Fix Failing CI Checks

Inspect the failing CI checks for PR #{{pr_number}} ({{pr_url}}) using `gh pr checks {{pr_number}}` and `gh run view --log-failed` (or the repository's configured tools).

1. Identify the root cause of each failing check.
2. Reproduce the failure locally if possible.
3. Implement the minimal fix and verify the failing check passes locally.
4. Summarize the root cause, the fix, and the verification commands you ran.
