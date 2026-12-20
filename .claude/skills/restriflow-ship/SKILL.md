---
name: restriflow-ship
description: "Ship RestriFlow Cloud (the cloud/ repo: server API and web-new-2 portal): open a pull request and watch CI, release a new version, deploy or roll back to production. Use when the user asks to make a PR, merge and clean up a branch, release, tag, deploy, or roll back the cloud server or web portal."
---

Run from `cloud/`. One pipeline, one version for `api` and `web`. Details of the workflows are in `AGENTS.md` ("Release and deploy").

## Rules that always apply

- Never approve the `production` deployment. The user clicks Approve on GitHub.
- Never merge a pull request unless the user says to. Never commit or push unless the user asks.
- Never create, move, or delete a tag by hand. `semantic-release` makes tags, only inside `cloud-release.yml`.
- Do not start a new branch per topic: keep related work on the current branch. A new branch is made only from an up-to-date `main`, named `feat/<scope>-<desc>` (or `fix/`, `test/`, `refactor/`, `chore/`).
- When a command or workflow fails, report the error and the log. Do not retry with the same arguments.

## Commits decide the version

Format `type(scope): summary`. Scope is optional and does not affect the version. The `commit-format` job in CI rejects anything else.

| Type | Version | Use for |
|---|---|---|
| `feat` | minor | something new that users see (new UI capability too) |
| `fix`, `perf`, `refactor`, `revert` | patch | a change that ends up in the images |
| `docs`, `test`, `chore`, `ci`, `style`, `build` | no release | no change in the images. `style` is formatting only; a visual UI change is `feat` or `fix` |
| `type!:` or a `BREAKING CHANGE:` footer | minor while 0.x | a breaking change |

Changes only in `.github/` are `ci:`, not `fix:`.

## pr

1. Stay on the current branch (see rules). Run what CI runs, from `cloud/`: `bun run cloud:typecheck && bun run cloud:lint && bun run cloud:test && bun run api:typecheck && bun run cloud:build`, plus `bun run api:test` with `TEST_DATABASE_URL` set (see `DEV-SETUP.md`). If `web-new-2` user flows changed, run `cd web-new-2 && bunx playwright test`.
2. Check messages: `git log --no-merges --format=%s origin/main..HEAD | .github/scripts/check-commit-format.sh`.
3. When the user asks to push: `git push -u origin HEAD`, then `gh pr create --base main` with a body written by the `pr` skill. No tool-generated footer.
4. Watch: `gh pr checks --watch`. Required: `check`, `secret-scan`, `commit-format`, `images`. `e2e` is informational until `scroll-areas.spec.ts` is fixed. On failure: `gh run view <id> --log-failed`.
5. When the user says merge: `gh pr merge --merge`. Then clean up: `git checkout main && git pull --ff-only && git branch -d <branch> && git fetch --prune`. If `-d` refuses, ask; never use `-D`. GitHub already deletes the remote branch.

## release

1. `git fetch`; the local `main` must equal `origin/main`. Check CI of the last merged PR: `GITHUB_REPOSITORY=respati123/RestriFlow-Cloud REQUIRED="check secret-scan commit-format images" GH_TOKEN=$(gh auth token) .github/scripts/verify-ci.sh origin/main`.
2. Migration warning: `git diff --diff-filter=A --name-only "$(git describe --tags --abbrev=0)"..origin/main -- server/migrations | xargs -r grep -inE 'drop |rename '`. Any hit means a rollback to the previous version is unsafe: tell the user. A migration must only add during one release (the old and new API run together during the update).
3. Dry run: `gh workflow run cloud-release.yml -f dry_run=true`, then `gh run watch`. Show the user the next version (job summary) and the release notes (`gh run view <id> --log | grep -A40 "Release note"`). It builds and scans the images but creates no tag and pushes nothing. "No release" means only docs/test/chore/ci/style/build commits since the last tag.
4. Ask the user "release vX.Y.Z?" and wait for yes. Then `gh workflow run cloud-release.yml -f dry_run=false` and `gh run watch`.
5. When the `deploy` job waits, tell the user to Approve the `production` deployment (give the run URL). Do not approve it.
6. If an image job fails after the tag exists, use `gh run rerun <id> --failed`. A new dispatch would not rebuild that version.

## deploy

For a redeploy or a rollback only; a release already deploys.

1. `gh workflow run cloud-deploy.yml -f version=<X.Y.Z>` (no `v`, at least 0.1.40; both images must exist in GHCR).
2. Rolling back to an older version does not undo migrations that already ran. Say so first, and use the migration warning from `release` step 2.
3. Tell the user to Approve, watch with `gh run watch`, then ask them to sign in on the portal and from the desktop app.
