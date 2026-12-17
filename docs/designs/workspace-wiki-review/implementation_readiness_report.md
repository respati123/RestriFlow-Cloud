# Goldfish Review Report

**Target:** `/home/respati/Projects/my-github-repo/RestriFlow/cloud/docs/designs/workspace-wiki.md` (`lines 168-263`, DetailedRange only; lines 1-167 read as context)
**Mode:** Stage 9, Implementation Readiness Test
**Standard:** `implementation-readiness-standard.md` (used by the implementation readiness and codebase details reviewers)
**Path base:** file paths in the target are relative to `cloud/` (for example `server/...` and `web-new-2/...`).

**Totals:** 🔴 Blocker: 7 | 🟡 Major: 16 | 🟢 Nit: 18

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-implementation-readiness` | completed |
| `egm-codebase-details` | completed |
| `egm-style` | completed |

No reviewer was retried. All three reported.

## Reviewer Results

### egm-implementation-readiness

Found findings. Contributed to B1 to B5, M3 to M5, M7 to M15, and N-items on wording and base directory. Its raw findings were deduplicated against the style lens.

### egm-codebase-details

Found findings. Contributed to B6, B7, M16, and N12 to N18. It also checked every path, line number and symbol named in the section, and confirmed that `web-new-2/` is the live portal folder (see Discarded Findings).

### egm-style

Found findings. Contributed to B2, B3, B4, B5, B7, M1 to M5, M7 to M11, M14, and the wording Nits.

---

## Prioritized Findings (Blockers -> Major -> Nits)

### 🔴 Blocker B1: Stage 2 refuses writes that installed clients still call - Severity: Blocker
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-style` (line 170 summary)
* **Affected Scope:** `Lines 170, 229-233, 263` (Stage 2 and the out-of-repo note); context line 31 (Goal 5), line 237 (Stage 3 gate)
* **Discrepancy Description:** The Stage 2 table refuses `planning_upload_brd` and `planning_draft_prd` (line 230). Line 263 says the desktop app and the MCP package call those tools and "must keep working until Stage 3 is complete." Goal 5 requires installed clients to keep working. Line 170 says Stage 2 stops only the writes "that the server allows from new items," but the table refuses all BRD and PRD creation. The Stage 3 gate (zero write calls, line 237) comes after Stage 2, so the measurement cannot protect the clients Stage 2 breaks. The section also does not say whether the BRD and PRD create routes in `server/src/routes/planning.ts` are refused in Stage 2 (line 202 keeps them until Stage 3).
* **Rationale & Recommendation:** Pick one meaning for Stage 2. If installed clients must keep working until Stage 3, move the write refusals into Stage 3 and keep only the new-item change in Stage 2 (optional source fields and the removed approved-PRD check). If refusals stay in Stage 2, name the error code and the response that old clients receive, and state the portal route behavior. Rewrite line 170 to match the table.

### 🔴 Blocker B2: Stage 4 changes the epic approval gate that the document says it leaves alone - Severity: Blocker
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-style`
* **Affected Scope:** `Lines 254-259`; context lines 39 (Non-goal 5) and 53 (open question)
* **Discrepancy Description:** Non-goal 5 says this document does not change the epic approval gate. Line 53 says which check Stage 4 removes is an unconfirmed assumption. Stage 4 still removes publish check (b) and portal summary check (c) as firm instructions. The checks are named only as "check (b)" and "check (c)" from "the review," which the reader cannot see. Stage 4 has no test rows.
* **Rationale & Recommendation:** Either move Stage 4 out of this document, or define checks (b) and (c) inside this document with code anchors, record the author's confirmation, reconcile Non-goal 5, and add test rows for the publish check change.

### 🔴 Blocker B3: The page status mapping is not stated - Severity: Blocker
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-style`
* **Affected Scope:** `Lines 107, 114, 194, 211`
* **Discrepancy Description:** Line 194 says "Add a status mapping for pages: draft, then published." Line 107 says the mapping of "published" to an existing status must be stated before implementation. It is not stated anywhere in lines 168-263. The allowed transitions are also missing (publish, unpublish, edit a published page, publish an already published page). The section does not say whether each save writes a `planning_document_versions` row, although line 114 says version history is reused.
* **Rationale & Recommendation:** Add a mapping table (page status to existing status value). Add a transition table that lists each allowed and refused transition and the error code for each refusal. State the rule for editing a published page and whether each save writes a version row. Add a test for each transition.

