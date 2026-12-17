# Agent Guidelines

## Git

- Always ask before committing. Leave changes uncommitted until the user explicitly approves a commit.
- Always ask before pushing. Pushing a `feature/*` branch triggers CircleCI to deploy to the shared `/primo-nde/dev-test/` S3 path.

## GitHub CLI

- Pass `-R thirdiron/primo-nde-discovery-service-adapter` to every `gh pr` and `gh issue` command. Without it, `gh` can resolve the wrong repository and fail with misleading errors such as "Could not resolve to a PullRequest" or "Head sha can't be blank".
- `gh pr edit` fails with a GitHub Projects (classic) deprecation error. To change a PR's title or description, use the REST API instead, e.g. `gh api -X PATCH repos/thirdiron/primo-nde-discovery-service-adapter/pulls/<number> -F body=@<file>` (or `-f title='…'`).
