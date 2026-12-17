# RestriFlow Backend Agent-Kit & Microservice Stack Standardization

*   **Author:** Respati Tri Susetyo
*   **Status:** Proposed
*   **Date:** 2026-12-14

--------------------------------------------------------------------------------

## Overview

RestriFlow ships role rules, workflows, skills, and language stacks through the `agent-kit` directory (`agent-kit/agent-kit/`) and delivers them to engineering repositories via the RestriFlow portal, MCP server, and `restriflow` CLI (`restriflow kit install`). This design restructures the `backend` role kit and fixes supporting server, CLI package, and web portal bugs. The target outcome is consistent microservice architecture, API contracts, observability, and ticket discipline without bloating always-loaded agent context or overwriting legacy directories mid-ticket.

## The Problem

Four concrete issues currently block backend teams from adopting the backend kit and standardizing microservices:

1.  **Broken routing and missing backend artifacts:** `agent-kit/agent-kit/backend/AGENTS.md` routes agents to 5 `/rf-backend-*` workflows and 9 `backend-*` skills, none of which exist under `agent-kit/agent-kit/backend/`. Duplicating language rules inside role skills wastes prompt tokens and creates rule conflicts across languages.
2.  **Legacy microservice divergence vs. uniform target standards:** Existing backend microservices use inconsistent folder layouts, logging libraries, and error formats, while teams want standardized Go and Bun stacks going forward. Today's `backend/rules.md` and `stacks/go/rules.md` conflict: `backend/rules.md` restricts edits to ticket `codeTouch` (paths listed in `ticket_plan_save`) and `outOfScope` boundaries while forcing `ticket_read` / `ticket_plan_save` even on non-ticket fixes, whereas `stacks/go/rules.md` marks specific architecture and logger rules as non-negotiable with no rule for legacy compliance.
3.  **Repository leaks, broken tool calls, and Go-vs-Bun asymmetry:** `stacks/go/references/` still contains `backend-commerce` artifacts (`ORDER_NOT_FOUND`, `IDR`, Indonesian `UU PDP`, stale `.rules/` folder links), instructs calling retired `api-documentation` MCP commands instead of `restriflow desktop`, forbids `log/slog` unconditionally despite repository `PROJECT.md` override clauses, and omits required `role` and `workspaceId` parameters on `kit_stack_read`. Meanwhile, `stacks/bun/rules.md` is a 27-line stub with no parity for HTTP envelopes, health probes, trace logging, or operational checklists.
4.  **Server, CLI, and web kit synchronization gaps:** Stack edits on the Cloud server do not increment role bundle versions in `kit_version_check` because `refreshRoleVersions` hashes stack names rather than stack contents; `kit-push.ts` defaults to `cloud/agent-kit/` instead of `agent-kit/agent-kit/`; the `restriflow` CLI package (`kit push`) skips `stacks/` and `role/rules/*.md`; `kit.model.ts` parses removed `## Stack: <name>` headings; and `mcp.ts` exposes over 120 `MCP_TOOLS` schemas to every session instead of scoping per role.

## Goals

*   Keep always-loaded backend context bounded (`common/rules.md` <= 45 lines, `backend/AGENTS.md` <= 45 lines, `backend/rules.md` <= 55 lines, stack `rules.md` <= 120 lines) and split unconditional engineering safety rules from ticket-scoped RestriFlow lifecycle rules (`ticket_read`, `ticket_plan_save`, `in_review`).
*   Deliver 5 `/rf-backend-*` workflows and 9 language-agnostic `backend-*` skills inside `agent-kit/agent-kit/backend/` without repeating Go or Bun language guidance.
*   Establish consistent core microservice standards across `stacks/go` and `stacks/bun` (keeping `1` server-hosted stack per workspace and role, read on demand via `kit_stack_read`), cleaning legacy commerce leaks and broken commands in Go while preserving all 12 operational and domain Go references on demand.
*   Ensure agents preserve existing local patterns inside ticket `codeTouch` in non-compliant legacy microservices, list structural deltas in chat, and maintain a root `STACK-ALIGNMENT.md` checklist that agents delete once all checkboxes pass.
*   Fix server versioning, push paths, `kit_stack_read` pointers, CLI `kit push`, and web metadata parsing so `kit_item_save`, `kit_version_check`, `kit_stack_read`, and `kit update` behave as specified across tests.

## Non-Goals

*   Installing `stacks/<name>/` files inside target repositories (stacks stay server-hosted under workspace owner governance) or adding interactive stack prompts to `restriflow kit install`.
*   Allowing more than `1` active stack per `(workspace, role)` in `setStackPicks` (workspaces hosting mixed Go and Bun microservices must separate stacks by workspace or mark mismatches in `PROJECT.md`).
*   Authoring kits or changing runtime `toolsForRoles` permissions for non-backend roles (`pm`, `tech_lead`, `frontend`, `mobile`, `qa`, `ui_ux`, `devops`).
*   Modifying `.agents/skills/` inside the RestriFlow repository outside `agent-kit/`.
*   Refactoring unrelated legacy microservice directories during routine feature or bugfix tickets.

## Open Questions

*   **Rollout sequencing across deliverables:** Confirm publish order among Cloud server changes, the `restriflow` CLI npm package updates, and pushing updated defaults from `agent-kit/agent-kit/`.

## Critical User Journeys (CUJs)

