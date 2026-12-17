# Goldfish Review Report

**Target:** `/home/respati/Projects/my-github-repo/RestriFlow/cloud/docs/designs/workspace-wiki.md` (lines 178 to 261, from "## Detailed Implementation" to the end)

Lines 1 to 177 were read for context only. Line numbers below refer to the target document unless a codebase path is given. Codebase paths are relative to `cloud/`.

**Standard:** `implementation-readiness-standard.md` (implementation readiness and codebase details reviewers). No standard for the style reviewer.

## Reviewer Status

| Reviewer | Status | Raw findings (Blocker / Major / Nit) |
| --- | --- | --- |
| `egm-implementation-readiness` | completed | 4 / 23 / 3 |
| `egm-codebase-details` | completed | 1 / 11 / 3 (its summary line says 8 Major, but its list has 11) |
| `egm-style` | completed | 1 / 8 / 13 |

No reviewer found nothing. All three reported findings, so no reviewer is marked "no findings." Findings below are deduplicated. Each one lists every reviewer that raised it.

**Severity totals after deduplication: 6 Blocker, 27 Major, 17 Nit (50 findings).**

## Prioritized Findings (Blockers -> Major -> Nits)

### Size cap has no value, no unit, and no derivation rule - Severity: Blocker
* **Reviewer Lens:** `egm-implementation-readiness` (B1), `egm-style` (3)
* **Affected Scope:** 189 to 191, 172, 186
* **Discrepancy Description:** The cap is set from logged `documents_read` sizes for BRD and PRD documents "for the window the author sets." The window is unset (spec line 70). The spec says BRD and PRD are not used in production (spec line 25), so the proxy data may not exist. The log field `responseBytes` counts bytes, but the cap unit is characters (spec line 65). The text calls the cap "a choice made in v3, not an author decision," but the spec says the author sets it. No formula is given (maximum, percentile, or multiple).
* **Rationale & Recommendation:** Record the cap value and unit in the document. If no proxy data exists, state the fallback. Give the formula and window. Add "cap recorded" to the Stage 0 exit check. Log characters, or convert bytes to characters and say how.

### Over-cap behavior is contradictory - Severity: Blocker
* **Reviewer Lens:** `egm-style` (1), `egm-implementation-readiness` (M8)
* **Affected Scope:** 206, 214, 234
* **Discrepancy Description:** Line 206 says the read applies the cap and sets `truncated` when content is cut. Line 234 expects `truncated: true` with "no silent cut." Line 214 adds an error code, "size cap reached." A developer cannot tell whether an over-cap read returns cut content or an error.
* **Rationale & Recommendation:** Choose one behavior. Remove or re-scope the "size cap reached" code if it is unused. State the exact reply fields for a cut read. Replace "no silent cut" with a plain statement.

### The new read tool is placed where the role gate is open - Severity: Blocker
* **Reviewer Lens:** `egm-codebase-details` (1)
* **Affected Scope:** 210, 212, 233
* **Discrepancy Description:** The document adds both tools to `documentTools` and says "Roles are enforced here" in `server/src/routes/mcp.ts`. In `server/src/models/mcp.ts`, `documentTools` (line 153) is included only in the `pm`, `tech_lead`, and `backend` role lists (lines 164 to 167). `toolsForRoles` (lines 184 to 185) returns every entry in `MCP_TOOLS` for every role, with a temporary override. The per-role gate is therefore open today. The spec requires `product_context_read` for all roles (spec line 114), so the document must decide where the tool lives. As written, the listing test at line 233 can pass for the wrong reason.
* **Rationale & Recommendation:** State the temporary override in `models/mcp.ts` and say whether it is lifted for the new tools before Part A ships. Place `product_context_read` in the all-roles list, not `documentTools`. Make the listing test assert role-specific results, not the override.

### The two new MCP tools have no contracts - Severity: Blocker
* **Reviewer Lens:** `egm-implementation-readiness` (B2)
* **Affected Scope:** 210 to 212
* **Discrepancy Description:** `product_context_read` and `product_context_draft` have no parameter names, types, required flags, reply fields (including `truncated`), description text, or catalog entry content.
* **Rationale & Recommendation:** Add a table for each tool with parameters, types, required flags, reply fields, and the description text. Give the catalog entry content.