### 🔴 Blocker B4: The size cap is undefined, and the read response shape is unclear - Severity: Blocker
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-style`
* **Affected Scope:** `Lines 28, 51, 195, 196, 201, 203`
* **Discrepancy Description:** Line 195 requires "a size cap and a `truncated` flag" but gives no cap value, no unit (characters, bytes, or tokens), no decision on whether the cap rejects writes or truncates reads, and no response shape. Line 51 says the number comes from Stage 0 measurement, but no Stage 0 row records it. Line 195 describes a read of "the pages of every project in the workspace." Lines 196 and 201 describe "read a page." The section does not say whether the MCP read returns one page, a tree, or every page. The "size cap reached" error (line 203) has no trigger, and line 28 says a capped read never cuts silently, which means it need not fail.
* **Rationale & Recommendation:** State the cap value or the named constant and where its value comes from, plus the unit and whether it applies on write or read. Define the read response fields (content, `truncated`, and any others) and what the MCP read returns. Define when the size-cap error fires, or remove it.

### 🔴 Blocker B5: The Stage 1 API surface is not named, and the delete routes are missing - Severity: Blocker
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-style`
* **Affected Scope:** `Lines 196, 198, 200-203, 218-223`
* **Discrepancy Description:** These are not named: HTTP methods and paths for create, update, move, publish, and delete (line 202); MCP tool names and schemas for the three page tools (lines 196, 200, 201); agent function names and signatures (line 196); event names and payloads (line 198); error code identifiers and their English and Indonesian text (line 203); client service function names (line 220); query key shapes (line 221); i18n keys (line 222); and the route path for the page view (line 223). The delete confirmation (line 218) needs a subtree count, but no route or repository function provides it, and no route is listed for delete.
* **Rationale & Recommendation:** Add one table per surface with the exact name, method and path, request and response fields, allowed roles, and error codes. Add the delete route and the subtree-count route. Name who writes the Indonesian messages.

### 🔴 Blocker B6: The portal route target file does not contain a route table - Severity: Blocker
* **Reviewer Lens:** `egm-codebase-details`
* **Affected Scope:** `Line 223`
* **Discrepancy Description:** The row says the route table is in `web-new-2/src/app/App.tsx` and that "the app shell is in this file." `cloud/web-new-2/src/app/App.tsx` (lines 36-43) only wraps `PortalPage` in the query client and the toaster. Route parsing and URL building are in `cloud/web-new-2/src/features/portal/utils/portal-route.ts` (`PortalRoute` at line 21, `readRoute` at line 31, `routeUrl` at line 43).
* **Rationale & Recommendation:** Name `cloud/web-new-2/src/features/portal/utils/portal-route.ts` as the file to change, and state the route key the new page uses.

### 🔴 Blocker B7: The Stage 4 line range for the PRD wording contains no PRD text - Severity: Blocker
* **Reviewer Lens:** `egm-codebase-details`, `egm-style` (wording)
* **Affected Scope:** `Line 259`
* **Discrepancy Description:** The row says lines 43-117 of `cloud/web-new-2/src/features/portal/utils/epic-workflow.utils.ts` hold "the wording for the PRD check." Those lines cover the spec, design, and contract gates (`gateStateForDocument`, `summarizeEpicGates`, `computeEpicNextStep`). A search of that file finds no PRD or BRD text. A search of `cloud/web-new-2/src` finds "prd" only as a fixture value in `mcp-catalog.test.ts` (lines 13 and 39). The row also does not say whether "wording" means displayed text or the check logic.
* **Rationale & Recommendation:** Find where check (c) actually lives and cite the real lines. State whether the check logic, the displayed text, or both are removed.