### CUJ 1: Installing and Running the Backend Kit in a Compliant Service

*   **Given**: The workspace owner selected `go` or `bun` for the `backend` role in RestriFlow Cloud and published the kit. An engineer runs `restriflow kit install` in a compliant backend repository.
*   **When**: The engineer runs `/rf-backend-ticket <KEY>` or requests a backend ticket change.
*   **Then**: The CLI writes `common.md`, `backend-agent.md`, `backend.md`, `/rf-backend-*` workflows, and `backend-*` skills into `.claude/` or `.agents/` without prompting for stacks. The agent verifies ticket readiness (`ticket_read`), saves `ticket_plan_save`, reads the workspace stack via `kit_stack_read` using `workspaceId`, `role`, and `name`, writes compliant code, updates RestriFlow Desktop and linked DBDesign docs when endpoints or schemas change, and stops sub-task status at `in_review`.

### CUJ 2: Working in a Non-Compliant Legacy Microservice

*   **Given**: A repository's directory layout, logger, or error format diverges from the workspace's active stack standards.
*   **When**: An engineer runs `/rf-backend-ticket`, `/rf-backend-fix`, or `/rf-backend-migrate` in that repository.
*   **Then**: The agent applies mandatory safety invariants and matches existing local patterns within `codeTouch` rather than mixing architectures. It reports structural gaps in chat and creates or updates root `STACK-ALIGNMENT.md` with unchecked `- [ ]` items. Future sessions read `STACK-ALIGNMENT.md` at session start, check off completed items (`- [x]`), and delete `STACK-ALIGNMENT.md` once all checkboxes across the service are `[x]`.

### CUJ 3: Updating and Pushing Stack Rules from `agent-kit/`

*   **Given**: Updated stack markdown files (`stacks/go/rules.md` or `references/*.md`) exist in `agent-kit/agent-kit/` alongside published downstream installs.
*   **When**: Maintainers push updates via CLI or push script and an engineer runs `kit_version_check` or `restriflow kit update`.
*   **Then**: Stack validation and link checks exit `0`, server role bundle hashes reflect the stack update, and `kit_version_check` reports `updateAvailable: true`.

## Technical Plan (Architecture)

### 1. System Architecture & Authoring Layers

The backend kit spans four authoring layers in `agent-kit/agent-kit/`—(1) cross-role rules (`common/rules.md` installed as `common.md`), (2) backend always-loaded files (`backend/AGENTS.md` installed as `backend-agent.md`, `backend/rules.md` installed as `backend.md`), (3) backend procedures (`workflows/rf-backend-*/SKILL.md` and `skills/backend-*/SKILL.md`), and (4) server-hosted language stacks (`stacks/go/`, `stacks/bun/`)—backed by the RestriFlow Cloud server and `restriflow` CLI:

```text
+-------------------------------------------------------------------------+
| RestriFlow Cloud (Server)                                               |
|  - role items (common, backend) + skills + workflows                    |
|  - stacks (go, bun): 1 stack pick per (workspace, role)                 |
|  - bundleContent() hashes role items + picked stack contents            |
+-----------------------+-------------------------------+-----------------+
                        | kit_bundle (install/update)   | kit_stack_read (on demand)
                        v                               v
+---------------------------------------+   +-----------------------------+
| Project Folder (.claude/ or .agents/) |   | Active Coding Agent Session |
|  - rules/restriflow/common.md         |   | 1. Check STACK-ALIGNMENT.md |
|  - rules/restriflow/backend-agent.md  |-->| 2. Follow workflow/skill    |
|  - rules/restriflow/backend.md        |   | 3. Read stack rules + refs  |
|  - skills/rf-backend-*/SKILL.md       |   |    via kit_stack_read       |
|  - skills/backend-*/SKILL.md          |   | 4. Stop sub-task: in_review |
+---------------------------------------+   +-----------------------------+
```

*   **Zero Stack Files in Target Repos:** `restriflow kit install` writes only role files, workflows, and skills (`.claude/` or `.agents/`), keeping stack rules (`stacks/go`, `stacks/bun`) on the server so workspace owners assign the single backend stack centrally. If a workspace contains a service in a different language, repository `PROJECT.md` must declare that mismatch so agents follow local conventions instead of applying the wrong stack.
*   **Precedence & Ticket vs. Non-Ticket Separation:** Rule resolution follows strict precedence: **Mandatory Safety & Verification Invariants** (boundary input validation, parameterized queries, transaction atomicity, secret redaction, running post-edit tests/linters) > **Repository `PROJECT.md` Facts & Intentional Overrides** (logger, error locale, currency/timezone) > **Stack Architecture & Style Standards**. `PROJECT.md` never weakens Mandatory Safety Invariants. RestriFlow ticket rules (`ticket_read`, `ticket_readiness`, `ticket_plan_save`, stopping at `in_review`) apply only when working inside a ticket so non-ticket workflows (`/rf-backend-fix`, ad-hoc fixes) are not blocked by missing ticket IDs.

### 2. Backend Kit Component Design (5 Workflows + 9 Language-Agnostic Skills)

Keeping all `5` workflows and `9` language-agnostic skills preserves existing routing in `agent-kit/agent-kit/backend/AGENTS.md` without duplicating Go or Bun syntax inside skills:

*   **Workflows (`backend/workflows/rf-backend-*/SKILL.md`):**
    *   `rf-backend-ticket`: checks ticket readiness (`ticket_read` / `ticket_readiness`), saves `ticket_plan_save`, inspects active stack + `STACK-ALIGNMENT.md`, runs conditional design (`backend-design`), implements scoped changes (`backend-implement`), runs tests (`backend-test`), performs self-review (`backend-review`), syncs RestriFlow Desktop and linked DBDesign docs conditionally (`backend-docs`), and stops at a human approval gate (`gate: true`) before commit or moving sub-tasks to `in_review`.
    *   `rf-backend-fix`: reads `issue_read` or error logs (calls `ticket_plan_save` only when linked to a ticket), isolates root cause (`backend-debug`), implements a minimal fix + regression test (`backend-test`), logs newly discovered module deviations in `STACK-ALIGNMENT.md`, self-reviews (`backend-review`), and stops at a human approval gate.
    *   `rf-backend-migrate`: plans expand-contract migrations & backfills (`backend-migration`), enforces a blocking approval gate before destructive or breaking schema drops, implements migration + app code (`backend-implement`), verifies up/down/rollback (`backend-test`), updates DBDesign (`dbdesign_diagram_apply`, verified as an optional linked DBDesign MCP via `apps_list` and skipped with a handoff warning if unlinked) and `story_link_data_model` (`backend-docs`), and stops at an approval gate.
    *   `rf-backend-review`: audits diff correctness and compliance gaps against `STACK-ALIGNMENT.md` (`backend-review`) strictly in read-only mode (reports alignment deltas in review output without mutating `STACK-ALIGNMENT.md` in the working tree), runs conditional security (`backend-security`) and perf (`backend-perf`) audits, ranks findings by severity, and gates PR comment posting.
    *   `rf-backend-docs`: reads routes/handlers/migrations, updates RestriFlow Desktop collections (`changes.preview` -> human approval gate -> `changes.apply`) and optional linked DBDesign diagrams, links story/contracts (`backend-docs`), and verifies schema parity.
*   **Skills (`backend/skills/backend-*/SKILL.md`):** All `9` skills (`backend-design`, `backend-implement`, `backend-test`, `backend-review`, `backend-debug`, `backend-migration`, `backend-security`, `backend-perf`, `backend-docs`) stay language-agnostic, documenting RestriFlow tool flows (`restriflow desktop`, conditional `dbdesign_diagram_apply`, `story_link_*`), legacy `STACK-ALIGNMENT.md` handling, and direct `kit_stack_read` lookups rather than embedding Go or Bun idioms.

### 3. Legacy Repository Convergence (`STACK-ALIGNMENT.md` State Machine)

When a backend agent enters an existing microservice that differs structurally from the active stack's Architecture & Style Standards:

```text
Inspect touched module/service + PROJECT.md
   |
   +--> Do touched modules match Stack Architecture & Style (excluding PROJECT.md overrides)?
          |-- YES --> Implement directly using stack rules + references.
          |           Delete STACK-ALIGNMENT.md only if all checklist items across
          |           the service are marked [x] (never delete during read-only review).
          |
          '-- NO  --> Apply Safety Invariants + match local patterns inside codeTouch.
                      Report structural deltas in chat.
                      If write workflow (ticket/fix/migrate): add unchecked [ ] items
                      for inspected gaps to root STACK-ALIGNMENT.md; mark fixed ones [x].
```

*   **Exemption, Scope & Override Rules in `backend/rules.md`:** Write workflows (`rf-backend-ticket`, `rf-backend-fix`, `rf-backend-migrate`) are explicitly permitted to create, update checkboxes in, and delete root `STACK-ALIGNMENT.md` even when absent from ticket `codeTouch` or under `outOfScope` directory restrictions. Read-only `rf-backend-review` must never mutate `STACK-ALIGNMENT.md` on disk. Intentional choices declared in `PROJECT.md` (such as `slog` logger or currency defaults) are compliant overrides and are never logged as alignment gaps.
*   **Offline / MCP Outage Fallback:** If `kit_stack_read` is unreachable, agents in existing repositories apply Safety & Verification Invariants plus `PROJECT.md` and existing local conventions, reporting unverified server stack compliance at handoff. In greenfield repositories lacking both `kit_stack_read` and `PROJECT.md`, agents pause and confirm target layout and logger choices with the user before scaffolding structural boilerplate.

### 4. Stack Curation & Go / Bun Parity (`stacks/go` and `stacks/bun`)