### Part A playbook text for builder, ui_ux, and qa is not in any stage - Severity: Blocker
* **Reviewer Lens:** `egm-implementation-readiness` (B3)
* **Affected Scope:** 96, 182 to 189, 193 to 236
* **Discrepancy Description:** The spec puts playbook text for the builder, ui_ux, and qa roles in Part A, and it must ship with the tools it names (spec lines 31, 96). The Stage 0 row for `mcp-guides.ts` covers only the backend text. No Stage 1 row changes the builder, ui_ux, or qa playbooks.
* **Rationale & Recommendation:** Add a Stage 1 row for the three playbooks, with file, wording, and a test in `mcp-guides.test.ts`. Sequence it with tool registration.

### Editing a published page is undefined - Severity: Blocker
* **Reviewer Lens:** `egm-implementation-readiness` (B4)
* **Affected Scope:** 205, 213, 220
* **Discrepancy Description:** The spec leaves open whether an edit sends a published page back to draft or keeps the published version live (spec line 67). The DetailedRange says "update a draft," and the portal editor lets PM and Tech Lead edit, but it does not say what an edit of an approved page does or which error it returns.
* **Rationale & Recommendation:** Record the decision and the error code before Stage 1 starts. If the decision is open, mark Stage 1 blocked on it.

### Stage 0 logging is underspecified - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness` (M1), `egm-codebase-details` (2, 13)
* **Affected Scope:** 186, 189
* **Discrepancy Description:** The per-call path is `runToolCall` in `server/src/routes/mcp.ts` (lines 836 to 859), with four return points: the guide gate, the replay return, the success return, and the `AppError` return. The document names only "the MCP tool dispatch." It does not say which return points log, where a refused call that fails auth before dispatch is logged, what `keyId` and `workspaceId` hold for an unauthenticated call, how `responseBytes` is measured, or what level to use. "The same logger call as `logRequest`" does not name the call. `logRequest` (`server/src/app.ts` line 20) logs with the message `'request'` and maps status 400 and above to warn. The test row says "the refusal code" without naming it, and does not say how the test captures log output. The document also does not say whether DBDesign and Stitchkit proxied tool calls (`ctx.apps.mcp`, around line 791) are in scope, though the goal is "every MCP tool call."
* **Rationale & Recommendation:** Name `runToolCall` as the single log point and list which return points log. Give the source of each field, the log level, the refusal code the test asserts, and the log-capture method. State whether proxied app tools are in scope.

### Stage 0 guide change has no expected test text or version rule - Severity: Major
* **Reviewer Lens:** `egm-codebase-details` (3), `egm-implementation-readiness` (M2)
* **Affected Scope:** 187 to 188
* **Discrepancy Description:** `server/src/services/mcp-guides.test.ts` has no assertion about `documents_list`, the backend playbook, or approved PRDs. The document says "update the expected backend text," but there is no existing expected text to update. The implementer must also write replacement wording that matches the tool description at `routes/mcp.ts` line 205. The document does not say whether `GUIDE_VERSION` (currently `'2026-12-01.1'`, line 5) changes in Part A. Agents that cached an old version may not re-read the change.
* **Rationale & Recommendation:** State the new assertion to add. Give the replacement sentence. Say whether the guide version is bumped in Part A.

### Migration has no DDL - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness` (M3)
* **Affected Scope:** 199
* **Discrepancy Description:** The migration is described as "replace the kind check." It gives no constraint name, no drop-and-add statement, and no note on whether the `issues.source_document_id` foreign key behavior (SET NULL on delete, spec line 89) needs a change.
* **Rationale & Recommendation:** Give the constraint name and the exact DDL. State whether any `issues` constraint changes.

### Create and update functions have no signatures or validation rules - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness` (M4, M10)
* **Affected Scope:** 205, 207
* **Discrepancy Description:** `services/planning.ts` create and update have no signatures, inputs, or validation (title, content, length). The new agent functions in `services/mcp-access.ts` have no signatures either; "follow the pattern near lines 146 to 157" leaves them to the implementer. The spec says one page per project (spec line 13), but the document does not say what happens when a second page is created for the same project.
* **Rationale & Recommendation:** Give signatures and validation rules. State the behavior when a page already exists for the project.