### 🟡 Major M1: Between Stage 2 and Stage 4, new epics fail the publish check - Severity: Major
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `Lines 229, 258`
* **Discrepancy Description:** Stage 2 removes the approved-PRD check, so new epics and stories carry no source. Stage 4 removes the publish check that requires an approved PRD source. If the stages ship apart, a new sourceless epic cannot pass publish in the interim. The section does not say whether the stages ship together.
* **Rationale & Recommendation:** Require Stage 4 to ship with or before Stage 2, or define the interim behavior.

### 🟡 Major M2: Stage 3 does not list the BRD and PRD document routes - Severity: Major
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `Lines 202, 239-251`
* **Discrepancy Description:** Line 202 says the `planning/documents` routes stay for BRD and PRD "until Stage 3." The Stage 3 table does not list `server/src/routes/planning.ts`. A reader cannot tell whether those routes are removed in Stage 3 or kept.
* **Rationale & Recommendation:** Add a Stage 3 row for the routes, or state that they remain.

### 🟡 Major M3: The kind removal contradicts the scope statement - Severity: Major
* **Reviewer Lens:** `egm-style`, `egm-implementation-readiness` (line 252)
* **Affected Scope:** `Lines 15, 104, 252`
* **Discrepancy Description:** Line 104 says "Only the BRD and PRD kinds are removed in this change set." Line 15 says no table or code that holds them is removed in this document. Line 252 says the kind check "stays as it is," but Stage 1 widens it. An implementer cannot tell whether a migration narrows the kind check.
* **Rationale & Recommendation:** State whether the BRD and PRD kinds leave the CHECK in this change set. If they do, specify that migration. If they do not, make line 104 and line 252 match, and say that the check keeps `product_context`.

### 🟡 Major M4: Tree rules and their error codes have no implementation step - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-style` (error codes)
* **Affected Scope:** `Lines 110-113, 194, 203, 229-230`
* **Discrepancy Description:** The decided rules are: refuse a move that makes a page its own ancestor (named error), refuse a move deeper than 5 levels, delete the whole subtree, and show the subtree count before delete. No Stage 1 row says where these are enforced, how ancestry is checked, or how depth is counted (root is level 0 or 1). The error list at line 203 has no cycle or depth code. Lines 111 and 229-230 refer to "a named error" or "a named error code" without naming it.
* **Rationale & Recommendation:** Add a row for the tree logic that names the function, the ancestry query, the depth convention, and the cycle and depth error codes.

### 🟡 Major M5: The migration is under-specified, and the index columns are unclear - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-style`
* **Affected Scope:** `Lines 105, 109, 113, 188, 195`
* **Discrepancy Description:** The new CHECK constraint text and its name are not given. The `parent_id` type, reference target, and `ON DELETE` action are not given, although line 113 decides CASCADE. The index is "on workspace and kind," but the section does not say whether `planning_documents` has a workspace column. Line 109 says a project owns pages, and line 195 says reads join through the project. No rollback step is given, although line 105 raises rollback safety. The word "safe" in the Why column is an absolute claim (see N2).
* **Rationale & Recommendation:** Write the exact DDL (constraint, column type, foreign key action, and index columns) and the rollback statement.

### 🟡 Major M6: The BRD and PRD list exclusion is partial and has no test - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`
* **Affected Scope:** `Lines 108, 195, 209-212`
* **Discrepancy Description:** The repository row names only lines 24-29. Line 108 requires every list and read query to be checked. The section does not list the other readers of `planning_documents`. No test checks that page rows are absent from BRD and PRD list responses.
* **Rationale & Recommendation:** List each query by file and function, with the exclusion predicate. Add a test that creates a page and asserts it is absent from BRD and PRD listings.

