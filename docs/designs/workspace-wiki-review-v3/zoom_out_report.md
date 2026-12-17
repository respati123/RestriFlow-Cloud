# Goldfish Review Report: workspace-wiki (v3, Zoom Out stage)

**Target:** `/home/respati/Projects/my-github-repo/RestriFlow/cloud/docs/designs/workspace-wiki.md` (full file, v3)
**Code checked against:** `/home/respati/Projects/my-github-repo/RestriFlow/cloud` (read and grep only; nothing edited)
**Context:** GoldfishContext none. Earlier reports in other folders were ignored.

Code paths below are relative to the code root above, for example `server/src/services/planning.ts`.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-zoom-out` | completed |
| `egm-inventive-catalyst` (REVIEW mode, capped at Major or Nit) | completed |

## Totals

🔴 Blocker: 1 · 🟡 Major: 14 · 🟢 Nit: 9 · Total: 24

## Prioritized Findings (Blockers -> Major -> Nits)

### 1. Role gates do not hold on the MCP path - Severity: 🔴 Blocker
* **Reviewer Lens:** `egm-zoom-out` (B1). `egm-inventive-catalyst` also found it (its #1) and rated it Major. The combined report uses the higher severity because the design's own refusal tests cannot pass on the current code.
* **Affected Scope:** doc lines 108-119, 173, 206, 212, 231-233.
* **Discrepancy Description:** `toolsForRoles` (`server/src/models/mcp.ts` 182-186) returns every MCP tool for every role. `via()` (`server/src/services/mcp-access.ts` 81-84) sets the planning flag for any member. `isPm` (`server/src/services/planning.ts` 65-72) and `readsAsPm` (line 118) then return true for any non-viewer with that flag. So any non-viewer MCP key passes `requirePlanningPm`, reads drafts, and writes as a PM. `draftMcpPrd` already works this way for PRDs (`mcp-access.ts` 143-147). The role check in `requireWorkspace` (`mcp-access.ts` 73) always passes. Keys have no role column; roles come from the owner's memberships (`mcp-access.ts` 38). Doc line 110 says agents act with the key's role, which is not true on the MCP path. The `frontend` refusal test at line 233 would fail today.
* **Rationale & Recommendation:** Make the product-context write check use the owner's real disciplines (`via.roles`, `mcp-access.ts` 62-76), not `via.planning`. Make restoring per-role tool lists a Part A precondition, or make the guard independent of the tool list. Correct line 110 and add the `frontend` refusal test to Part A. Narrowing access removes write rights current members have. That conflicts with line 94 ("no existing behavior changes"), so it needs its own release step and the author's sign-off.

### 2. Generic planning routes accept product-context pages, and line 89 is wrong - Severity: 🟡 Major
* **Reviewer Lens:** `egm-zoom-out` (M2), `egm-inventive-catalyst` (#2 and N6).
* **Affected Scope:** doc lines 89, 205-208; open question at line 67.
* **Discrepancy Description:** `DELETE planning/documents/:id` (`server/src/routes/planning.ts` 43-46) calls `deletePlanningDocument` (`services/planning.ts` 236-246), which checks only status and dependents, not kind. A PM can therefore delete an unused draft or discarded page directly, which contradicts line 89. `PATCH` (`revisePlanningDocument`, `planning.ts` 208) and `POST .../status` (`setPlanningDocumentStatus`, `planning.ts` 224) accept any document id. The status route lets an approver move a draft non-PRD document to `approved`. `documentAccess` and `documentVisible` (`planning.ts` 117-130) apply no kind filter. `documents_read` (`mcp-access.ts` 130-134) returns full content and history with no cap.
* **Rationale & Recommendation:** Give product-context rows their own route set, or add a kind guard that rejects `product_context` with a named code in revise, delete, status, and read. Make `product_context_read` and the new publish route the only paths. Correct line 89 and list the real delete and transition rules. Detailed Implementation must list every generic path that changes.

### 3. Editing a published page un-publishes it and can block epic publishing - Severity: 🟡 Major
* **Reviewer Lens:** `egm-inventive-catalyst` (#6). Partly covered by `egm-zoom-out` (M2).
* **Affected Scope:** doc lines 67, 68, 87, 88, 243.
* **Discrepancy Description:** `revisePlanningDocument` (`planning.ts` 208) and `planning-documents.repository.ts` 60 set status to `draft` for any non-BRD kind on revise. That is an existing precedent for open question 67, which does not mention it. `publishPlanningEpic` (`planning.ts` 402) requires `source.currentVersion === epic.sourceVersion`, so every page edit blocks publishing of epics built on the older version. Line 68 says the existing check needs an approved PRD source. The check is kind-agnostic, so "apply the same rule" in Part B keeps the version-equality clause unless the doc says otherwise.
* **Rationale & Recommendation:** Separate draft and published versions, for example with a `published_version` pointer. Edits then never un-publish a page, and new epics use the published version. State whether a version mismatch blocks publishing or only marks the epic stale. Decide open question 67 explicitly.

### 4. Tech leads cannot create or update drafts through the existing guard - Severity: 🟡 Major
* **Reviewer Lens:** `egm-zoom-out` (M1), `egm-inventive-catalyst` (N7, Nit there).
* **Affected Scope:** doc lines 114-117, 213.
* **Discrepancy Description:** `isPm` (`planning.ts` 65-72) admits the owner, the `pm` discipline, or an MCP key with the planning flag. It does not admit `tech_lead`. `createPlanningDocument` (169), `revisePlanningDocument` (200-201), `createPlanningItem` (271), and `deletePlanningDocument` (238) all call `requirePlanningPm`. The roles table therefore contradicts the path the doc says it reuses. `createPlanningDocument` has no gate for tech lead, and the publish gate (line 99) admits the owner.
* **Rationale & Recommendation:** Add a separate guard for product-context writes that admits `tech_lead`, or change the table to PM-only and say so. For each action in the roles table, name the gate function it uses.

### 5. "Same project" has no defined project for agents - Severity: 🟡 Major
* **Reviewer Lens:** `egm-zoom-out` (M3), `egm-inventive-catalyst` (#5).
* **Affected Scope:** doc lines 15, 54, 86, 116, 213, 242.
* **Discrepancy Description:** `insertPlanningItem` (`server/src/repositories/planning-items.repository.ts` 47-51) and `insertPlanningDocument` (`server/src/repositories/planning-documents.repository.ts` 46-48) both pick the workspace's oldest project. The MCP draft schemas (`server/src/routes/mcp.ts` 215-221) take no project id. `findPlanningDocument` (repository line 24) does not select `project_id`, although the column is NOT NULL (migration 0024, 150-153). The second project in a workspace cannot get its own page, and the Part B same-project check cannot tell projects apart. Neither change appears in the change tables.
* **Rationale & Recommendation:** Decide whether v1 has one effective planning project per workspace. If not, add an explicit `projectId` to the create and draft tools, route, and service. Default to the oldest project only when it is omitted, matching `issueScope` (`server/src/routes/mcp.ts` 299-303). Add `project_id` to the select and define the same-project check.

### 6. The size cap is gated on a measurement that cannot be taken yet - Severity: 🟡 Major
* **Reviewer Lens:** `egm-zoom-out` (M4), `egm-inventive-catalyst` (#7).
* **Affected Scope:** doc lines 25, 32, 65, 70, 96, 172, 186, 191, Stage 0 gate.
* **Discrepancy Description:** Line 191 sizes the cap from logged `documents_read` responses for BRD and PRD. Line 25 says those documents are not used in production, so the proxy is probably empty. The request logger (`server/src/app.ts` 20-25) logs status, duration, and route only, so no size data exists before Stage 0 ships. Line 65 defines the cap in characters, while line 186 logs `responseBytes`, which includes the JSON envelope and multi-byte UTF-8 text. The read tool and the playbook (line 96) wait on the log window (line 70). The team already has a write-time pattern: `projects.product_goal` is capped at 2,000 characters in the database (migration 0023, line 8), and planning content is validated at 500,000 characters (`planning.ts` 171).
* **Rationale & Recommendation:** Measure now with `char_length(content)` over existing `planning_document_versions` rows. This is a read-only query, and any production read needs explicit approval. Enforce a write-time maximum with a stated number, as `product_goal` does. If read-time truncation stays, use one constant with a stated value. Log `contentChars`, not bytes. Remove the Stage 0 gate or state what it measures. The cap may need revisiting after the first real pages.

### 7. Alternatives are rejected without recorded reasons, and the one-field option is misdescribed - Severity: 🟡 Major
* **Reviewer Lens:** `egm-zoom-out` (M5), `egm-inventive-catalyst` (N2, N8).
* **Affected Scope:** doc lines 15, 128, 138, 147-148, 153, 158, 163.
* **Discrepancy Description:** `projects.product_goal` already gives each project one text field (migration 0023, line 8; returned by `projects.repository.ts` 8). That matches "one page per project." Alternative E is rejected with "Reason not recorded" and wrongly described as "one project only." Six of eight alternatives have no recorded reason. The chosen design adds a kind, versions, two MCP tools, a portal editor, audience rules, routes, error codes, and truncation for one text per project.
* **Rationale & Recommendation:** Name the specific need that `product_goal` cannot meet, such as multiple pages per project, drafts, or versions. Otherwise extend `product_goal` with draft and publish state. Correct the description of Alternative E. Record a reason for A, C, E, F, G, and H, even if the reason is "author decision, not recorded."

### 8. The Detailed Implementation section is at the wrong altitude - Severity: 🟡 Major
* **Reviewer Lens:** `egm-zoom-out` (M6).
* **Affected Scope:** doc lines 178-249.
* **Discrepancy Description:** The section lists file tables, line numbers, helper names, test names, and i18n keys. The doc itself says the line numbers must be re-checked before editing (line 180). Some already differ. For example, `draftMcpItem` is at line 160, not 162.
* **Rationale & Recommendation:** Move this section into a separate implementation plan. Keep the Technical Plan, the Part A and Part B boundaries, and the decisions in this document.

### 9. The rollback claim is false for code that predates Part A - Severity: 🟡 Major
* **Reviewer Lens:** `egm-zoom-out` (M7), `egm-inventive-catalyst` (#4).
* **Affected Scope:** doc lines 80, 82, 175.
* **Discrepancy Description:** Line 175 says old code "ignores them, and list queries exclude them." The list query (`planning-documents.repository.ts` 29) filters only `epic_id IS NULL`, and `findPlanningDocument` (line 24) has no kind filter. After a code rollback, old `documents_list` and `documents_read` return product-context rows. The old revise (`planning.ts` 208) and status routes (224) can edit and publish them. The exclusion exists only in the Part A code being rolled back.
* **Rationale & Recommendation:** Ship the kind filter in the same release as the migration, or add an explicit rollback step that hides or discards pages. State the real rollback path. Note that hiding pages may hide draft work.

### 10. Playbook coverage is incomplete and the guide version is not bumped - Severity: 🟡 Major
* **Reviewer Lens:** `egm-zoom-out` (M8), `egm-inventive-catalyst` (N5).
* **Affected Scope:** doc lines 31, 96, 246-247, 306-307.
* **Discrepancy Description:** Goal 1 (line 31) says the playbook tells agents to read at session start, but Part A covers only builder, ui_ux, and qa (line 96). The PM, tech lead, and backend playbooks are not in Part A, though PM and tech lead write pages and backend reads them. Part A changes playbook text without bumping `GUIDE_VERSION` (`server/src/services/mcp-guides.ts` 5). Under `guideIsFresh` (`mcp-access.ts` 45-47), keys re-read the guide only when the version changes. Line 96 also says "builder," which is not a role (see Nit 1). The PM playbook teaches the BRD to PRD to epic flow (`mcp-guides.ts` 105-117, 147-183), so Part B must rewrite those steps, not only remove approved-PRD text.
* **Rationale & Recommendation:** List all seven role playbooks in Part A. Bump `GUIDE_VERSION` in Part A, not only in Part B (line 246). Specify the PM playbook rewrite in Part B and add tests for it.

### 11. The tool-description location is wrong, and the name list is missing - Severity: 🟡 Major
* **Reviewer Lens:** `egm-zoom-out` (M9).
* **Affected Scope:** doc line 210.
* **Discrepancy Description:** `documentTools` (`server/src/models/mcp.ts` 153) is a list of tool names used in `roleTools`. Descriptions, schemas, and run functions live in the `inWorkspace` table of `server/src/routes/mcp.ts` (for example 205 and 215). The new names must also be added to the `MCP_TOOLS` constant (`models/mcp.ts` 4-69), and the read tool to `MCP_READ_TOOLS` (73-104). The doc mentions neither.
* **Rationale & Recommendation:** Point line 210 at `models/mcp.ts` for names, `MCP_TOOLS`, `MCP_READ_TOOLS`, and role lists. Point descriptions and schemas at `routes/mcp.ts`.

### 12. Read visibility is placed in the wrong module, and the tech lead rule conflicts with the table - Severity: 🟡 Major
* **Reviewer Lens:** `egm-inventive-catalyst` (#3).
* **Affected Scope:** doc lines 114, 115, 119, 173, 208.
* **Discrepancy Description:** `planning-audience.ts` decides only who receives change broadcasts (`router.ts` 136-137, `routes/mcp.ts` 852, `events.ts` 49). It is not an access check. Access is decided in `planning.ts` `documentAccess` (117-122) and `documentVisible` (125-130). `documentVisible` admits a tech lead only to `review_team` and `approved`, so the table's claim (line 115) that tech leads read drafts fails. `planning-audience.ts` 62 sends approved documents only to tech lead and backend, while line 114 says all roles read published pages. The `documents_list` source of truth also has the wrong tech-lead rule (see Nit 8).
* **Rationale & Recommendation:** Add a `canReadProductContext` check in `planning.ts` for `product_context_read` and `product_context_draft`. Limit the `planning-audience.ts` change to the broadcast audience for published pages, and decide that audience explicitly. Make the two rules consistent.

### 13. Truncation lets the scope rule pass on partial reads, and the reply is unbounded - Severity: 🟡 Major
* **Reviewer Lens:** `egm-inventive-catalyst` (#8).
* **Affected Scope:** doc lines 32, 34, 54, 172.
* **Discrepancy Description:** The cap cuts content and sets `truncated`, but Part B checks only that the page is approved and in the project. A cut page passes the rule without its full text. A per-page cap does not bound the total reply, because a workspace with N projects returns N pages. The repository already pages with cursors (`routes/mcp.ts` 15, `decodeCursor` from `lib/pagination`).
* **Rationale & Recommendation:** Use cursor paging with `nextCursor`, so an agent reads the whole text before writing. Add a total reply budget. Note that agents must loop and keep cursor state.

### 14. The item source is a page id only, which does not prove the page was read - Severity: 🟡 Major
* **Reviewer Lens:** `egm-inventive-catalyst` (#9).
* **Affected Scope:** doc lines 161-163, 244-245, 249.
* **Discrepancy Description:** Part B requires only `sourceDocumentId` (line 245). `createPlanningItem` uses `document.currentVersion` (`planning.ts` 297), and the tool schema has no version field (`routes/mcp.ts` 218). An agent can attach a page id without reading it. Alternative H (lines 161-163) is rejected because a guide read proves nothing about content, but the same gap exists per item.
* **Rationale & Recommendation:** Require `sourceVersion`, the version the agent read. The server refuses a stale version with a named code. `product_context_read` returns the version. This gives a content-level proof of read before write. Note the added required field and that agents must re-read after each page edit.

### 15. Scope enforcement waits on an external release, and the alternatives are not examined - Severity: 🟡 Major
* **Reviewer Lens:** `egm-inventive-catalyst` (#10).
* **Affected Scope:** doc lines 19-21, 31, 34, 106, 150-158, 260.
* **Discrepancy Description:** The scope rule (Goal 4, line 34) is absent until desktop and MCP clients ship. Alternatives F and G (lines 150-158) are rejected with no reason recorded.
* **Rationale & Recommendation:** Negotiate capability at connection, for example through MCP `initialize` client info or a per-key client-version header. The server enforces the page rule for clients that declare it, and keeps PRD sources only for clients that do not. Alternatively, time-box Alternative G with a logged flag instead of rejecting it. Note the trade-offs: client detection code to remove later, false negatives for clients that do not declare the capability, and two code paths until old clients are gone.

### 16. The Technical Plan mixes Part A and Part B behavior - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-zoom-out` (N5).
* **Affected Scope:** doc lines 84-90.
* **Discrepancy Description:** The approved-page check and `source_version` are described as current behavior, but they belong to Part B (line 242).
* **Rationale & Recommendation:** Label each item as Part A or Part B.