### Version rules for draft update and publish are missing - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness` (M5)
* **Affected Scope:** 205 to 206
* **Discrepancy Description:** The document does not say whether a draft update creates a new `planning_document_versions` row or overwrites the current one, or what publish does to the version. `source_version` and `sourceOutdated` depend on this (spec lines 84 to 87).
* **Rationale & Recommendation:** State the version behavior for create, update, and publish.

### Existing helpers are named for reuse but their rules do not match the new roles - Severity: Major
* **Reviewer Lens:** `egm-codebase-details` (4)
* **Affected Scope:** 205 to 207
* **Discrepancy Description:** The document asks for create, update, and publish without naming the existing helpers. `createPlanningDocument` (`server/src/services/planning.ts` line 168) requires PM through `requirePlanningPm` (line 169) and accepts only `brd` and `prd` (line 171). `isPm` (lines 65 to 72) rejects a Tech Lead who lacks the PM discipline, but the spec gives Tech Lead draft rights. `revisePlanningDocument` (lines 200 to 214) requires PM with no `via` argument, so an agent key acting for a PM cannot use it. It also sets status to `draft` for any non-BRD kind (line 208), so reusing it for updates could silently demote an approved page. `setPlanningDocumentStatus` (lines 216 to 234) already moves draft to approved with `requirePlanningApprover` (line 217), which covers owner, PM, and Tech Lead (`isApprover`, lines 88 to 95). Line 224 already allows that move for non-PRD kinds. The document does not mention any of this.
* **Rationale & Recommendation:** Name the helper each new function reuses. Give the guard for Tech Lead drafting. Pass `via` for agent keys. Say whether publish reuses `setPlanningDocumentStatus` and how an edit of an approved page is handled.

### Project ownership of a page cannot be written from the existing code - Severity: Major
* **Reviewer Lens:** `egm-codebase-details` (5)
* **Affected Scope:** 205 to 206, 242 to 249
* **Discrepancy Description:** `planning_documents.project_id` exists (migration `0023_agile_projects.sql` line 188, NOT NULL with cascade in `0024_issues_data.sql` lines 151 to 153). `insertPlanningDocument` in `server/src/repositories/planning-documents.repository.ts` (lines 46 to 48) sets `project_id` to the workspace's oldest project by subquery, so the create path has no project choice. The single-row select (line 24) and the list select (line 29) do not return `project_id`. The Part B "same project" check needs it.
* **Rationale & Recommendation:** Add a `projectId` input to the create path and route. Use an explicit insert, like the epic-document insert at line 120. Add `project_id` to the select at line 24.

### Route paths, methods, bodies, and tool schemas are not given - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness` (M12), `egm-codebase-details` (6)
* **Affected Scope:** 207, 209, 213, 222
* **Discrepancy Description:** Stage 1 says to add portal routes for create, update, publish, and read, with no path, method, body, or response shape. The web service and view depend on these. Existing routes are at `server/src/routes/planning.ts` line 17 (`planning/documents`) and line 24 (`planning/documents/upload`). The MCP input schemas for both new tools are also missing, and so is the shape of `truncated`.
* **Rationale & Recommendation:** Give a route table with method, path, body, response fields, and allowed roles. Give both MCP input schemas.

### Published-page read is underspecified - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness` (M7)
* **Affected Scope:** 206
* **Discrepancy Description:** The DetailedRange does not define the return shape, the ordering of pages across projects, the result for a workspace with no published pages, the filter (workspace and `approved` status), or any limit on the number of projects or total reply size.
* **Rationale & Recommendation:** Define the reply fields, ordering, empty-result behavior, and filters.

### Error codes are unnamed, and existing codes are not reused - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness` (M9, M20), `egm-codebase-details` (7), `egm-style` (6)
* **Affected Scope:** 209, 214, 231 to 234, 242 to 249
* **Discrepancy Description:** Stage 1 asks for three new codes (page not found, page not a draft, size cap reached) without code names, HTTP status, or English and Indonesian messages. The existing `PLANNING_NOT_FOUND` (`server/src/lib/errors/codes.ts` line 59, status 404) already covers a missing document, and `PLANNING_CONFLICT` (line 60, status 409) fits "not a draft." The tests and Part B refer to "the named code" for member writes, agent publishes, PRD refusals, and cross-project sources, and no such code is named anywhere. The document does not say which layer enforces the role rules (route, `planning-audience.ts`, or service).
* **Rationale & Recommendation:** Reuse `PLANNING_NOT_FOUND` and `PLANNING_CONFLICT` where they fit. Name each new code with its status and both messages in `en.ts` and `id.ts`. Name the enforcement layer for each role rule.