### 🟡 Major M7: Draft visibility conflicts with the agent read, and is unconfirmed - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-style`
* **Affected Scope:** `Lines 52, 196-197, 211`; context line 52
* **Discrepancy Description:** Line 197 says members and agents see published pages only. Line 211 presents the draft rule as "the author's access rules." Line 52 says draft visibility is an unconfirmed working assumption. Line 196 gives agents a read function, so an agent cannot read a draft it wrote under this rule.
* **Rationale & Recommendation:** Mark draft visibility as an assumption pending author confirmation. State whether the agent read returns the agent's own drafts. Encode the rule in one place and reference it from the test row.

### 🟡 Major M8: MCP role rules and MCP publish are not specified - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-style` (MCP publish)
* **Affected Scope:** `Lines 13, 29, 196, 201, 202`
* **Discrepancy Description:** Line 13 and Goal 3 (line 29) say the PM and Tech Lead publish "in the web portal or through MCP." Line 201 lists three MCP tools (create draft, update draft, read) and no publish tool. The publish route is portal HTTP only (line 202). The section does not say whether an agent acting for a PM or Tech Lead can publish, or what refusal applies.
* **Rationale & Recommendation:** Decide the MCP publish question. Either add a PM or Tech Lead publish tool and state how the server tells a person from an agent, or state that publish is portal-only and fix lines 13 and 29. For each tool, state the allowed roles and the enforcement point.

### 🟡 Major M9: The Stage 0 log line and playbook text are under-specified - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-style`
* **Affected Scope:** `Lines 178-180, 212`
* **Discrepancy Description:** The log line has no format, field names, log level, dispatch point, or source for "key id." No Stage 0 test checks the log line. Line 212 adds that test only in Stage 1. The playbook fix at line 179 gives no replacement wording. The conflicting text is at `server/src/services/mcp-guides.ts` around line 306, and the tool's own description in `server/src/routes/mcp.ts` line 205 says "all of them for the PM and the tech lead." The new `GUIDE_VERSION` value is not given for Stages 0, 2, or 3.
* **Rationale & Recommendation:** State the log fields, the dispatch point, and the key id source. Add Stage 0 tests for a successful call and a refused call. Give the replacement wording (cite `routes/mcp.ts` line 205 as the source of truth). State the new `GUIDE_VERSION` value for each bump.

### 🟡 Major M10: The test plan is vague and has gaps - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-style`, `egm-codebase-details` (planning.test.ts does not exist)
* **Affected Scope:** `Lines 209-212, 249-250`
* **Discrepancy Description:** Test rows say "test X" or "add cases for X" with no named cases, inputs, or expected results. There are no tests for: the tree rules (cycle, depth 5 vs 6, subtree count); migration effects; the BRD and PRD list exclusion (M6); Stage 2 refusals and optional source fields; `createPlanningItem` without an approved PRD; the Stage 4 publish check removal; or the web view (delete count and publish role gating). Line 209 says "new, or add to the existing planning tests." The file `server/src/services/planning.test.ts` does not exist, so the choice is still open.
* **Rationale & Recommendation:** Name each case with its input, action, and expected result, covering the edge cases. Choose one test file name.

### 🟡 Major M11: The Stage 3 gate cannot be measured as written - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-style`
* **Affected Scope:** `Lines 54, 178, 237, 263`
* **Discrepancy Description:** The window length is blank; line 54 says the author sets it. The log location, retention, query, and whether refused calls count are not defined. Line 263 requires "telemetry" for the desktop app and the MCP package, and the telemetry source is not named. Line 237 uses "the Stage 0 log." The two terms may refer to different data.
* **Rationale & Recommendation:** State the window in days (or an owner and a date), the log fields and filter, storage and retention, the telemetry source or its owner, and that refused calls count toward the total.

### 🟡 Major M12: Removal anchors are unstable, and the response to a removed tool is undefined - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`
* **Affected Scope:** `Lines 194, 241-249`
* **Discrepancy Description:** The anchors are line ranges and "around" ranges. Stage 3 removes `server/src/services/planning.ts` lines 171-190, and Stage 1 adds the `product_context` create path at line 171 of the same file. A removal by line range could delete the new path. Line 249 says tests cover the "write refusal," but Stage 3 removes the tools. The response a client gets for a removed tool is not stated. Line 248 asks to remove "the BRD and PRD write instructions" without naming the sentences.
* **Rationale & Recommendation:** Anchor each removal to a function or symbol name. State the exact response for a call to a removed tool (error code and shape). List the guide sections to remove.

