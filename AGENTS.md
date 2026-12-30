# Agent Guidelines

## Git

- Always ask before committing. Leave changes uncommitted until the user explicitly approves a commit.
- Always ask before pushing. Pushing a `feature/*` branch triggers CircleCI to deploy to the shared `/primo-nde/dev-test/` S3 path.
- Never push to `develop` or `main` directly; changes reach them only through pull requests. Pushing `develop` deploys to `/primo-nde/staging/`, and pushing `main` deploys to `/primo-nde/production/`.
- Create feature branches without tracking `develop`: `git fetch origin develop && git switch --no-track -c feature/<TICKET>-<desc> origin/develop`. A branch made from `origin/develop` tracks it by default, so a bare `git push` would push to `develop`. Push the first time with `git push -u origin feature/<TICKET>-<desc>`, and check the upstream with `git status -sb` before any later push.

## GitHub CLI

- Pass `-R thirdiron/primo-nde-discovery-service-adapter` to every `gh pr` and `gh issue` command. Without it, `gh` can resolve the wrong repository and fail with misleading errors such as "Could not resolve to a PullRequest" or "Head sha can't be blank".
- `gh pr edit` fails with a GitHub Projects (classic) deprecation error. To change a PR's title or description, use the REST API instead, e.g. `gh api -X PATCH repos/thirdiron/primo-nde-discovery-service-adapter/pulls/<number> -F body=@<file>` (or `-f title='…'`).