### The single-document read is not filtered by kind, and the Tech Lead draft path contradicts the role table - Severity: Major
* **Reviewer Lens:** `egm-codebase-details` (9)
* **Affected Scope:** 205, 206, 115
* **Discrepancy Description:** The list queries are named for the kind exclusion (lines 24 to 29), but the single read by id at line 24 has no kind filter. `documentRow` and `getPlanningDocument` (`services/planning.ts` line 149) use it. A published page would therefore be readable through `documents_read` by any role that passes `documentAccess`. `documentAccess` (`services/planning.ts` lines 117 to 121) gives a Tech Lead only review access, so a Tech Lead cannot read draft pages through `documents_read`. That contradicts the role table (spec line 115), which says Tech Lead reads drafts.
* **Rationale & Recommendation:** State the rule for the single read by id. Say how a Tech Lead reads drafts.

### The file list misses several places that must change - Severity: Major
* **Reviewer Lens:** `egm-codebase-details` (8, 14)
* **Affected Scope:** 205 to 213, 225 to 234
* **Discrepancy Description:** Adding a tool also requires entries in `server/src/models/mcp.ts` `MCP_READ_TOOLS` (line 73, used by viewers at line 107) and in the `roleTools` lists (lines 163 to 171). `server/src/routes/mcp.ts` `MCP_WRITES` (lines 66 to 67) is needed for `product_context_draft`, because the guide gate and broadcast depend on it. A list at line 106 contains `planning_draft_item` and probably needs the new write tool. For Tech Lead visibility, `documentVisible` (`services/planning.ts` lines 125 to 130) and `canReadDocument` (line 136) need a product-context branch. The document names only `planning-audience.ts`. On the web side, `features/portal/utils/portal-route.test.ts` exists and is not in the tests table, and `features/portal/hooks/use-portal.viewmodel.ts` consumes `readRoute` and `routeUrl`.
* **Rationale & Recommendation:** Add each of these to the file list or state why it is unchanged.

### Part B guide and tool-description edits name only one line - Severity: Major
* **Reviewer Lens:** `egm-codebase-details` (10)
* **Affected Scope:** 245 to 246
* **Discrepancy Description:** The approved-PRD guidance in `server/src/services/mcp-guides.ts` appears at lines 112 to 113, 147, 158, 183, 300, and 388 to 390 (the `prdId` prompt). The `documents_list` backend text at line 306 is covered by Stage 0. The `planning_draft_item` schema in `server/src/routes/mcp.ts` has `sourceSection` in its properties (line 218) and a description that says "from an approved PRD" and "copied exactly from the PRD" (line 220). The document lists only the required array (line 219).
* **Rationale & Recommendation:** List each line to change in `mcp-guides.ts` and `routes/mcp.ts` lines 218 to 220.

### The web publish summary target does not match the document - Severity: Major
* **Reviewer Lens:** `egm-codebase-details` (11)
* **Affected Scope:** 247
* **Discrepancy Description:** A search of `web-new-2/src` finds no PRD text in the publish summary. `features/portal/utils/epic-workflow.utils.ts` holds spec, design, and contract gate logic (lines 62 and 89 to 104) and no summary that mentions PRDs.
* **Rationale & Recommendation:** Name the function or string that carries the PRD wording, or remove the row if the wording lives on the server.

### Draft visibility is an unconfirmed assumption built into the change - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness` (M15)
* **Affected Scope:** 208, 173
* **Discrepancy Description:** The `planning-audience.ts` change says "the role rule above." That is the role table marked "working assumption" in the spec (lines 66, 112 to 119). The spec says the author has not confirmed it.
* **Rationale & Recommendation:** Get the rule confirmed before Part A, or state the default in the DetailedRange and mark it provisional. Cite the table by heading and line.