### 17. Draft-write ownership is stated inconsistently - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-zoom-out` (N6).
* **Affected Scope:** doc lines 15, 116.
* **Discrepancy Description:** Line 15 says agents "can create and update drafts through MCP" with no qualifier. Line 116 limits this to agents acting for PM or tech lead.
* **Rationale & Recommendation:** Align the two statements.

### 18. "Builder" is not a role - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-zoom-out` (N1).
* **Affected Scope:** doc line 96.
* **Discrepancy Description:** The playbook named `builder` (`mcp-guides.ts` 308) covers frontend and mobile (line 351). No `builder` role exists (`models/mcp.ts` 1).
* **Rationale & Recommendation:** Replace "builder" with "frontend and mobile."

### 19. Part B omits the rebase path - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-zoom-out` (N2).
* **Affected Scope:** doc line 243.
* **Discrepancy Description:** `rebasePlanningEpic` (`services/planning.ts` 410-421, check at 415) also gates on an approved source. Line 243 lists only the publish check.
* **Rationale & Recommendation:** Add rebase to Part B.

### 20. New error codes duplicate existing ones, and line 214 conflicts with line 172 - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-zoom-out` (N3).
* **Affected Scope:** doc lines 32, 172, 214.
* **Discrepancy Description:** `PLANNING_NOT_FOUND` and `PLANNING_CONFLICT` already exist (`server/src/lib/errors/codes.ts` 59-60). Line 214 proposes a new "size cap reached" error, while lines 32 and 172 say the cap produces a `truncated` flag.
* **Rationale & Recommendation:** Pick one behavior. Reuse existing codes where the meaning is the same.