### 🟡 Major M13: The web view details are not specified - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`
* **Affected Scope:** `Lines 218-223`
* **Discrepancy Description:** The editor type is not named. Non-goal 8 (line 42) excludes rich text, so plain text or markdown is implied but not stated. The tree component, its props and state, the source of the PM and Tech Lead role, the source of the delete count, the hook names and return fields, and the route path are not given.
* **Rationale & Recommendation:** Add a short component spec that covers these items.

### 🟡 Major M14: The out-of-repo section lists no files, and the release checkpoints are not mapped - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-style`
* **Affected Scope:** `Lines 172, 261-263`
* **Discrepancy Description:** Line 172 says the desktop and MCP files are in their own section. Line 263 says the file list is not in this repo. No file list is given. Line 263 says the order follows `cloud/AGENTS.md` but does not map its checkpoints (server merge, tag, deploy, production check, client merge) to Stages 1-3. It also does not say whether the client release lands before or after the Stage 3 deploy.
* **Rationale & Recommendation:** List the client files, or mark them as outside this document with an owner. Map each stage to a release checkpoint. State the client release order relative to the Stage 3 deploy.

### 🟡 Major M15: No stage has an exit check - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`
* **Affected Scope:** `Lines 170-263`
* **Discrepancy Description:** No stage lists an exit check (typecheck, lint, API tests with `TEST_DATABASE_URL`, and the build, as `cloud/AGENTS.md` requires). Stage 1 combines a migration with server and web code and does not say whether the migration deploys before or with the server code.
* **Rationale & Recommendation:** Add a checkpoint row to each stage with the commands and expected results. State the migration deploy order.

### 🟡 Major M16: The planning_draft_item line number points at a different tool - Severity: Major
* **Reviewer Lens:** `egm-codebase-details`
* **Affected Scope:** `Line 231`
* **Discrepancy Description:** The row says `planning_draft_item` is at line 215 of `cloud/server/src/routes/mcp.ts`. Line 215 is `planning_draft_prd`, which Stage 3 removes. `planning_draft_item` starts at line 216, and its required list is at line 219. Editing line 215 would change the wrong tool.
* **Rationale & Recommendation:** Correct the reference to `planning_draft_item` (line 216, required list at line 219) and re-check the line before editing.

### 🟢 Nit N1: Unclear phrases in Stage 2 and Stage 0 - Severity: Nit
* **Reviewer Lens:** `egm-style`, `egm-implementation-readiness`
* **Affected Scope:** `Lines 170, 178, 229`
* **Discrepancy Description:** "Stage 2 in the staging" could be read as the staging environment. The intended meaning is probably "the Stage 2 step." "Key id" (line 178) is not defined.
* **Rationale & Recommendation:** Replace "in the staging" with "the Stage 2 step." Define "key id."

### 🟢 Nit N2: "Safe" is an absolute claim - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `Line 188`
* **Discrepancy Description:** "Widening it is safe for old code" has no evidence in the row. Line 105 gives the narrower reason: existing writes still pass the widened check.
* **Rationale & Recommendation:** Replace "safe" with the narrower claim.

### 🟢 Nit N3: The Stage 3 "archive" term is not defined - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `Line 241`
* **Discrepancy Description:** "Reads of the archive remain" uses a term the document does not define.
* **Rationale & Recommendation:** Use "existing BRD and PRD rows," which the document already uses.

### 🟢 Nit N4: "The deferred change" is not identified - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `Line 259`
* **Discrepancy Description:** The phrase refers to a change that lines 168-263 do not name.
* **Rationale & Recommendation:** Name the change or point to the section that defines it.

### 🟢 Nit N5: The "Why" column gives locations, not reasons - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `Lines 178, 198, 199, 200, 249` and others
* **Discrepancy Description:** Several rows say where something is ("The event routing map is at lines 38 to 45," "The document text list is here," "The catalog lists each MCP tool") and not why the change is needed.
* **Rationale & Recommendation:** Rewrite each Why cell to state the reason for the change.

