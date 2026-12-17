# Agent kit refactor: implementation plan

Decisions are in `cloud/GLOSSARY.md` and `cloud/docs/adr/0001-kit-source-of-truth-in-database.md`. This file is the order of work.

## Phases

Each phase ends with its tests passing and its own commit when the user asks for one.

1. **Version model (done in this slice, no database).** `server/src/models/kit-version.ts`: the content a role installs as text, its hash, and the version rule (starts at 1, rises only when the content changes). Tests: `kit-version.test.ts`.
2. **Drafts, publish, and history (done, tests green).** Migration `0045_kit_publications.sql`:
   - `kit_items` keeps the drafts that editors save.
   - `kit_published_items`: a copy of each scope's items as last published. A publish replaces the scope's copy in one transaction.
   - `kit_role_versions`: one row per version of a role in one workspace, with the bundle an install of that version receives and its content hash.
   - `POST /api/admin/kit/publish` (admin, defaults) and `POST /api/workspaces/:id/kit/publish` (owner). A default publish copies the items and writes one notice statement for the workspaces that override a changed role. Role versions are written when a workspace reads its kit (the first read after a publish raises them), so a publish costs the same however many workspaces there are. A workspace publish raises that workspace's versions at once.
   - `kit/bundle` and MCP `kit_bundle` read the latest published version and return `{ version, items }`.
   - `kit-push` publishes the defaults after it writes the drafts.
   - The member list and `kit_items_list` read the published kit only. An owner reads drafts with `GET .../kit?view=draft`, each marked `pending` when it differs from the published one.
3. **Stacks (done).** A stack is a kit item of kind `stack` under `common`, with `rules.md` and `applies-to`. Migration `0046_kit_stacks.sql`. The owner picks stacks as drafts (`GET/PUT .../kit/stacks`), and a publish copies the picks live. Their rules are merged under `## Stack: <name>` in each applicable role's rules file (`withStackRules`). Stacks never reach a folder of their own. `kit-push` reads `stacks/<name>/`.
4. **MCP (done).** `kit_version_check` (installed version of each role against the workspace's current version, called at session start, Q16). `kit_bundle` takes an optional `version` to install an older publication (Q24). `kit_items_list` lists published items only. The kit item tools accept `stack` and `appliesTo`.
5. **CLI (`restriflow kit`, in the `mcp` repo, uncommitted).** `install` records the workspace and each role's version in the manifest (Q14, Q28). `update` writes only the files whose content changed (`writeChangedFiles`), and asks before removing files (Q21, Q29). `install --version` pins an older version. `kit status` compares the manifest's versions with `kit_version_check`. Not done: the owner's stack picks from the CLI (the portal does them; Q20 says the CLI may suggest stacks, which is optional).
6. **Portal (done, not checked in a browser).** Publish button (owner and admin, shown when the server says `canManage`), the role's version, the rules tab with each `rules/` file, draft marks (`Not published`) for the owner, version history with a line diff against the current version (Q31), the stack picker for the owner, and the notice when a default role changes under an override (Q35, cleared by the owner's publish).
7. **Content (done, except common).** The backend standards are the `backend-standards` skill with its `references/` (27 files), loaded when a task fits. Go-only rules (Logrus setup, quality gate commands, goroutine and runtime rules) are in the `go` stack. The references keep their topic and name the stack for the tools. Go code examples stay in the references and are labelled `Go example`. `backend/rules.md` keeps the core guardrails. Not done: the common rules are still a draft (Q8).

## Test database

Created by the user's permission: database `restriflow_test` on the local Postgres container (`cloud-postgres-1`, port 55500). It is separate from the dev database `apidocs` and from the other project's `apidocs_test`. Run the tests with `TEST_DATABASE_URL` set to that database and `PUBLIC_WEB_URL=http://localhost:5174`. Last full server run: 1101 pass, 0 fail. The test helper leaves its workspaces behind, so the database grows with every run; reset it (drop and create `restriflow_test`) when the tests get slow.

## Assumptions to confirm

- Q32 "perorang" read as: the owner publishes alone. Ordinary members can install and check versions but cannot edit.
- Install file names (`<role>-agent.md`, `<role>.md`, `common.md`) and skill and workflow naming follow the earlier kit layout.
- The common rules are still a draft and will be improved later (Q8).