### 21. Line 61 cites an option this document does not define - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-zoom-out` (N4).
* **Affected Scope:** doc line 61.
* **Discrepancy Description:** "Option 1 of 2026-12-04" refers to a decision not defined in this document.
* **Rationale & Recommendation:** Cite the v1 file or define the option here.

### 22. The "no search code" statement is false - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-inventive-catalyst` (N1).
* **Affected Scope:** doc lines 41, 140-143.
* **Discrepancy Description:** `server/src/services/collection-search.ts` exists and is used at `routes/mcp.ts` 244. ILIKE searches exist in `workspaces.repository.ts` 114, `users.repository.ts` 52 and 57, `memberships.repository.ts` 61, and `mcp-keys.repository.ts` 71.
* **Rationale & Recommendation:** Reword to "no full-text or vector search over planning content."

### 23. The documents_list source of truth states the wrong tech-lead rule - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-inventive-catalyst` (N3).
* **Affected Scope:** doc lines 187, 205.
* **Discrepancy Description:** `routes/mcp.ts` 205 says PM and tech lead see "all of them," but `planning.ts` 120 gives tech lead only `review_team` and `approved`. Stage 0 would copy the wrong rule.
* **Rationale & Recommendation:** Correct the rule first, then fix the guide.

### 24. The logging instruction names a function that is not reusable - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-inventive-catalyst` (N4).
* **Affected Scope:** doc line 186.
* **Discrepancy Description:** `logRequest` is a closure inside `createApp` (`server/src/app.ts` 20), not an export.
* **Rationale & Recommendation:** Name the logger module the dispatcher should import.

## Notes

* Claims about production data (line 25, "none exists in production") cannot be verified from the repository. They are not counted as findings.
* Code claims that both reviewers checked and found consistent with the repository include the list filter at `planning-documents.repository.ts` 24-29, `mcp-access.ts` 42-47 and 143-158, `planning-audience.ts` 60-64, `events.ts` 38, migration 0030 lines 28-29, the next migration number (0041, after 0040), and the `issues` source columns with the `SET NULL` foreign key on `source_document_id`.
* Severity was raised where the two reviewers differed: the role-gate bypass (Finding 1) is a Blocker, although the inventive-catalyst lens rated it Major.