### The tests table misses required cases - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness` (M16)
* **Affected Scope:** 231 to 234
* **Discrepancy Description:** Missing cases: cross-workspace isolation for `product_context_read`; a project with no page; a page from another workspace; the edit of an approved page (see the editing Blocker); the cap boundary, including multi-byte characters, since the unit is characters; and a check that existing BRD and PRD rows stay readable (spec line 42). The Risks table says draft visibility is "tested in the portal" (spec line 173), but no portal test is listed.
* **Rationale & Recommendation:** Add these cases and a portal test.

### Exit checks do not say how to avoid silent skips - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness` (M17), `egm-style` (4)
* **Affected Scope:** 191, 236, 249
* **Discrepancy Description:** `cloud/AGENTS.md` says route tests skip without a database and the run still passes, and that `PUBLIC_WEB_URL` must be `http://localhost:5174` for the CSRF tests. The Stage 0 and Part A exit checks name neither the command nor the skip count. The Part B exit check lists no test files and no typecheck, lint, or build. The Part A and Part B checks name "the web build" without saying which app. Stage 1's typecheck and lint are generic.
* **Rationale & Recommendation:** Give the exact commands (`bun run cloud:typecheck`, `cloud:lint`, `cloud:test`, `cloud:build`, `api:typecheck`, and `api:test` with `PUBLIC_WEB_URL` and `TEST_DATABASE_URL`). Require zero skips for the new route tests. List the Part B test files and checks.

### Stage gates and step order are missing - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness` (M18)
* **Affected Scope:** 191, 193 to 236
* **Discrepancy Description:** There is no explicit gate between Stage 0 and Stage 1 beyond the measurement window (see the cap Blocker). The Stage 1 steps (migration, repository, service, route, web) are listed without order beyond the exit check. The spec rule that playbook text ships with the tools it names (spec line 96) is not in the DetailedRange.
* **Rationale & Recommendation:** Add an ordered step list and a gate list, with the check for each gate.

### Part B provenance writes are missing - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness` (M19)
* **Affected Scope:** 242 to 244
* **Discrepancy Description:** The DetailedRange does not say that `createPlanningItem` must store `source_document_id` and `source_version`, leave `source_section` empty, or what `sourceOutdated` does (spec lines 84 to 90). The implementer must go to the spec for this.
* **Rationale & Recommendation:** Add the write steps and the `sourceOutdated` behavior to the Part B rows.

### The Part B publish rule is unconfirmed - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness` (M21)
* **Affected Scope:** 243
* **Discrepancy Description:** The spec says the author has not confirmed that replacing the approved-PRD publish check is intended (spec line 68). The DetailedRange implements it.
* **Rationale & Recommendation:** Get the author's confirmation, or mark the row blocked until it is given.

### The Part B client gate has no check - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness` (M22)
* **Affected Scope:** 238, 258 to 260
* **Discrepancy Description:** Part B waits until the desktop app and MCP package send the page as the source (spec line 106). The DetailedRange does not say how to confirm this, who signs off, or what log result counts as ready.
* **Rationale & Recommendation:** Add a gate with a stated check, such as zero PRD-source requests in the logs over a set window, and name the sign-off owner.

### The project-delete mitigation has no step - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness` (M23)
* **Affected Scope:** 174 (Risks), 178 to 261 (no step)
* **Discrepancy Description:** The Risks table says the portal shows counts before a project delete. The DetailedRange has no step for this, no cascade statement for pages, and no decision on blocking the delete (spec line 69 says that is open).
* **Rationale & Recommendation:** Add a step for the count display and the cascade behavior, or move the mitigation out of Part A with a note.

### "Approved" and "published" are used for the same state - Severity: Major
* **Reviewer Lens:** `egm-style` (8)
* **Affected Scope:** 205, 242, 243, 244, 249
* **Discrepancy Description:** Lines 205 and 242 use `approved`. Lines 243, 244, and 249 use "published page." Line 242 also says "the given page" without saying given by what, and "in the same project" without a reference.
* **Rationale & Recommendation:** State once that a published page has status `approved`. Then use "published" throughout the section.