### 🟢 Nit N6: "Describe the page tools in the models" is vague - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `Line 199`
* **Discrepancy Description:** The row does not say what to add to `server/src/models/mcp.ts` (types, schema, or descriptions).
* **Rationale & Recommendation:** State the content to add.

### 🟢 Nit N7: `planning_draft_item` behavior on existing items is not stated - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `Line 231`
* **Discrepancy Description:** The row says the server accepts the source fields from old clients and ignores them "for new items." It does not say what happens when the tool is called on an existing item.
* **Rationale & Recommendation:** State the behavior for existing items.

### 🟢 Nit N8: The "(reported)" markers are used inconsistently - Severity: Nit
* **Reviewer Lens:** `egm-style`, `egm-implementation-readiness`
* **Affected Scope:** `Lines 172, 179, 198-203, 241, 247-250, 258-259`
* **Discrepancy Description:** Some line numbers are marked "(reported)" and others are not. Unmarked numbers (for example lines 171, 188, 194-197, 224, 229, 231, 233, 243, 245-246) have no stated source, and the note on line 172 does not say which were verified.
* **Rationale & Recommendation:** Mark every line number with its source, or say that unmarked numbers come from the drafting search.

### 🟢 Nit N9: "Keep" rows appear in the change table - Severity: Nit
* **Reviewer Lens:** `egm-implementation-readiness`
* **Affected Scope:** `Lines 233, 245-246`
* **Discrepancy Description:** Rows that say "keep" are listed in a change table. `server/src/services/issue-import.ts` is listed in Stage 2 with "keep the import path working" and no change.
* **Rationale & Recommendation:** Move "keep" rows to a do-not-change list. State whether `issue-import.ts` changes in Stage 2.