*   **Unified `kit_stack_read` Contract & Remote Path Notation:** Update `withStackPointer` (`cloud/server/src/models/kit-item.ts`) and `stacks/go/rules.md` to pass all required parameters (`workspaceId`, `role`, `name`, optional `path`), add the `restriflow cloud call kit_stack_read '{"workspaceId":"...","role":"backend","name":"...","path":"..."}'` CLI fallback, and replace relative Markdown links (such as `references/ARCHITECTURE.md`) with explicit remote path identifiers (`path: references/ARCHITECTURE.md`) so agents do not treat uninstalled server files as local disk paths.
*   **`stacks/go/` Bug & Domain Cleanup (Retaining All 12 Operational References):**
    *   Preserve all 12 operational and domain references (`CONCURRENCY-AND-PERFORMANCE`, `IDEMPOTENCY`, `CACHING`, `RESILIENCE`, `MESSAGING`, `REALTIME`, `FILE-STORAGE`, `AUDIT-TRAIL`, `DEPLOYMENT-AND-RUNTIME`, `CI-AND-QUALITY-GATES`, `GIT-AND-CODE-REVIEW`, `DEPENDENCIES`) intact on demand (`30` total files stays under `MAX_FILES = 40`).
    *   Fix `PROJECT-TEMPLATE.md`: remove non-existent `.rules/` references, fix the broken Markdown table (`L34-40`), and note `STACK-ALIGNMENT.md` conformance tracking.
    *   Rewrite `API-DOCUMENTATION.md`: replace obsolete `api-documentation` MCP (`guide`, `list_commands`) calls with `common.md`'s `restriflow desktop` flow (`changes.preview`/`apply`), conditional DBDesign/story linking, and `planning_comment` / user prompts instead of readiness flags; make locale matrix requirements conditional on `PROJECT.md`.
    *   Generalize domain defaults across `ERRORS-AND-I18N.md`, `MONEY-AND-TIME.md`, `DATA-PRIVACY.md`, and `LOGGING.md` (`ORDER_NOT_FOUND`, `LocaleIndonesian`, `IDR`, `Asia/Jakarta`, Indonesian `UU PDP`, order-domain log examples) so they serve as examples overridable by `PROJECT.md`.
    *   Allow `PROJECT.md`-declared loggers (`slog`/`zap`) in `LOGGING.md`, `GO-CODE-STYLE.md`, and `stacks/go/rules.md` (with `Logrus` as default), and reconcile `DEFINITION-OF-DONE.md` so agent ticket completion stops at `in_review` while CI/PR merge gates apply at PR merge.
*   **`stacks/bun/` Parity Across Core Microservice Standards:** Expand `stacks/bun/` beyond its 27-line stub with a concise `rules.md` trigger index and 6 core reference documents matching Go's baseline service standards: `ARCHITECTURE.md` (covering layering `routes -> services -> repositories` and folder layout), `API-CONTRACTS.md` (Zod boundary validation, JSON envelopes and error codes), `DATABASE-AND-MIGRATIONS.md` (`Bun.sql` transactions, SQL migrations, expand-contract safety), `SECURITY-AND-CONFIG.md` (startup env validation, auth boundaries, secret redaction), `LOGGING-AND-OBSERVABILITY.md` (structured JSON logs with `requestId`/`trace_id`/`span_id`, `/healthz`/`/readyz` probes), and `TESTING.md` (`bun test`, DB integration boundaries, `tsc --noEmit`).

### 5. Server, CLI, and Web Kit Fixes

