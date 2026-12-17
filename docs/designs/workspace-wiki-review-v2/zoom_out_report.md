# Goldfish Review Report

**Target:** `/home/respati/Projects/my-github-repo/RestriFlow/cloud/docs/designs/workspace-wiki.md` (full file, version 2)
**Stage:** 5, Initial Zoom Out Review
**Scope context:** Version 2 is reduced on purpose to Stage 0 (logging and playbook text) and one product-context page per project, with no tree and no BRD or PRD removal. Version 1 review reports were not used as input.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-zoom-out` | completed |
| `egm-inventive-catalyst` | completed |

## Reviewer Notes

- The zoom-out reviewer's broad search surfaced text from the version 1 review folder incidentally. It reports that it did not use that text. Its findings were checked against the target and the code it cites, not against those reports.
- The inventive catalyst reviewer ran in REVIEW mode, so its findings are capped at Major or Nit. It reported no Blocker.
- Line numbers and code paths are as cited by the reviewers. They were not re-verified by the synthesizer.

## Prioritized Findings (Blockers -> Major -> Nits)

### Decision 2 removes the approval checks now, but the scope and stage plan say it waits - Severity: Blocker
* **Reviewer Lens:** `egm-zoom-out` (B1), `egm-inventive-catalyst` (finding 4, merged)
* **Affected Scope:** Overview (line 17); Decision 2 (lines 78-86); Stage 1 tables (lines 149-192); Stage 2 (line 198); Stage 4 (line 200); open question (line 57)
* **Discrepancy Description:** The Overview says the change "does not change any approval flow". Decision 2 removes the approved-PRD check in `createPlanningItem` (`server/src/services/planning.ts`, about line 275) and the `sourceSection` requirement in `planning_draft_item` (`server/src/services/mcp-access.ts`, about line 162) now. Stage 2 assigns the same removal to a later stage. No Stage 0 or Stage 1 row changes these functions. Line 57 calls the epic gate removal "an assumption", but Stage 4 states it as fact. The UI change for "no source" (`sourceOutdated` NULL, line 86) has no row in any stage.
* **Rationale & Recommendation:** Pick one. Either move the Decision 2 create-path change to Stage 2 and say so in the Overview, or add the concrete files, tests, and rollback notes to Stage 1 and remove the "no approval flow change" claim. Add a row for the "no source" UI change. Make the Stage 4 wording match the open status on line 57. A client-facing create-contract change that lands early affects installed clients and rollback.

### Agents can read only some roles, and the read rule is not in the change list - Severity: Blocker
* **Reviewer Lens:** `egm-zoom-out` (B3)
* **Affected Scope:** Goal 1 (line 27); Overview (line 15); Stage 1 `routes/mcp.ts` row (line 168); Stage 1 `planning-audience.ts` row (line 164)
* **Discrepancy Description:** The service read gate `documentAccess` (`server/src/services/planning.ts`, lines 117-121) returns `none` for every role except `pm`, `tech_lead`, and `backend`. `documentVisible` (lines 125-130) passes only `approved` and `review_team`. Roles `ui_ux`, `qa`, `frontend`, and `mobile` therefore see no documents. Stage 1 changes `planning-audience.ts`, which is the realtime broadcast audience (lines 52-65), not the read gate. The routes row says "read for all members", which does not reach the service rule. Goal 1 depends on agents reading product context, so the read path the goal needs is missing.
* **Rationale & Recommendation:** Specify the product-context read rule in `documentAccess` and `documentVisible`, or on a separate read path. State which roles read drafts and which read published pages. Add the file and test rows to Stage 1.

### Stage 0 ships playbook text that names tools not yet built - Severity: Blocker
* **Reviewer Lens:** `egm-zoom-out` (B2)
* **Affected Scope:** Stage 0 playbook row (line 143); Stage 1 tool rows (lines 163-168)
* **Discrepancy Description:** Stage 0 adds "product-context reads" to the builder, ui_ux, and qa playbooks and bumps `GUIDE_VERSION`. The page read and write tools are created in Stage 1. If Stage 0 ships alone, agents are told to call tools that are not registered. The version bump also makes agents re-read the guide now.
* **Rationale & Recommendation:** Stage 0 playbook text must not name page tools. Move that text to Stage 1, or ship it with the tools. Stage 0 should fix the `documents_list` text and add logging only.

### One owner per project conflicts with the workspace-level product model, and the delete rule is unsafe - Severity: Major
* **Reviewer Lens:** `egm-zoom-out` (M2), `egm-inventive-catalyst` (finding 1)
* **Affected Scope:** Overview (lines 13, 15); Decision 1 (lines 73-76); open question (line 56); repository insert (`server/src/repositories/planning-documents.repository.ts`, lines 46-48)
* **Discrepancy Description:** The Overview says a workspace is one product, but the page is described as one per project. The insert picks the oldest project in the workspace, and Stage 1 does not change that insert, so "one per project" cannot be produced as written. Deleting that project would delete the workspace's product context. Line 56 records the delete rule as "recorded here, not decided".
* **Rationale & Recommendation:** Choose workspace-level ownership, which matches "a workspace is one product", or set `project_id` explicitly from the editor's project. Decide the delete rule before Stage 1: block the delete while pages exist, or soft-delete pages. A workspace-level owner separates product context from project lifecycle.

### Size cap has three meanings, and Stage 0 cannot measure it - Severity: Major
* **Reviewer Lens:** `egm-zoom-out` (M5, M6), `egm-inventive-catalyst` (finding 2, Nit D partly)
* **Affected Scope:** Goal 2 (line 28); Stage 0 measurement (lines 52, 147); Decision 1 (line 76); repository row (line 162); error row (lines 170, 179)
* **Discrepancy Description:** Goal 2 says each page has a cap. Decision 1 says the cap applies to the whole multi-project read result, so one shared budget can drop a whole project's page with no per-project guarantee. Line 170 defines a write-side "size cap reached" error, but line 179 tests a read "over the cap". Those agree only if oversize writes are stored, which the document never says. The cap is to come from a Stage 0 measurement of real reads, but pages do not exist until Stage 1. The measurement window is "set by the author" (line 147) and is not an open question. The existing 500,000-character content limit (`validText(input.content, 500_000)` in `planning.ts`, lines 171 and 202) is not mentioned. No rule turns a measurement into a number.
* **Rationale & Recommendation:** Fix a provisional per-page write cap now, aligned with the existing 500,000-character limit or with a stated reason. Make the read return each page up to that cap, with a per-page `truncated` flag and a total budget that keeps at least one entry per project. State that Stage 0 measures response sizes of existing document reads, or mark the cap as provisional. Add the measurement window to open questions and define the Stage 2 exit check.

### Agent identity, write roles, and draft overwrite are undefined - Severity: Major
* **Reviewer Lens:** `egm-zoom-out` (M4), `egm-inventive-catalyst` (finding 3)
* **Affected Scope:** Overview (line 15); Goal 3 (line 29); mcp-access row (line 163); routes row (line 168); test row (line 178)
* **Discrepancy Description:** The Overview and Goal 3 say agents draft through MCP. The routes row says write tools are for PM and tech lead only, and line 178 refuses writes from members. The key roles in `MCP_KEY_ROLES` (`server/src/models/mcp.ts`, line 1) do not include "builder". The builder guide serves `frontend` and `mobile` (`server/src/services/mcp-guides.ts`, about line 351). The document does not say how an agent is told apart from a person, so "agents cannot publish" (line 169) has no enforcement point. `createPlanningDocument` (`planning.ts`, line 169) and `revisePlanningDocument` (line 201) call `requirePlanningPm`, which admits only the PM (lines 83-85). The design says the tech lead creates and updates pages, but no guard change is listed. Separately, nothing stops an agent's draft update from overwriting a PM's edit in the portal. There is no version check, although `planning_document_versions` exists.
* **Rationale & Recommendation:** Define agent identity explicitly (key type or role) and gate write and publish on it. Name the guard change for the tech lead's create and update. Require the current version id on draft updates, and refuse stale writes with a named code. Agents will need to handle conflict responses.

### Generic BRD and PRD write paths accept product-context pages - Severity: Major
* **Reviewer Lens:** `egm-zoom-out` (M1)
* **Affected Scope:** Decision 1 (line 71); repository row (line 162); Non-goal 3 (line 37)
* **Discrepancy Description:** `findPlanningDocument` (`planning-documents.repository.ts`, line 24) filters only `epic_id IS NULL`, so it returns pages. `documentRow` (`planning.ts`, lines 107-110) uses it. `setPlanningDocumentStatus` (lines 216-226) lets a PM or approver move a non-PRD draft to `approved`, which is a second publish path that skips the planned publish step. `deletePlanningDocument` (lines 237-240) deletes pages in `draft` or `discarded`. Decision 1 says every read and list query must exclude the kind. Stage 1 lists only the list queries.
* **Rationale & Recommendation:** Exclude `product_context` in `findPlanningDocument`, or block it by kind in the generic status, revise, and delete paths. Name the publish guard explicitly so the approval path cannot be used to publish a page.

### Shared list queries and rollback behavior are incomplete - Severity: Major
* **Reviewer Lens:** `egm-zoom-out` (M8), `egm-inventive-catalyst` (finding 5)
* **Affected Scope:** Decision 1 (lines 67-68, 71); repository rows (lines 28-29, 162); tests (line 179)
* **Discrepancy Description:** Line 68 says widening the kind check keeps old code working in a rollback, but that holds only until the first page is created. Old list queries (repository lines 28-29) have no exclusion, so after a server rollback pages appear in BRD and PRD lists. Line 71 requires the exclusion in every list and read, but line 162 names only the BRD and PRD list queries and line 179 tests only those. Spec, design, contract, and drafting queries are not covered.
* **Rationale & Recommendation:** Filter on kind, not only on `epic_id`, in every query that touches `planning_documents`. Add a Stage 1 step that enumerates each such query. Ship the exclusion before the first page is created, and document the rollback effect on reads and how it is handled.

### Open decisions are written as settled - Severity: Major
* **Reviewer Lens:** `egm-zoom-out` (M7), `egm-inventive-catalyst` (Nit C, merged)
* **Affected Scope:** Overview (line 15); Goal 3 (line 29); Non-goal 10 (line 44); tests (lines 176-177); open questions (lines 53-55); line 54
* **Discrepancy Description:** Publish through MCP and draft visibility are listed as open questions, yet the Overview, Goals, and tests treat them as decided ("members read published pages"). Published status is also open, and the publish step depends on it. If "published" maps to `approved`, the publish step reuses `requirePlanningApprover` (`planning.ts`, lines 216-219), which is an approval-flow change that the Overview rules out.
* **Rationale & Recommendation:** Mark each item as decided with the author's confirmation, or make Stage 1 wait on it. Mark the Overview as a working assumption where it is one.

### Existing draft and revise paths are not reused - Severity: Major
* **Reviewer Lens:** `egm-zoom-out` (M3)
* **Affected Scope:** Stage 1 rows (lines 161, 163)
* **Discrepancy Description:** `createPlanningDocument` (`planning.ts`, lines 168-198) already validates, inserts version 1, records an event, and takes `kind` as a parameter. `revisePlanningDocument` (lines 200-214) already does the versioned update with `expectedVersion`. The epic draft and revise tools (`epic_document_draft`, `epic_document_revise`; `server/src/services/mcp-tool-catalog.ts` lines 62-63; `server/src/models/mcp.ts` lines 160-161) are the existing agent pattern. The document cites none of them, and Stage 1 adds new create and update functions across about 20 server and web files.
* **Rationale & Recommendation:** Extend the existing create and revise functions with the kind, cite the epic draft and revise tools as the pattern, and cut the Stage 1 file list to what is new.

### The provenance trade-off is accepted without mitigation - Severity: Major
* **Reviewer Lens:** `egm-inventive-catalyst` (finding 6)
* **Affected Scope:** Alternatives F and G (lines 80-86, 122-132)
* **Discrepancy Description:** Option 1 leaves new epics and stories with no link to why they exist. The document rejects link options because a copy goes stale or a page delete silently sets the link to NULL. Both are fixable. A link can point to an immutable `planning_document_versions` row, so the copy does not go stale. A page delete can be a soft delete that keeps a tombstone, so no link goes silently NULL. The document treats the choice as the only option.
* **Rationale & Recommendation:** Keep provenance as a live link, but point it at a version row or a tombstone-backed page id, and record the delete path. Note that version retention is then needed for the link to resolve.

### Miss trigger and read-before-write cannot be measured - Severity: Major
* **Reviewer Lens:** `egm-inventive-catalyst` (finding 7)
* **Affected Scope:** Alternative D (line 114); Stage 0 logging (lines 142, 147); Problem (lines 21-23); Goal 1 (line 27)
* **Discrepancy Description:** Search is deferred until "measurement shows misses", but Stage 0 logs only tool name, key id, workspace id, result code, size, and request id. None of these shows a miss, so the trigger cannot fire. Goal 1 and the Problem rely on agents reading product context before they change work, but the playbook is advice and Stage 0 does not record whether a session read a page before its first write. The team cannot tell whether the fix works.
* **Rationale & Recommendation:** Log a per-session flag for "product-context read before first write", and log whether a read returned zero pages or was truncated. Define the miss signal in writing, for example a read that returns no matching page followed by a retry. Avoid logging query text unless a privacy review allows it.

### Logging fields do not match the claim - Severity: Nit
* **Reviewer Lens:** `egm-zoom-out` (N2)
* **Affected Scope:** Stage 0 logging row (line 142)
* **Discrepancy Description:** The row says the fields match `logRequest` plus `tool`. `logRequest` in `server/src/app.ts` (line 20) takes only `method`, `path`, `status`, `durationMs`, and `requestId`. Key id, workspace id, result code, and response size are new. Response size is what the size-cap decision depends on.
* **Rationale & Recommendation:** List the full new field set.

### Backend playbook fix has no target text - Severity: Nit
* **Reviewer Lens:** `egm-zoom-out` (N3)
* **Affected Scope:** Stage 0 playbook row (line 143); `server/src/services/mcp-guides.ts` (line 306); `server/src/routes/mcp.ts` (line 205)
* **Discrepancy Description:** The backend line already matches the tool's rule, apart from "confirmed" versus "approved". The tool description says "all of them for the PM and the tech lead, approved ones for backend".
* **Rationale & Recommendation:** Give the exact replacement text.

### Test row partly repeats existing assertions - Severity: Nit
* **Reviewer Lens:** `egm-zoom-out` (N4)
* **Affected Scope:** Stage 0 test row (line 144)
* **Discrepancy Description:** `server/src/routes/mcp-issues.test.ts` (line 63) and `mcp-standard.test.ts` (line 249) already assert `GUIDE_VERSION`.
* **Rationale & Recommendation:** State which assertion is new.

### Events row does not match the code - Severity: Nit
* **Reviewer Lens:** `egm-zoom-out` (N5)
* **Affected Scope:** Stage 1 events row (line 165)
* **Discrepancy Description:** `server/src/services/events.ts` (lines 38-46) maps route paths to realtime scopes, not to event names. The existing `planning/documents` prefix already maps to `documents`. Event names come from `event()` calls such as `planning.ts` lines 195, 211, and 231.
* **Rationale & Recommendation:** No change is needed unless the new routes use a different prefix. Say so in the row.

### Problem section refers to an unseen review - Severity: Nit
* **Reviewer Lens:** `egm-zoom-out` (N6)
* **Affected Scope:** Problem (line 23)
* **Discrepancy Description:** "This is a finding from the review and must be checked again in Stage 0" points to a source the reader cannot see.
* **Rationale & Recommendation:** Summarize the finding in place, or remove the sentence.

### Web app folder is not explained - Severity: Nit
* **Reviewer Lens:** `egm-zoom-out` (N7)
* **Affected Scope:** Stage 1 web row (line 181)
* **Discrepancy Description:** The document uses `web-new-2`. `cloud/AGENTS.md` names `web/`, which does not exist.
* **Rationale & Recommendation:** Say which folder is the portal.

### Non-goal 2 gives the wrong reason - Severity: Nit
* **Reviewer Lens:** `egm-zoom-out` (N1)
* **Affected Scope:** Non-goal 2 (line 36)
* **Discrepancy Description:** Missing pgvector rules out vector search only. Postgres full-text search is built into `postgres:17-alpine`. Alternative D (line 114) gives the real reason, which is that search is deferred until measurement shows misses.
* **Rationale & Recommendation:** Use the Alternative D reason here.

### Alternatives are long, and most give no rationale - Severity: Nit
* **Reviewer Lens:** `egm-zoom-out` (N8), `egm-inventive-catalyst` (Nit B, merged)
* **Affected Scope:** Alternatives section (lines 88-132); "Reason for Rejection" entries (lines 96, 102, 108, 120, 126, 132)
* **Discrepancy Description:** Most entries say the author did not state a reason. The trade-off is listed, but no rationale exists, so later readers may assume one.
* **Rationale & Recommendation:** Cut rejected options to one line each, and mark unrecorded rationales as unrecorded.

### sourceOutdated wording implies a deletion path - Severity: Nit
* **Reviewer Lens:** `egm-inventive-catalyst` (Nit A)
* **Affected Scope:** line 86; line 80; line 38
* **Discrepancy Description:** Line 86 says `sourceOutdated` is NULL "once the source is deleted", but line 80 says nothing is deleted or rewritten and line 38 says BRD rows are not deleted.
* **Rationale & Recommendation:** Reword line 86 to describe the state without implying a deletion path.

### Stage 2 has no measurable exit - Severity: Nit
* **Reviewer Lens:** `egm-inventive-catalyst` (Nit D)
* **Affected Scope:** Stage 2 (line 198); Stage 0 measurement window (line 147)
* **Discrepancy Description:** Stage 2 names "installed clients have moved off those tools" as its trigger, with no measurable threshold. Stage 3 uses a log window.
* **Rationale & Recommendation:** Give Stage 2 a measurable exit check and define the Stage 0 measurement window.

### Join needs a note on index or volume - Severity: Nit
* **Reviewer Lens:** `egm-inventive-catalyst` (Nit E)
* **Affected Scope:** repository row (line 162); schema note (line 155)
* **Discrepancy Description:** The read joins `planning_documents` to `projects` by workspace, and line 155 says "no other column or index".
* **Rationale & Recommendation:** Note whether the join needs an index or is acceptable at current volume.

---

**Totals:** 3 Blocker, 9 Major, 11 Nit.