### "Publish" refers to both a page and an epic - Severity: Major
* **Reviewer Lens:** `egm-style` (7)
* **Affected Scope:** 243, 247
* **Discrepancy Description:** Elsewhere "publish" means publishing a page (lines 117, 205, 213). Here "publish check" (line 243) and "publish summary" (line 247) mean publishing an epic or item. A reader may apply the page rule to the epic check, or the reverse.
* **Rationale & Recommendation:** Write "epic publish" for the item check and "page publish" for pages, and define each once.

### Line 209 gives an instruction that contradicts itself - Severity: Major
* **Reviewer Lens:** `egm-style` (5)
* **Affected Scope:** 209
* **Discrepancy Description:** "Map the page routes to a scope" is followed by "already covers them, so confirm and add a test rather than a new branch." The reader cannot tell whether to add a branch.
* **Rationale & Recommendation:** Replace with "Do not add a branch. Confirm the existing `documents` branch covers `planning/documents/...` and add a test." Also say how the confirmation is done (`events.ts` `planningScopeOf`, line 38, with the branch at line 40).

### The Later Stages trigger conflicts with the spec - Severity: Major
* **Reviewer Lens:** `egm-style` (9)
* **Affected Scope:** 253, 254
* **Discrepancy Description:** Line 253 says "after clients have moved off those tools." Line 254 says "after the log shows zero write calls for the window set by the author." Spec line 43 says "zero calls."
* **Rationale & Recommendation:** Pick one gate condition, define its window, and state whether reads count.

### Page and document, and playbook and guide, are used for the same things - Severity: Major
* **Reviewer Lens:** `egm-style` (2, 17)
* **Affected Scope:** 187, 191, 208, 209, 246
* **Discrepancy Description:** `mcp-guides.ts` is called "playbook text" in Part A and "guide text" in Part B. A page is called a "document" at lines 208 and 209, which reads as a different thing from a page.
* **Rationale & Recommendation:** Use "guide" for `mcp-guides.ts` throughout. State once that a page is a `planning_documents` row with kind `product_context`, then use "page" in prose.

### `cloud/AGENTS.md` names a `web/` folder that does not exist - Severity: Nit
* **Reviewer Lens:** `egm-implementation-readiness` (M14), `egm-codebase-details` (verified)
* **Affected Scope:** 216 to 225
* **Discrepancy Description:** The document names `web-new-2/` as the portal, which the codebase supports. `cloud/AGENTS.md` names `web/`, which does not exist. An implementer reading AGENTS.md will be misled.
* **Rationale & Recommendation:** Keep the `web-new-2` paths. Name the app once in the section, and note that AGENTS.md is stale.

### Jargon and an undefined status - Severity: Nit
* **Reviewer Lens:** `egm-style` (10)
* **Affected Scope:** 187, 246
* **Discrepancy Description:** "Source of truth" is a phrase the cloud guide bans from comments. "Confirmed BRDs" uses a status that is not defined in the document.
* **Rationale & Recommendation:** Replace "source of truth" with "the reference." Define or drop "confirmed."

### One field has three names - Severity: Nit
* **Reviewer Lens:** `egm-style` (11)
* **Affected Scope:** 186, 189
* **Discrepancy Description:** `resultCode`, "result code," and "refusal code" name one field.
* **Rationale & Recommendation:** Use `resultCode` in code references and "result code" in prose.

### Path base and app names are inconsistent - Severity: Nit
* **Reviewer Lens:** `egm-style` (12)
* **Affected Scope:** 180, 191, 236, 260
* **Discrepancy Description:** Line 180 says paths are relative to `cloud/`, but lines 191 and 260 write `cloud/AGENTS.md`. "The web build" does not say which app, while line 216 uses `web-new-2`.
* **Rationale & Recommendation:** Use one path base and name the app in each build check.

### Bold labels stand in for headings - Severity: Nit
* **Reviewer Lens:** `egm-style` (13)
* **Affected Scope:** 195, 201, 216, 227
* **Discrepancy Description:** Stage 1 uses bold labels instead of heading levels. Stage 0 and Part B use none.
* **Rationale & Recommendation:** Make these level-four headings, or use one table per part, consistently.

### The "Why" column gives a location, not a reason - Severity: Nit
* **Reviewer Lens:** `egm-style` (14)
* **Affected Scope:** 207, 210 to 213, 221 to 225
* **Discrepancy Description:** Examples: "Tool descriptions live here," "The catalog lists every tool," "Keys live here," "The portal has both." Line 221 says "the folder" without naming it. Line 225 says "the route table is here" without a referent.
* **Rationale & Recommendation:** Give the reason for each change. Name the folder or file explicitly.