### 🟢 Nit N10: The path base is not stated - Severity: Nit
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-codebase-details`
* **Affected Scope:** `Lines 172, 188-263`
* **Discrepancy Description:** The paths are written as `server/...` and `web-new-2/...` with no stated base. They are relative to `cloud/`.
* **Rationale & Recommendation:** State the base directory once, at the top of Detailed Implementation.

### 🟢 Nit N11: The web catalog test has no Stage 1 row - Severity: Nit
* **Reviewer Lens:** `egm-implementation-readiness`
* **Affected Scope:** `Lines 200, 250`
* **Discrepancy Description:** Stage 1 adds catalog entries (line 200), but the web catalog test `web-new-2/src/features/portal/utils/mcp-catalog.test.ts` appears only in Stage 3 (line 250).
* **Rationale & Recommendation:** State whether the web catalog test changes in Stage 1, and add a row if it does.

### 🟢 Nit N12: Line 244 cites the wrong kind of line in `issue-import.ts` - Severity: Nit
* **Reviewer Lens:** `egm-codebase-details`
* **Affected Scope:** `Line 244`
* **Discrepancy Description:** Line 42 of `cloud/server/src/services/issue-import.ts` is a status guard inside `draftBacklogFromPrd` (defined at line 31). It is not the import itself.
* **Rationale & Recommendation:** Cite the function and the guard line.

### 🟢 Nit N13: Stage 3 `mcp.ts` line cites are approximate - Severity: Nit
* **Reviewer Lens:** `egm-codebase-details`
* **Affected Scope:** `Line 241`
* **Discrepancy Description:** "Around lines 104 and 213" are approximate. Line 104 is the `REPLAYABLE` set entry for `planning_upload_brd`. Line 213 is inside that tool's handler (definition at lines 208-214). `planning_draft_prd` is defined at line 215.
* **Rationale & Recommendation:** Cite the exact lines or the symbol names.

### 🟢 Nit N14: The `models/mcp.ts` line cite points at a comment - Severity: Nit
* **Reviewer Lens:** `egm-codebase-details`
* **Affected Scope:** `Line 199`
* **Discrepancy Description:** "Line 152" in `cloud/server/src/models/mcp.ts` is a comment. The `documentTools` array starts at line 153.
* **Rationale & Recommendation:** Cite line 153, or the symbol name.

### 🟢 Nit N15: The `planning-audience.ts` "prd branch" range is loose - Severity: Nit
* **Reviewer Lens:** `egm-codebase-details`
* **Affected Scope:** `Line 197`
* **Discrepancy Description:** Lines 60-64 of `cloud/server/src/services/planning-audience.ts` are the whole document branch. The PRD condition is on line 63.
* **Rationale & Recommendation:** Cite the PRD condition line, or say "the document branch, lines 60-64."

### 🟢 Nit N16: The guide test does not check the version - Severity: Nit
* **Reviewer Lens:** `egm-codebase-details`
* **Affected Scope:** `Line 179`
* **Discrepancy Description:** `cloud/server/src/services/mcp-guides.test.ts` checks guide text only. It has no `GUIDE_VERSION` assertion.
* **Rationale & Recommendation:** Say that the test checks text, and add the version assertion if the version must be verified.

### 🟢 Nit N17: The Stage 3 test list names files that do not reference the tools - Severity: Nit
* **Reviewer Lens:** `egm-codebase-details`
* **Affected Scope:** `Line 250`
* **Discrepancy Description:** `cloud/web-new-2/src/features/portal/utils/mcp-catalog.test.ts` does not name the write tools. `planning.test.ts` and `issue-import.test.ts` reference BRD and PRD document kinds, not the MCP tool names.
* **Rationale & Recommendation:** Name the actual assertions that change in each file.

### 🟢 Nit N18: Two test files have no paths - Severity: Nit
* **Reviewer Lens:** `egm-codebase-details`
* **Affected Scope:** `Line 252`
* **Discrepancy Description:** `legacy-tables-drop.test.ts` and `epic-feature-schema.test.ts` have no paths. They are at `cloud/server/src/legacy-tables-drop.test.ts` and `cloud/server/src/epic-feature-schema.test.ts`.
* **Rationale & Recommendation:** Give the full paths.

---

## Discarded Findings

* **Style finding: `web-new-2/` conflicts with `cloud/AGENTS.md`.** The codebase check showed `web-new-2` is the live portal per the root `package.json`. The path is correct and is not a finding. The base-directory point is kept as N10.
* **Implementation readiness finding that `web-new-2/` is unrecognised.** Same reason as above. Discarded.

## Verified (no mismatch found by the codebase check)

* `server/migrations/0030_epic_feature_documents.sql` lines 28-29 contain the kind CHECK `brd, prd, spec, design, contract`. Latest migration is 0040, so 0041 is the next free number.
* `server/src/services/planning.ts`: `DocumentKind` at line 44; kind check in create at line 171; status logic at line 224; approved-PRD check at lines 274-275; publish check at lines 396-402.
* `server/src/repositories/planning-documents.repository.ts`: the `epic_id IS NULL` filter and the `LIMIT 100` are at line 29, within the cited lines 24-29.
* `server/src/services/mcp-access.ts` lines 146-157 cover the BRD upload and PRD draft functions.
* `server/src/services/events.ts` lines 38-46 contain the `planningScopeOf` map.
* `server/src/services/mcp-tool-catalog.ts` lines 52-61 contain the write and read entries.
* `server/src/routes/mcp.ts` lines 924-937 hold the `planning-document` resource.
* `server/src/app.ts` request logging has no tool name, as the document claims.
* `server/src/services/mcp-guides.ts`: `GUIDE_VERSION` is `'2026-12-01.1'`, and the conflicting `documents_list` text is near line 306.
* `server/src/routes/planning.ts` has the `planning/documents` routes.
* `server/src/lib/errors/codes.ts` has the `PLANNING_*` codes. `server/AGENTS.md` sets the bilingual message rule.
* `server/src/models/prd-outline.ts` and its test file exist.
* The release order in `cloud/AGENTS.md` (server first, then the client) matches line 263.
