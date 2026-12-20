# Repository Guidelines

This folder holds the cloud side of RestriFlow. It is split into two independent apps. Read the guide for the app you are changing.

| Folder | What it is | Guide |
|---|---|---|
| `web/` | Browser portal (React, Vite, Astryx, StyleX) | `web/AGENTS.md` |
| `server/` | API (Bun, PostgreSQL) | `server/AGENTS.md` |

Shared files at this level: `docker-compose.yml` (local stack), `docker-stack.prod.yml` (production Docker Swarm stack), `.env.example`, `.github/workflows/cloud-ci.yml` (PR and main checks), `.github/workflows/cloud-release.yml` (tagged image builds), `.github/workflows/cloud-deploy.yml` (manual VPS deploy), and the root `package.json` that runs both apps.

Nothing in `web/` may import from `server/`, and nothing in `server/` may import from `web/`. The two apps talk only over HTTP and the WebSocket.

## Library documentation (mandatory)

- **Always use Context7 for library, framework, and API details.** Before you write or change code that calls a library (React, Vite, Astryx, StyleX, TanStack Query, zod, i18next, Bun, PostgreSQL drivers, and so on), resolve the library ID with the Context7 MCP tools, then query the docs for the exact API you need.
- Do not write library API calls from memory. If the docs and your memory disagree, the docs win.
- If the Context7 MCP tools are not available in the session, use the official documentation through WebFetch or WebSearch, and say in your reply that Context7 was not available.

## Git

- Start every change from an up-to-date `main`, on a branch: `feat/<scope>-<desc>`, `fix/...`, `test/...`, `refactor/...`, `chore/...`.
- Never commit directly to `main`. Never force-push `main`, and never move or delete a pushed tag.
- Conventional Commits, `type(scope): summary`. One logical change per commit, with its tests. The type decides the release: `feat` is a minor version, `fix`/`perf`/`refactor`/`revert` a patch, and `docs`/`test`/`chore`/`ci`/`style`/`build` no release. `type!:` or a `BREAKING CHANGE:` footer is a minor version while the version is 0.x. `style` is formatting only; a visual UI change is `feat` or `fix`. A change only in `.github/` is `ci`. The `commit-format` check on every pull request rejects other messages.
- After a pull request is merged, delete its branch (remote is deleted by GitHub; locally `git checkout main && git pull --ff-only && git branch -d <branch> && git fetch --prune`) and start the next work from an up-to-date `main`.
- Stage explicit paths, then read `git diff --cached --name-status` before committing. A file staged earlier goes into the next commit.
- Read `git log` before any `git reset`. Rewrite only your own unpushed commits.
- Never drop a stash you did not create.

## Commits and pull requests

- Do not add a "Generated with Claude Code" footer or any similar tool-generated line to commit messages or pull request descriptions.
- A pull request description explains what changed, how it was checked, and anything the reviewer should know. It ends with the last real section, not with a footer.
- Attribution lines that the user asked for explicitly are the only extra lines allowed in a commit or pull request.
- Base is `main`. One topic per pull request.
- List only checks that actually ran. Merge only when CI is green, using a merge commit (`gh pr merge --merge`).

## Commands

Run these from this folder.

- `bun run cloud:dev`: portal on port 5174.
- `bun run api:dev`: API on port 3001.
- `bun run cloud:typecheck`, `bun run api:typecheck`: type checks.
- `bun run cloud:build`: portal build into `web/dist/`.
- `bun run api:test`: server tests (`bun test server`).
- `bun run cloud:lint`, `bun run cloud:format`: Biome check and write, for the portal. Added during the frontend refactor.

Install dependencies once per app: `bun install --cwd web` and `bun install --cwd server`.

## Checks before push

Run `cloud:typecheck`, `cloud:lint`, `cloud:test`, `cloud:build`, `api:typecheck`, and the server tests. The route tests need a database. Without one they are skipped and the run still passes, so read the `skip` count.

```
PUBLIC_WEB_URL=http://localhost:5174 TEST_DATABASE_URL=postgres://apidocs:<password>@127.0.0.1:<port>/apidocs_test bun run api:test
```

`TEST_DATABASE_URL` must never point at the dev or production database. The CSRF tests send `http://localhost:5174` as their origin, so `PUBLIC_WEB_URL` must be that value. CI runs the same tests against its own Postgres, and fails if `TEST_DATABASE_URL` is missing.

## Changes across repos

A change the desktop app or the MCP package depends on goes in this order:

1. Server first. Keep the old behavior working, so clients already installed do not break.
2. Merge, release, and approve the deploy of the server (`restriflow-ship` skill).
3. Check it in production.
4. Merge the client.

Say this order in both pull request descriptions. A merge to `main` does not reach production, so it is not enough for step 4.

## Release and deploy

Checks run on **pull requests only**. `main` is protected: the required checks must pass and the branch must be up to date, so a merge is not checked a second time. A merge to `main` does not build images and does not reach production.

| Step | What runs |
|---|---|
| Pull request | `check` (typecheck, lint, tests, build, API route tests with Postgres), `secret-scan`, `commit-format`, `images` (builds and scans both images, only when a Dockerfile, a lockfile, `web-new-2/docker/`, or `server/migrations/` changed) |
| Release | Run **Cloud Release** by hand (`restriflow-ship release`), from `main`. It checks that the last merged pull request passed CI, runs `semantic-release` (the next version comes from the commits since the last tag, creates the tag `vX.Y.Z` and the GitHub release), builds, scans, and smoke-tests the `api` and `web` images once, pushes them to GHCR, and starts the deploy |
| Deploy | The `production` GitHub Environment has a required reviewer, so the deploy waits for **Approve**. Then it backs up PostgreSQL, deploys the Swarm stack with `start-first` and automatic rollback, and health-checks the VPS and the public URL |
| Check production | Sign in on the portal, and sign in from the desktop app |

- **Dry run:** `Cloud Release` with `dry_run` on (the default) shows the next version, builds and scans the images, and creates no tag, pushes nothing, and deploys nothing. The tag is the only source of the version; `version` in `package.json` is not used. The web app version shown in the UI comes from the tag.
- **Redeploy or roll back:** run **Cloud Deploy** with a version (for example `0.2.4`, at least `0.1.40`). Both images must exist in GHCR. A migration that already ran is not undone, so the older API runs on the newer schema; keep each release's migrations backward compatible (only add).
- **Failed image build after the tag exists:** re-run the failed jobs. Do not move or delete the tag.
- CI does not run Playwright. Run `cd web-new-2 && bunx playwright test` locally when a user flow changed. `scroll-areas.spec.ts` fails today because it looks for a test id that no longer exists.
- Dependabot opens weekly pull requests for the pinned GitHub Actions (`ci`, no release) and the Docker base images (`fix`, because they change the images, so each one is a patch release).

The `PRODUCTION_ENV` secret of the production GitHub Environment remains the source for deploy configuration. The workflow keeps non-secret settings in the VPS `.env` and mounts credentials as Compose secrets under `/run/secrets` in only the containers that need them.

## OpenID Connect (sign-in for other apps)

The portal is the identity provider for DBDesign and Stitchkit. It needs two values in the server `.env`: `OIDC_SIGNING_KEY_B64` (the PKCS#8 signing key, base64) and `OIDC_SIGNING_KEY_ID`. Both are optional. Set both or neither. Create the key once, as in `PLAN-sso-oidc.md`, Task 0.1, and never commit it. In production, the workflow mounts the signing key as a Compose secret.

DBDesign and Stitchkit are reached at `DBDESIGN_URL` and `STITCHKIT_URL` (optional). The portal calls them with a 60-second service token for the member (`token_use=service`), for the Design pages, the story pickers, and the app tools in the portal MCP.

Register each app with `bun run api:oidc-client -- create --client-id <id> --name <name> --redirect-uri <https url> --post-logout-uri <https url>`. The secret is printed once. Rotating or disabling uses `rotate-secret` or `disable`.

## Actions that need an explicit request

An agent does these only when asked for that action, in that conversation:

- push, open a pull request, merge
- create or push a tag
- deploy to production
- delete data in a local or production database
- change repo settings, secrets, or variables

A request for one does not cover the next. "Merge" does not mean "deploy". If a permission check refuses an action, stop and report it. Do not reach the same result another way.

## When something fails

- CI red: fix the cause. Do not skip the check.
- GitHub `5xx` during a workflow: read what already happened, then re-run the failed job once. A partly finished run may have already changed something.
- Production problem after a deploy: roll back first, then investigate.

## Comments

Comments should read like ordinary code, not generated text. Add a comment only when the reason is not obvious from the code. No section banners, no filler such as "This function handles...", and no slogan phrases such as "floor", "guardrail", or "single source of truth". Keep comments short and in the same language as the nearby code.

## Security

Never commit `.env` files or secrets. Only `.env.example` belongs in git. Store passwords, session tokens, and invite tokens as hashes. Never log them, return them in error messages, or put session tokens in URLs.