*   **Version Bump Signal on Stack Edits (`cloud/server/src/models/kit-version.ts`, `cloud/server/src/services/kit-publish.ts`):** Update `bundleContent` (and call sites in `refreshRoleVersions` and `defaultRoleContent`) to hash sorted picked stack `{ name, files }` entries alongside role items so editing stack files bumps workspace role versions reported by `kit_version_check` and `restriflow kit update`, without lifting `setStackPicks`'s `1`-stack limit or modifying DB tables.
*   **Fix Push Script Root (`cloud/server/src/scripts/kit-push.ts`):** Update `DEFAULT_ROOT` so `bun run api:kit-push` resolves `../../../../agent-kit/agent-kit/` instead of `cloud/agent-kit/`.
*   **Kit Tool Coverage Without Breaking Non-Backend Roles (`cloud/server/src/models/mcp.ts`):** Add `kit_items_list`, `kit_bundle`, `kit_stack_read`, `kit_version_check` to `memberTools` and `planning_comment` to `roleTools.backend`, while deferring cross-role activation of `toolsForRoles` / `defaultToolsFor` (because `kit_item_save` / `kit_item_delete` and empty `project_member_disciplines` owner pushes require cross-role access changes outside this spec's `Non-Goals`).
*   **CLI `kit push` & Web Dead-Branch Cleanup (the `restriflow` CLI package, `cloud/web-new-2/`):** Update the CLI folder reader and push command to upload `role/rules/*.md` and `stacks/<name>/` (`applies-to`, `rules.md`, `references/**/*.md`) with `appliesTo`; remove dead `stacks/` branches from CLI `entries.ts` and web `kit.model.ts`, and replace removed `## Stack: <name>` regex matching in `kitFileMeta`.

## Alternatives Considered

### Alternative A: Multi-Stack Picks per Workspace and Role (`setStackPicks` > 1)

*   **Pros:** Allows workspaces hosting both Go and Bun services to attach multiple active stacks in one workspace.
*   **Cons:** Requires repo language detection in `withStackPointer`, multi-stack UI pickers, and fallback resolution when root manifests differ across monorepos or services.
*   **Reason for Rejection:** Maintaining `0` or `1` stack per `(workspace, role)` avoids mixed-language rule confusion inside a single workspace bundle and keeps owner governance one choice per discipline at the trade-off of requiring per-stack workspaces or `PROJECT.md` mismatch declarations.

### Alternative B: Bundle Go/Bun Stack References Inside `backend/skills/*/references/`

*   **Pros:** Eliminates `kit_stack_read` RPC calls and works identically offline since skill directories install into `.claude/skills/` or `.agents/skills/`.
*   **Cons:** Copies Go, Bun, and future language documents into every backend repository regardless of workspace stack, multiplying installed markdown files (`30+` files per language) and bypassing Cloud workspace stack picks.
*   **Reason for Rejection:** Keeping language docs out of `backend/skills/` prevents unused-language file bloat in every repo and preserves centralized server stack selection.

### Alternative C: Install Stack Rules and References into `.claude/` or `.agents/` via CLI

*   **Pros:** Removes MCP network dependency for stack reads and lets relative Markdown links resolve on local disk.
*   **Cons:** Commits or injects `30+` stack files into every target repository's installed directory and prevents workspace owners from updating stack references centrally without requiring downstream `kit update` commits first.
*   **Reason for Rejection:** Server-side `kit_stack_read` storage avoids polluting every service repository with dozens of stack docs while retaining a documented offline fallback.

### Alternative D: Track Legacy Divergence Only in Ticket Comments or Chat

*   **Pros:** Avoids creating, editing, or exempting any file outside ticket `codeTouch` and causes zero branch merge conflicts.
*   **Cons:** Future coding agents opening the repository in new sessions lack a root checklist showing unresolved legacy gaps across tickets without querying external issue comments.
*   **Reason for Rejection:** Maintaining root `STACK-ALIGNMENT.md` (with read-only review protections and auto-deletion upon service-wide completion) gives stateless sessions visible repo state at modest diff/merge cost.

### Alternative E: Fewer Skills or Workflows-Only Backend Kit

*   **Pros:** Eliminates thin skill wrappers (`backend-implement`, `backend-test`, `backend-review`) and lowers workflow-to-skill indirection.
*   **Cons:** Breaks routing parity with existing `backend/AGENTS.md` entries (`9` skills), removes standalone skill entrypoints when engineers work phase-by-phase without workflows, or removes skill node links from portal workflow diagrams under a workflows-only setup.
*   **Reason for Rejection:** Keeping `5` workflows and `9` language-agnostic skills satisfies `backend/AGENTS.md` routing cleanly while keeping language idioms isolated in `stacks/`.

### Alternative F: Leave Existing 29 Go References Unmodified and `stacks/bun/` Minimal

*   **Pros:** Requires zero edits to copied Go files and keeps Bun rules to `27` lines.
*   **Cons:** Ships broken `kit_stack_read` arguments, dead `.rules/` links, retired `api-documentation` MCP `list_commands` instructions, hardcoded `backend-commerce` examples, and leaves Bun microservices without HTTP contract, migration, or observability standards.
*   **Reason for Rejection:** Preserving all `12` operational Go references requires fixing broken tool parameters and domain leaks while giving Bun equivalent core microservice standards.

## Non-Functional Requirements

*   **Token Overhead:** Always-loaded role rules obey explicit size budgets (`common/rules.md` <= 45 lines, `backend/AGENTS.md` <= 45 lines, `backend/rules.md` <= 55 lines, stack `rules.md` <= 120 lines), and server reference files load only on task trigger matches via `kit_stack_read`. Cross-role MCP schema reduction (`toolsForRoles`) is deferred out of this spec to avoid permission regressions on `kit_item_save`.
*   **Version Signal & Rollback:** `kit_role_versions` pins installed role, skill, and workflow files on the server (recoverable via `restriflow kit install --version <n>`). Because `kit_stack_read` reads live published stack rules (`pickedStacks` is not snapshotted per role version), stack edits take effect immediately on server read and roll back centrally by reverting and re-publishing stack defaults; hashing picked stack contents into `bundleContent` gives `kit_version_check` and manifest timestamps an update signal (note: `defaultRoleContent` hashes all `backend`-applicable stacks, so editing `stacks/go` may raise override notices on `stacks/bun` workspaces).
*   **Schema Limits:** `stacks/go` (`30` files) and `stacks/bun` (`7` files: `rules.md` + `6` references) remain within `parseKitItem` limits (`MAX_FILES = 40`, `MAX_FILE_CHARS = 100_000`, `MAX_TOTAL_CHARS = 400_000`).

## Risks & Mitigations

*   **MCP Permission Regression (`kit_item_save` / `planning_comment`):** Restoring `toolsForRoles` globally inside this backend-only design would block `kit_item_save` (missing from `roleTools`), `planning_comment` (missing from `roleTools.backend`), and owners/admins with empty `project_member_disciplines`. **Mitigation:** Defer `toolsForRoles` activation to a cross-role spec while safely adding `kit_*` read tools to `memberTools` and `planning_comment` to `roleTools.backend`.
*   **Unpinned Stack Drift & No-Op `kit update` Runs:** Because `pickedStacks` serves live published stack docs while `bundleContent` triggers `kit_version_check` updates, `restriflow kit update` re-writes role manifests without changing local stack files, and `defaultRoleContent` can notify overriding workspaces on sibling stack edits. **Mitigation:** Document this explicitly as an update signal, keep stack rollback centralized via `git` revert + re-push, and verify manifest updates in tests.
*   **`STACK-ALIGNMENT.md` Merge Conflicts & Premature Deletion:** Parallel tickets touching one root checklist file can conflict, narrow tickets could delete `STACK-ALIGNMENT.md` prematurely after checking only touched files, and review workflows could dirty working trees. **Mitigation:** Ban read-only `rf-backend-review` from mutating `STACK-ALIGNMENT.md`, forbid deletion unless service-wide compliance passes with `PROJECT.md` overrides respected, and limit updates to touched modules per ticket.
*   **`PROJECT.md` Weakening Security/Correctness Rules:** Repository authors could override logging or contract defaults via `PROJECT.md`. **Mitigation:** Enforce explicit hierarchy putting Mandatory Safety & Verification Invariants strictly above `PROJECT.md` overrides.
*   **Polyglot Workspaces Under Single-Stack Picks:** A workspace mixing Go and Bun backend repositories receives only `1` picked stack pointer. **Mitigation:** Separate workspaces per stack or declare repo-level language overrides in `PROJECT.md` so agents ignore mismatched stack pointers.
*   **Offline Agents & External DBDesign MCP Availability:** Network-isolated sandboxes cannot reach `kit_stack_read`, and workspaces without a linked DBDesign app cannot run `dbdesign_diagram_apply`. **Mitigation:** Fall back to `PROJECT.md` + local code conventions in legacy services (asking user before scaffolding greenfield services) and guard `dbdesign_diagram_apply` behind `apps_list` verification.

## Detailed Implementation Plan

### Target Files to Create/Modify

#### 1. `agent-kit/agent-kit/README.md` (Modify)

*   **Type / Scope:** Documentation
*   **Proposed Changes:** Replace stale `## Stack: <name>` inline-merge wording with current server-side `kit_stack_read` behavior; replace `/rf-backend-implement` example with `/rf-backend-ticket`; document `rules/*.md` installation paths and `STACK-ALIGNMENT.md` behavior; add first-time setup prerequisites (`restriflow cloud login`, `workspaces_list`) before `restriflow kit install`; fix repo-root push path (`./agent-kit/agent-kit`).
*   **Rationale:** Prevents onboarding confusion caused by stale headings and path mismatches.

#### 2. `agent-kit/agent-kit/backend/AGENTS.md` (Modify)

*   **Type / Scope:** Always-loaded role persona
*   **Proposed Changes:** Keep the 5 workflows and 9 stack-agnostic skill mappings, update `common/rules.md` cross-reference to installed `common.md`, clarify that workflows orchestrate skills via `uses:` (not mutually exclusive), and align `PROJECT.md` override hierarchy (`Mandatory Safety Invariants` > `PROJECT.md` > `Stack Architecture & Style`).
*   **Rationale:** Eliminates broken post-install links and clarifies how workflows, skills, `PROJECT.md`, and server stacks fit together.

#### 3. `agent-kit/agent-kit/backend/rules.md` (Modify)

*   **Type / Scope:** Always-loaded backend engineering rules
*   **Proposed Changes:** Separate rules into (a) Mandatory Safety & Verification Invariants, (b) Legacy Convergence & `STACK-ALIGNMENT.md` lifecycle (chat delta summary, create/update root checklist `- [ ]` -> `- [x]` on write workflows, ban mutation in read-only review, explicit exemption from `codeTouch` / `outOfScope`, delete file once all service checkboxes are `[x]`), (c) Offline / unreachable `kit_stack_read` fallback (matching legacy local patterns, or pausing for user layout confirmation in greenfield repos), and (d) RestriFlow Ticket Lifecycle rules applied only during ticket work (`ticket_read`, `ticket_readiness`, `ticket_plan_save`, `subtask_update_status` stopping at `in_review`, Desktop preview/apply + conditional `dbdesign_diagram_apply` sync). Fix `common/rules.md` -> `common.md`.
*   **Rationale:** Stops agents from deadlocking on non-ticket work (`/rf-backend-fix`) while ensuring consistent behavior in non-compliant legacy microservices.

#### 4. `agent-kit/agent-kit/backend/workflows/` (Create — 5 workflow folders)

*   **Type / Scope:** User-invoked workflows (`/rf-backend-*`, each `SKILL.md` passes `workflowHeader` validation)
*   **Proposed Changes:**
    *   `rf-backend-ticket/SKILL.md`: `uses: [backend-design, backend-implement, backend-test, backend-review, backend-docs]`. Ordered steps for readiness check (`ticket_read` / `ticket_readiness`), `ticket_plan_save`, stack + `STACK-ALIGNMENT.md` inspection, conditional design, scoped implementation, testing, self-review, conditional docs/DBDesign sync, and approval `gate: true` before commit/`in_review`.
    *   `rf-backend-fix/SKILL.md`: `uses: [backend-debug, backend-test, backend-review]`. Reads `issue_read` or user logs (conditional `ticket_plan_save` only when working a RestriFlow ticket), reproduces and isolates root cause, records touched-module deviations in `STACK-ALIGNMENT.md`, writes minimal fix + regression test, self-reviews, and stops at `gate: true`.
    *   `rf-backend-migrate/SKILL.md`: `uses: [backend-migration, backend-implement, backend-test, backend-docs]`. Designs expand-contract migration & backfill plan, enforces `gate: true` before destructive/breaking drops, implements migration + app code, verifies up/down/rollback, updates DBDesign (`apps_list` + `dbdesign_diagram_apply`) + `story_link_data_model`, and stops at `gate: true`.
    *   `rf-backend-review/SKILL.md`: `uses: [backend-review, backend-security, backend-perf]`. Inspects diff + RestriFlow contract/tickets, audits `STACK-ALIGNMENT.md` compliance in read-only mode (never mutates repo files), runs conditional security/perf audits, ranks severity findings, and gates PR comment posting (`gate: true`).
    *   `rf-backend-docs/SKILL.md`: `uses: [backend-docs]`. Reads actual routes/handlers/migrations, updates RestriFlow Desktop + conditional linked DBDesign, enforces `gate: true` on `changes.preview` -> `changes.apply`, links story/contracts (`api_requests_search`, `story_link_api_contract`, `story_link_data_model`), and verifies schema/payload parity.
*   **Rationale:** Implements the missing backend workflows routed by `backend/AGENTS.md` with deterministic RestriFlow human gates.

#### 5. `agent-kit/agent-kit/backend/skills/` (Create — 9 skill folders)

*   **Type / Scope:** Language-agnostic backend skills (`SKILL.md` per folder matching `slug`)
*   **Proposed Changes:**
    *   Create `backend-design/SKILL.md`, `backend-implement/SKILL.md`, `backend-test/SKILL.md`, `backend-review/SKILL.md`, `backend-debug/SKILL.md`, `backend-migration/SKILL.md`, `backend-security/SKILL.md`, `backend-perf/SKILL.md`, `backend-docs/SKILL.md`.
    *   Keep every skill language-agnostic: encode universal backend procedures, RestriFlow MCP/Desktop CLI steps (`restriflow desktop guide` -> `changes.preview` -> user approval -> `changes.apply`, conditional `dbdesign_diagram_apply`, `story_link_*`), `STACK-ALIGNMENT.md` compliance checks, and pointers directing the agent to consult the active stack via `kit_stack_read`.
*   **Rationale:** Implements all 9 skills routed by `backend/AGENTS.md` cleanly without duplicating Go/Bun framework rules inside role skills.

#### 6. `agent-kit/agent-kit/stacks/go/rules.md` & Cleaned Reference Docs (Modify)

*   **Type / Scope:** Server-hosted Go microservice standard (bug/domain cleanup; keep all 12 operational/domain references intact)
*   **Proposed Changes:**
    *   `stacks/go/rules.md`: Fix `kit_stack_read` call format to specify `workspaceId`, `role`, `name: "go"`, `path` plus `restriflow cloud call kit_stack_read` CLI fallback; make index links trigger-oriented using remote path identifiers (`path: references/...`) so agents fetch only relevant references; state logger/envelope `PROJECT.md` override precedence cleanly.
    *   `stacks/go/references/PROJECT-TEMPLATE.md`: Remove `.rules/` folder references, fix broken `| Store | Owns |` table (`L34-40`), add `STACK-ALIGNMENT.md` note under conformance tracking.
    *   `stacks/go/references/API-DOCUMENTATION.md`: Replace `api-documentation` MCP (`guide`, `list_commands`) with `common.md`'s `restriflow desktop` preview/apply flow, conditional `dbdesign_diagram_apply`, and `story_link_api_contract` / `story_link_data_model`; replace readiness flags with `planning_comment`/user prompt; make locale matrix reference conditional on `PROJECT.md`.
    *   `stacks/go/references/LOGGING.md` & `GO-CODE-STYLE.md`: Keep `Logrus` + injected logger as default standard, explicitly permitting `PROJECT.md`-declared loggers (`slog`/`zap`) in `PROJECT.md`-governed or legacy services (`forbidigo` note scoped accordingly) and generalizing order-domain log examples.
    *   `stacks/go/references/ERRORS-AND-I18N.md`, `MONEY-AND-TIME.md`, `DATA-PRIVACY.md`: Generalize hardcoded commerce/locale artifacts (`ORDER_NOT_FOUND`, `LocaleIndonesian`, `"IDR"`, `Asia/Jakarta`, `UU PDP`) into illustrative defaults governed by service `PROJECT.md`.
    *   `stacks/go/references/DEFINITION-OF-DONE.md`: Reconcile agent sub-task completion (`in_review` per `backend/rules.md`) separately from PR merge / CI release readiness gates.
*   **Rationale:** Removes repo-specific `backend-commerce` artifacts and fixes tool failures while keeping all 12 operational references intact.

#### 7. `agent-kit/agent-kit/stacks/bun/rules.md` & `references/*.md` (Modify + Create Core Parity Docs)

*   **Type / Scope:** Server-hosted Bun + TypeScript microservice standard
*   **Proposed Changes:**
    *   Expand `stacks/bun/rules.md` with a compact trigger index matching `stacks/go/rules.md` and accurate `kit_stack_read` (`workspaceId`, `role`, `name: "bun"`, `path`) + CLI fallback instructions.
    *   Create 6 focused `stacks/bun/references/*.md` docs matching Go's baseline service standards (within `MAX_FILES = 40`): `ARCHITECTURE.md` (`routes -> services -> repositories` layering and folder layout), `API-CONTRACTS.md` (Zod boundary validation, consistent JSON success/error envelope & codes), `DATABASE-AND-MIGRATIONS.md` (`Bun.sql` transactions, versioned SQL migrations, expand-contract safety), `SECURITY-AND-CONFIG.md` (startup env schema check, authz boundaries, secret redaction), `LOGGING-AND-OBSERVABILITY.md` (structured JSON logs with `requestId`/`trace_id`/`span_id`, `/healthz`/`/readyz` probes), and `TESTING.md` (`bun test`, integration/DB boundaries, `tsc --noEmit`).
*   **Rationale:** Establishes core microservice contract parity between Bun and Go without bloating `bun/rules.md`.

#### 8. `cloud/server/src/models/kit-item.ts` & `kit-item.test.ts` (Modify)

*   **Type / Scope:** Server kit model & unit tests
*   **Proposed Changes:** Update `withStackPointer` copy so generated `## Stacks` instructions specify `workspaceId`, `role`, `name`, optional `path`, and the CLI `restriflow cloud call kit_stack_read` syntax; update exact pointer assertions in `kit-item.test.ts`.
*   **Rationale:** Eliminates missing-parameter failures when agents follow `withStackPointer`.

#### 9. `cloud/server/src/models/kit-version.ts`, `kit-version.test.ts`, `src/services/kit-publish.ts`, & `src/routes/kit-publishing.test.ts` (Modify)

*   **Type / Scope:** Server role bundle versioning & integration tests
*   **Proposed Changes:** Update `bundleContent(items, role, stacks)` in `kit-version.ts` (and callers `refreshRoleVersions` and `defaultRoleContent` in `kit-publish.ts`) to append sorted picked stack `{ name, files }` entries into the serialized hash input; update `withStackPointer` string expectation in `kit-publishing.test.ts` and add version-bump-on-stack-edit coverage in `kit-version.test.ts` (and `kit-publishing.test.ts` when DB is enabled). Leave `setStackPicks` capped at `<= 1`.
*   **Rationale:** Ensures updating a stack's `rules.md` or `references/*.md` increments the workspace role version so `kit_version_check` and `restriflow kit update` detect changes.

#### 10. `cloud/server/src/scripts/kit-push.ts` (Modify)

*   **Type / Scope:** Local dev seed script
*   **Proposed Changes:** Fix `DEFAULT_ROOT` path from `../../../agent-kit/` (which resolved to `cloud/agent-kit/`) to `../../../../agent-kit/agent-kit/`.
*   **Rationale:** Aligns default `bun run api:kit-push` execution with the actual `agent-kit/agent-kit/` folder path.

#### 11. `cloud/server/src/models/mcp.ts` (Modify)

*   **Type / Scope:** MCP tool list permissions
*   **Proposed Changes:** Add `kit_items_list`, `kit_bundle`, `kit_stack_read`, and `kit_version_check` to `memberTools`, and add `planning_comment` to `roleTools.backend`. Keep `defaultToolsFor` and `toolsForRoles` unchanged here; narrowing tools globally is deferred until cross-role kit writes and owner defaults are audited separately.
*   **Rationale:** Prevents breaking `kit_stack_read` or `planning_comment` if `roleTools` lists are inspected or activated later, without triggering cross-role regressions on `kit_item_save` (`restriflow kit push`) in this change set.

#### 12. `.worktrees/mcp-sync/src/kit/{folder.ts,cli.ts,entries.ts}` & `src/test/kit.test.ts` (Modify)

*   **Type / Scope:** RestriFlow CLI kit reader, uploader, and tests
*   **Proposed Changes:** Update `folder.ts` (`roleFiles` to collect `rules/*.md`; `readKitFolder` to scan `stacks/<name>/` with `applies-to` + `rules.md` + `references/**/*.md` into `kind: 'stack'`, `role: 'common'`, `appliesTo`), update `cli.ts` (`ORDER` includes `stack` before `workflow`; `push` forwards `appliesTo`), remove dead `path.startsWith('stacks/')` branch from `entries.ts`, and update/extend `kit.test.ts`.
*   **Rationale:** Enables pushing the entire `agent-kit/agent-kit/` tree (including stacks and role `rules/`) via `restriflow kit push` cleanly.

#### 13. `cloud/web-new-2/src/features/kit/kit.model.ts` & `kit.model.test.ts` (Modify)

*   **Type / Scope:** Frontend kit model & unit tests
*   **Proposed Changes:** Remove dead `path.startsWith('stacks/')` branch in `kitEntries`; update `kitFileMeta` away from `## Stack: <name>` matching (detecting `## Stacks` pointer names or omitting legacy stack header parsing cleanly); update assertions in `kit.model.test.ts`.
*   **Rationale:** Keeps web zip/tree model tests accurate with server `withStackPointer` output.

### Verification Plan

*   **Kit Schema Validation (`agent-kit/agent-kit/`):** Run `readKit` against `/home/respati/Projects/my-github-repo/RestriFlow/agent-kit/agent-kit` validating all role, skill, workflow (`uses` in `backend/skills/`), and stack items against `parseKitItem` limits (`<= 40` files per item), plus `git diff` / grep audit verifying zero remaining `.rules/` or `api-documentation` MCP references in `stacks/`.
*   **Cloud Server Compilation & Tests (`cloud/server/`):** Run `bunx tsc --noEmit`, `bun test src/models/kit-item.test.ts src/models/kit-version.test.ts src/scripts/kit-push.test.ts src/routes/kit-items.test.ts`, plus `mcp` tests and `kit-publishing.test.ts` (when test DB is configured).
*   **CLI Typecheck, Build & Tests (`.worktrees/mcp-sync/`):** Run `npm run typecheck && npm run build && npm test`.
*   **Web Frontend Checks (`cloud/web-new-2/`):** Run `bunx tsc --noEmit && bunx vitest run src/features/kit/kit.model.test.ts`.

--------------------------------------------------------------------------------

*Drafted with EGM*
