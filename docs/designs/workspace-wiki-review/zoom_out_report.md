# Goldfish Review Report

**Target:** `/home/respati/Projects/my-github-repo/RestriFlow/cloud/docs/designs/workspace-wiki.md` (`1-264`)
**Stage:** 5, Initial Zoom Out Review

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-zoom-out` | completed |
| `egm-inventive-catalyst` (REVIEW mode, no document standard) | completed |

## Summary

Severity counts: 🔴 Blocker 2, 🟡 Major 16, 🟢 Nit 10. Total 28 findings.

The design is not ready for implementation. Two Blockers change the release order and the scope. Several Majors record decisions that the document says are open but builds into Stage 1 anyway.

False compromise: detected. The `truncated` flag on the page read (Major M10) is presented as a safeguard, but it gives the agent no way to read the cut content.

## Prioritized Findings (Blockers -> Major -> Nits)

### 🔴 Blocker

### Stage 2 breaks installed clients before the telemetry gate - Severity: Blocker

* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `225-233` (Stage 2), `261-263` (Outside this repo), `31` (Goal 5), `15` (Overview sequencing)
* **Discrepancy Description**: Stage 2 refuses `planning_upload_brd` and `planning_draft_prd` writes. Lines 261-263 say the desktop app and MCP package call those tools and must keep working until Stage 3 and zero write calls are measured. Stage 2 ships before that gate, so clients that still call the write tools fail. The Stage 3 zero-write gate is also measured after writes are already refused, so it no longer measures anything useful.
* **Rationale & Recommendation**: Move the write refusal into Stage 3, after the clients are released and telemetry shows zero write calls. Stage 2 keeps only changes that old clients tolerate: optional source fields and playbook text.

### The page tree is both in and out of the first change set - Severity: Blocker

* **Reviewer Lens:** `egm-zoom-out`, `egm-inventive-catalyst` (merged)
* **Affected Scope:** `35` (Non-Goal 1), `110-113` (Decision 1 outcome), `134` (Alternative A), `195`, `201`, `203`, `218` (Stage 1)
* **Discrepancy Description**: Non-Goal 1 defers the page tree ("come later, only if measurement shows agents need them"), and Alternative A says the tree is deferred. Lines 110-113 put the tree in the first change set with move, a 5-level depth limit, cycle refusal, cascade delete, and a subtree-count confirmation. Stage 1 implements all of it. The 5-level limit has no evidence behind it.
* **Rationale & Recommendation**: Decide once. If the tree is out, remove `parent_id` and the tree rules from Stage 1 and Decision 1, and keep a flat page list. If the tree is in, remove the Non-Goal 1 and Alternative A text, and justify the depth limit with data.

### 🟡 Major

### Epic publish check breaks new items between Stage 2 and Stage 4 - Severity: Major

* **Reviewer Lens:** `egm-inventive-catalyst`
* **Affected Scope:** `118`, `229`, `254-258`, `39` (Non-Goal 5)
* **Discrepancy Description**: Stage 2 removes the approved-PRD check on create, so new epics and stories carry no source. The publish check (b) at `planning.ts` 396-402 still requires an approved PRD source. Stage 4 removes it, but Stage 4 is a separate change with no ordering gate. Until it ships, new epics can be created but never published. Non-Goal 5 says this document does not change the epic approval gate, yet Stage 4 changes it.
* **Rationale & Recommendation**: Move the publish-check change into Stage 2, or make Stage 2 wait for Stage 4 and the author's confirmation of the check (Open Question, line 53). Remove the Non-Goal 5 contradiction in the same edit.

### The design does not solve the stated problem and removes the only trace - Severity: Major

* **Reviewer Lens:** `egm-zoom-out`, `egm-inventive-catalyst` (merged)
* **Affected Scope:** `19-21` (The Problem), `27` (Goal 1), `85-88` (Provenance Option 1), `118`, `229`
* **Discrepancy Description**: The Problem says no step stops an agent from writing work against an unplanned feature. The design adds advisory playbook text and removes the one server-side link (approved PRD). No gate is added. Goal 1 depends on playbook wording that the document does not measure. Option 1 accepts that a story cannot be traced to product context after creation.
* **Rationale & Recommendation**: Either state how the read is enforced and what metric proves it, or narrow the Problem to "agents do not know product scope." Consider a reference rather than a copy: each new epic or story stores the id of the `planning_document_versions` row it was checked against. That keeps the trace, avoids the stale-copy problem in Option 2, and survives edits. Require the field on create, with an explicit "no product context" state.

### The first change set grows the codebase before anything is removed - Severity: Major

* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `23` (The Problem), `182-223` (Stage 1), `235-252` (Stage 3)
* **Discrepancy Description**: The Problem cites the cost of the BRD and PRD code. Stage 1 adds a document kind, `parent_id`, a tree UI, three MCP tools, portal routes, bilingual error codes, an event mapping, an audience branch, catalog entries, a new view, a hook, services, i18n keys, a route, and tests. Removal is deferred to Stage 3 and gated on measurement.
* **Rationale & Recommendation**: Ship Stage 0 (logging and playbook text) first. It answers the measurement question without the page feature. Decide storage and the page UI after the measurement.

### Storage is chosen before the data that tests its main objection - Severity: Major

* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `74-77` (Option 3), `51` (Open Question), `100-102` (Decision 1 outcome)
* **Discrepancy Description**: Option 3 is rejected partly because 2,000 characters may be too small (line 77). The size cap is set only "after Stage 0 measures actual reads" (line 51). Storage was chosen before that measurement.
* **Rationale & Recommendation**: Reopen Decision 1 after Stage 0, or state the size at which Option 3 fails and what will be measured against it.

### Option 2 binds the feature to the store the document plans to retire - Severity: Major

* **Reviewer Lens:** `egm-zoom-out`, `egm-inventive-catalyst` (merged)
* **Affected Scope:** `69-72` (Option 2), `104`, `106-108`, `243` (Stage 3 `prd` transitions)
* **Discrepancy Description**: Pages would live in `planning_documents`, which line 71 says a later stage removes. Line 104 postpones the drop of the planning tables. Pages use "the existing status workflow" (line 70), and Stage 3 removes the `prd` status transitions (line 243). A later change to the BRD and PRD workflow would change pages too (line 72). The option space is framed as Option 1 versus Option 2, and a third path is missing: move version and comment storage into a shared module, or keep pages in their own table that references the shared version rows.
* **Rationale & Recommendation**: Decide now whether `planning_documents` is permanent. If it is not, move pages out before Stage 3, or extract versioning and comments into a shared module. Define the page status mapping separately from the `prd` transitions.

### The owner rule is misdescribed, and the project-delete cost is larger than stated - Severity: Major

* **Reviewer Lens:** `egm-zoom-out`, `egm-inventive-catalyst` (merged)
* **Affected Scope:** `13`, `27`, `47`, `109`, `110-113`
* **Discrepancy Description**: Line 109 says pages are stored with their owning project "as `planning_documents` already does." The zoom-out reviewer read `insertPlanningDocument` in `cloud/server/src/repositories/planning-documents.repository.ts` (line 48), which sets `project_id` to the workspace's first project by `created_at`. Every page in a workspace would then land on one project. Deleting that project removes the workspace's whole product context, and the server does not block the delete. Goal 1 and the read scope are workspace-level, while storage is project-level. Moving a page across projects is not defined.
* **Rationale & Recommendation**: State the actual mechanism. Anchor pages to the workspace, or block a project delete while pages exist, or show the page count before a project delete, as the tree delete does. Define cross-project moves.

### The scope statements contradict each other - Severity: Major

* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `37` (Non-Goal 3), `39` (Non-Goal 5), `42` (Non-Goal 8), `53` (Open Question), `104`, `114`, `252`
* **Discrepancy Description**: (a) Non-Goal 8 excludes page version history, but line 114 reuses version history for pages. (b) Non-Goal 5 says the epic approval gate is not changed, but Stage 4 changes it, and line 53 says which check is removed is unconfirmed. (c) Line 104 says the BRD and PRD kinds are removed in this change set, but line 252 says the kind check stays and Non-Goal 3 keeps the reads.
* **Rationale & Recommendation**: Reconcile each pair. Do not plan a removal the author has not confirmed. Remove Stage 4 from this document, or mark it as not decided.

### Open decisions are built into Stage 1 - Severity: Major

* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `51-53` (Open Questions), `107`, `194`, `195`, `197`, `201`
* **Discrepancy Description**: Line 107 says the status mapping must be stated before implementation, but Stage 1 (line 194) asks for it anyway. Draft visibility is unconfirmed (line 52), but Stage 1 builds the audience branch on it (line 197). The size cap and per-session budget are unset (line 51), but Stage 1 ships the cap and the `truncated` flag (lines 195, 201).
* **Rationale & Recommendation**: List these as blocking entry criteria for Stage 1, or remove them from Stage 1 until they are decided.

### Agent identity and MCP publishing are not designed - Severity: Major

* **Reviewer Lens:** `egm-zoom-out`, `egm-inventive-catalyst` (merged)
* **Affected Scope:** `13`, `29` (Goal 3), `196`, `197`, `201`, `211`
* **Discrepancy Description**: The Overview says a PM or Tech Lead publishes "in the web portal or through MCP." Stage 1 adds three MCP tools (create draft, update draft, read) with no publish tool and no move tool. The document never says how the server tells an agent's MCP key from a PM or Tech Lead's key. Publish is a portal HTTP route whose caller type is not restricted. Stage 1 says agents cannot publish, but no rule enforces it.
* **Rationale & Recommendation**: State the identity rule (key type or role) and the full MCP tool list. Enforce the draft-only limit in one policy function that both HTTP and MCP call. Either add publish to MCP or remove it from the Overview.

### The truncation flag is a false compromise - Severity: Major

* **Reviewer Lens:** `egm-zoom-out`, `egm-inventive-catalyst` (merged)
* **Affected Scope:** `28` (Goal 2), `43` (Non-Goal 9), `51`, `195`, `201`
* **Discrepancy Description**: The `truncated` flag reports the cut, but the document gives the agent no way to read the rest. There is no pagination, no child reads, and no budget. The cap size is undefined and no data supports it. The proxy suggested for the cap (BRD and PRD size) may not match real page sizes. The agent still acts on partial product scope, which is the failure the Problem describes. The flag looks like a safeguard but does not supply the missing content.
* **Rationale & Recommendation**: Define what the agent does when `truncated` is true. Add a paginated read through the tree, and tell the agent in the playbook to fetch the rest or stop and report the gap. Alternatively, refuse to save a page above the cap so the PM shortens it. Set the cap and per-session budget from measured data. Do not describe the flag as a safeguard until one of these exists.

### The document is written at the wrong altitude - Severity: Major

* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `56-121` (Technical Plan), `168-264` (Detailed Implementation)
* **Discrepancy Description**: Detailed Implementation is a file-by-file edit list with roughly 60 rows and many line numbers. Many are tagged "(reported)," which the document says must be rechecked. The architecture sections do not stand on their own.
* **Rationale & Recommendation**: Keep this document at the component, interface, and data flow level. Move the file list into a separate implementation plan written after the storage decision and the Stage 0 measurement.

### No single entry point for the product context - Severity: Major

* **Reviewer Lens:** `egm-inventive-catalyst`
* **Affected Scope:** `27` (Goal 1), `47`, `110-113`, `195`
* **Discrepancy Description**: Goal 1 asks each agent to read "the workspace's product-context page." With a tree, several projects, and many pages, the design defines no root page. The read returns "every project in the workspace," so the agent does not know which page is the product context.
* **Rationale & Recommendation**: Define one workspace root page that agents load first, with child pages read on demand. This also limits the number of MCP calls per session.

### The rollback claim fails once pages exist - Severity: Major

* **Reviewer Lens:** `egm-inventive-catalyst`
* **Affected Scope:** `105`, `108`
* **Discrepancy Description**: Line 105 says old code keeps working during rollback. Line 108 says list queries must exclude the new kind. Old code has no such exclusion, so after pages exist, a rollback shows `product_context` rows in the BRD and PRD lists.
* **Rationale & Recommendation**: Ship the list exclusion before or with the kind widening, or gate the page path behind a flag. Write a rollback runbook that covers existing `product_context` rows.

### The "no measured benefit" argument does not match the plan - Severity: Major

* **Reviewer Lens:** `egm-inventive-catalyst`
* **Affected Scope:** `15`, `23`, `37`, `241-252`
* **Discrepancy Description**: Line 23 says keeping BRD and PRD adds code and data with no measured benefit. The design keeps the rows readable indefinitely and keeps the read path, so the cost the document wants to remove stays.
* **Rationale & Recommendation**: Move archived BRD and PRD rows to a read-only archive path with a retirement date. Otherwise, remove the "no measured benefit" argument and state that the read cost is accepted.

### The removal gate measures the wrong surface - Severity: Major

* **Reviewer Lens:** `egm-inventive-catalyst`
* **Affected Scope:** `178`, `202`, `229`, `237`, `239-250`, `263`
* **Discrepancy Description**: Stage 0 logs MCP calls only. Portal HTTP writes through `planning/documents` routes are not measured, and those routes stay until Stage 3. The Stage 3 table omits `routes/planning.ts`. The window length is not set. "Write calls" is ambiguous when Stage 2 refuses writes and those refusals are also logged. How desktop and MCP package telemetry reaches the server is not described.
* **Rationale & Recommendation**: Count successful writes at the service layer in `planning.ts`, so MCP and HTTP are both covered. Add the portal routes to the Stage 3 table. Define "zero" as zero successful writes. Set the window before Stage 2 starts, and describe how client telemetry reaches the server. Keep logs free of secrets.

### Playbook coverage may not match the goal (unverified) - Severity: Major

* **Reviewer Lens:** `egm-inventive-catalyst`
* **Affected Scope:** `21`, `27` (Goal 1), `179` (Stage 0)
* **Discrepancy Description**: Goal 1 applies to any agent using MCP. Stage 0 adds reads to the builder, ui_ux, and qa playbooks only. The RestriFlow MCP guidance names other roles, including tech_lead, and the document does not say whether they are covered. This was not checked against the code by the reviewer.
* **Rationale & Recommendation**: Confirm the full role list in `server/src/services/mcp-guides.ts`. Add the read block to every role through one shared start-of-session block.

### 🟢 Nit

### Broken cross-references - Severity: Nit

* **Reviewer Lens:** `egm-zoom-out`, `egm-inventive-catalyst` (merged)
* **Affected Scope:** `71`, `104`
* **Discrepancy Description**: Line 71 says "see Decision 2 in the Overview." No such item exists in the Overview. The removal discussion is in Decision 1 outcome (line 104). Line 104 refers to "the earlier plan to drop the planning tables," which is not described anywhere.
* **Rationale & Recommendation**: Fix the reference. Describe the earlier plan, or remove the line.

### `parent_id` already means different things in this codebase - Severity: Nit

* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `106`
* **Discrepancy Description**: `parent_id` already exists on `issues` (`cloud/server/migrations/0023_agile_projects.sql`, line 90) and on `planning_items` and `planning_comments` (`0008_planning_documents.sql`, lines 32 and 61).
* **Rationale & Recommendation**: Name the new column differently, or state the overlap.

### Reuse the existing dialog for the delete confirmation - Severity: Nit

* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `218`
* **Discrepancy Description**: `web-new-2/src/components/ui/dialog.tsx` already exists. The document does not name it, and it describes the confirmation as new work.
* **Rationale & Recommendation**: Name the existing dialog. The web app has no tree component, so the tree UI is new code.

### Reuse the existing request log format for the MCP tool log - Severity: Nit

* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `178`
* **Discrepancy Description**: `logRequest` in `cloud/server/src/app.ts` (line 20) already logs each request without a tool name. The plan to log in `routes/mcp.ts` is correct, but it does not say it follows the same format.
* **Rationale & Recommendation**: State that the new log line uses the `logRequest` format, with the tool name added.

### The page-action event has no named consumer - Severity: Nit

* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `198`
* **Discrepancy Description**: The event mapping for page actions has no named consumer.
* **Rationale & Recommendation**: Name the consumer, or drop the mapping.

### Stage wording and placement - Severity: Nit

* **Reviewer Lens:** `egm-zoom-out`, `egm-inventive-catalyst` (merged)
* **Affected Scope:** `170`, `172`, `209`, `229`, `254`
* **Discrepancy Description**: Line 229 says "Stage 2 in the staging." Line 209 says "new, or add to the existing planning tests," which is ambiguous. Stage 4 is called a separate change but sits inside this document. Many rows cite "(reported)" line numbers.
* **Rationale & Recommendation**: Clarify the wording. State that Stage 4 is a separate document, or move it. Verify or remove the "(reported)" line numbers.

### The full-text search rationale is partly wrong - Severity: Nit

* **Reviewer Lens:** `egm-inventive-catalyst`
* **Affected Scope:** `36` (Non-Goal 2), `145` (Alternative C)
* **Discrepancy Description**: The absence of pgvector in `postgres:17-alpine` rules out vector search only. Postgres full-text search is built in and needs no extension. Indonesian language setup is a separate, valid open point.
* **Rationale & Recommendation**: Reword to exclude only vector search. Keep full-text search deferred, with its own reason.

### The tree rules are underspecified - Severity: Nit

* **Reviewer Lens:** `egm-inventive-catalyst`
* **Affected Scope:** `112-113`
* **Discrepancy Description**: The document does not say whether "5 levels" counts the root as level 1, whether a move is checked against the height of the moved subtree, or what happens to `planning_comments` and `planning_document_versions` rows on a cascade delete.
* **Rationale & Recommendation**: State the level count, the subtree-height check, and the cascade behavior for comments and versions.

### Edits to published pages are undefined - Severity: Nit

* **Reviewer Lens:** `egm-inventive-catalyst`
* **Affected Scope:** `29`, `196`
* **Discrepancy Description**: Agents update only drafts. The document does not say whether a PM edit to a published page creates a new draft or changes live text that agents read immediately.
* **Rationale & Recommendation**: State the rule. A new draft per edit, with publish as the switch, matches the approval intent.

### Rejected alternatives have no recorded reasons - Severity: Nit

* **Reviewer Lens:** `egm-inventive-catalyst`
* **Affected Scope:** `140`, `152`, `158`, `164` (Alternatives B, D, E, F)
* **Discrepancy Description**: Each entry says "The author has not stated why." The document then asks the author to confirm or replace the trade-off.
* **Rationale & Recommendation**: Record the reason, or mark each entry provisional with a date for the author to confirm.