### Cross-reference "the role rule above" is unclear - Severity: Nit
* **Reviewer Lens:** `egm-style` (15)
* **Affected Scope:** 208, 209
* **Discrepancy Description:** "Above" could mean this section or the spec.
* **Rationale & Recommendation:** Cite the roles table by heading and line range.

### Actors are not defined - Severity: Nit
* **Reviewer Lens:** `egm-style` (16)
* **Affected Scope:** 220, 231 to 233
* **Discrepancy Description:** "Member," "user," and "agent" are used for actors without definition, and "user" and "agent" overlap.
* **Rationale & Recommendation:** Define each actor once and use the same term in the test cases.

### "Draft item" and draft page status share a word - Severity: Nit
* **Reviewer Lens:** `egm-style` (18)
* **Affected Scope:** 244, 245
* **Discrepancy Description:** `draftMcpItem` and `planning_draft_item` create items. Elsewhere "draft" means a page status.
* **Rationale & Recommendation:** Add a note that "draft item" is a tool-name term and does not change status.

### The join is described without tables or columns - Severity: Nit
* **Reviewer Lens:** `egm-style` (19)
* **Affected Scope:** 206
* **Discrepancy Description:** "Joins through `projects` to `workspace_id`" does not name the tables or columns.
* **Rationale & Recommendation:** Write "joins `planning_documents` to `projects` and filters on `projects.workspace_id`."

### Line 245 has a parenthetical definition and an unclear change - Severity: Nit
* **Reviewer Lens:** `egm-style` (20)
* **Affected Scope:** 245
* **Discrepancy Description:** "(the page)" defines the page id as a parenthetical. "Change the required fields to" does not say which field is removed.
* **Rationale & Recommendation:** Name the removed field and define the page id once.

### The Later Stages heading contradicts its list - Severity: Nit
* **Reviewer Lens:** `egm-style` (21)
* **Affected Scope:** 251
* **Discrepancy Description:** "Later Stages (not in this document)" lists four stages.
* **Rationale & Recommendation:** Rename to "Later Stages (not specified here)."

### The release-order summary is incomplete - Severity: Nit
* **Reviewer Lens:** `egm-style` (22)
* **Affected Scope:** 260
* **Discrepancy Description:** The text says "server first, then the clients." `cloud/AGENTS.md` requires merge, tag, deploy, and a production check before the client merge.
* **Rationale & Recommendation:** Name the four steps, or link to the AGENTS.md section by its exact heading.

### Line references have no search method - Severity: Nit
* **Reviewer Lens:** `egm-implementation-readiness` (N1)
* **Affected Scope:** 180, 205 to 213, 242 to 244
* **Discrepancy Description:** "Check it again before the edit" and "about line" references give no way to find the location if the number has moved.
* **Rationale & Recommendation:** Give a search pattern or symbol name for each file.

### Portal route key, i18n keys, summary wording, and version format are not given - Severity: Nit
* **Reviewer Lens:** `egm-implementation-readiness` (N2)
* **Affected Scope:** 222 to 225, 246 to 247
* **Discrepancy Description:** The route key and URL segment, i18n key names and label text, the publish summary wording, and the `GUIDE_VERSION` format are not given.
* **Rationale & Recommendation:** Provide the names and wording, or state the pattern the implementer must follow.

### Stage 1 exit check uses generic command names - Severity: Nit
* **Reviewer Lens:** `egm-implementation-readiness` (N3)
* **Affected Scope:** 236
* **Discrepancy Description:** Typecheck and lint are named without commands. The Stage 0 check is more exact.
* **Rationale & Recommendation:** List the exact commands, as in the Stage 0 check.

### Files are not marked Create, Modify, or Delete - Severity: Nit
* **Reviewer Lens:** `egm-codebase-details` (12)
* **Affected Scope:** 182 to 236
* **Discrepancy Description:** Only some rows say "(new)." The rest are implied as modify, so the file boundary is not explicit.
* **Rationale & Recommendation:** Add a Create, Modify, or Delete marker to every row.
