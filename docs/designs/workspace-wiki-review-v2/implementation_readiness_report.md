# Goldfish Review Report

**Target:** `cloud/docs/designs/workspace-wiki.md` (`lines 134-205`, Detailed Implementation). Lines 1-133 were read as context only.
**Stage:** 9, Implementation Readiness Test (EGM protocol). Document version 2.
**Standard:** `implementation-readiness-standard.md`, used by the implementation readiness and codebase details reviewers. The style reviewer had no standard.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-implementation-readiness` | completed (17 raw findings) |
| `egm-codebase-details` | completed (4 raw findings) |
| `egm-style` | completed (17 raw findings) |

Raw total: 38 findings. After deduplication: 29 findings (5 Blocker, 11 Major, 13 Nit).

## Prioritized Findings (Blockers -> Major -> Nits)

### B1. Size cap has no value, unit, measurement window, or scope rule - Severity: 🔴 Blocker
* **Reviewer Lens:** `egm-implementation-readiness` (raw finding 1), `egm-style` (raw finding 4, merged)
* **Affected Scope:** Lines 147, 162, 179, 199 (depends on Goals line 28 and Decision 1 line 76)
* **Discrepancy Description:** The cap value and unit are not set. Line 147 says the cap is set from a measurement "for the window set by the author", and that window is not defined here or in Open Questions. The scope conflicts: line 28 says each page has a cap, while line 76 says the cap applies to the whole result. Line 162 does not say which pages are kept or dropped when the cap is hit, or in what order. The test at line 179 cannot be written without a number.
* **Rationale & Recommendation:** Set the cap value and unit (characters). Say whether the cap is per page or per result. Define the truncation rule: which pages are kept, the order, and whether `truncated` is set per page or per result. Name the measurement window in Open Questions, with an owner.

### B2. Published and draft status values are not named - Severity: 🔴 Blocker
* **Reviewer Lens:** `egm-implementation-readiness` (raw finding 2)
* **Affected Scope:** Lines 155, 161, 176, 177 (Open Questions line 53)
* **Discrepancy Description:** Line 161 says "a publish step" and does not name the status it sets. The draft status is not named either. The status check the implementer would need to satisfy allows only `draft, review_pm, review_team, approved, superseded, discarded` (migration `0020_planning_document_discarded.sql`, as reported by the reviewer; not re-read here). No existing value means "published". If the author picks a new value, the status check must change too, and the migration step at line 155 does not say so.
* **Rationale & Recommendation:** Name the exact status for draft and for published. If a new value is needed, add the widened status check to the migration step at line 155 and to the file list.

### B3. Unconfirmed decisions are written as settled - Severity: 🔴 Blocker
* **Reviewer Lens:** `egm-implementation-readiness` (raw finding 3), `egm-style` (raw finding 1, merged)
* **Affected Scope:** Lines 163, 164, 176, 177, and 200 (Open Questions lines 54, 55, 57)
* **Discrepancy Description:** Open Questions say the author has not confirmed draft visibility, portal-only publishing, or which epic check is removed. Line 163 says "(author decision)" for agent drafts only and states "Agents cannot publish." Line 164 states that members see published pages only. Tests at lines 176 and 177 rely on both. Line 200 names the approved-PRD check as the one to remove in Stage 4, which is also unconfirmed. The standard does not allow an implementer to build on unconfirmed decisions.
* **Rationale & Recommendation:** Get the author's confirmation and record it in this section. Until then, mark these items as assumptions that block the dependent tests, and point each one to its Open Questions entry. Remove "(author decision)" from line 163 unless publishing is confirmed.

### B4. The three MCP tools have no names, descriptions, input schemas, or catalog format - Severity: 🔴 Blocker
* **Reviewer Lens:** `egm-implementation-readiness` (raw finding 4)
* **Affected Scope:** Lines 163, 166, 167
* **Discrepancy Description:** Tool names are the contract with desktop and MCP clients, and the Stage 0 playbook and Stage 1 tests need them. No name, description, or input schema is given. Line 166 says to add "the three new tool descriptions" to `documentTools`. In `server/src/models/mcp.ts`, `documentTools` (line 153) is a list of names only, and access is decided by the role arrays at lines 163-171 of that file. Line 167 does not say what a catalog entry looks like.
* **Rationale & Recommendation:** List the exact tool names, a description and input schema for each, the catalog category each uses, and the exact role arrays that receive them.

### B5. Event mapping points at the wrong code - Severity: 🔴 Blocker
* **Reviewer Lens:** `egm-codebase-details` (raw finding 1), `egm-implementation-readiness` (raw finding 11, rated Major there)
* **Affected Scope:** Line 165
* **Discrepancy Description:** The line says "the current map is at lines 38 to 46" of `server/src/services/events.ts`. Those lines hold `planningScopeOf(action)`, which maps a route path to a realtime broadcast scope (`documents`, `items`, `comments`, `tasks`, `members`) for the `planning.changed` message. They contain no event names. The audit event names are the `action` strings passed to the `event(...)` helper in `server/src/services/planning.ts` (helper at line 103; call sites around lines 195, 211, 231, 244, 302, 338, 405), stored by `server/src/repositories/planning-events.repository.ts` line 26. The line 40 check (`action.startsWith('planning/documents')`) decides the broadcast scope of any page route under that prefix.
* **Rationale & Recommendation:** Point the event-name work at `services/planning.ts`. Define the action path and event name for create draft, update draft, and publish. Say whether `planningScopeOf` needs a `product_context` scope or stays as is.

---

### M1. Role rule contradicts the agent-draft rule - Severity: 🟡 Major
* **Reviewer Lens:** `egm-implementation-readiness` (raw finding 5), `egm-style` (raw finding 2, merged)
* **Affected Scope:** Lines 15, 29, 163, 168
* **Discrepancy Description:** Line 168 says write tools are for "PM and Tech Lead only". The Overview (line 15), Goal 3 (line 29), and line 163 say agents create and update drafts. The text does not say which agent roles may write. Line 168 also names `server/src/routes/mcp.ts` as the place to change, but the role lists are in `models/mcp.ts`.
* **Rationale & Recommendation:** Name the roles whose agents may call each write tool and the read tool. State which role an agent's MCP call runs under. Point to the role arrays that change.

### M2. Stage 0 playbooks name tools that Stage 1 adds - Severity: 🟡 Major
* **Reviewer Lens:** `egm-implementation-readiness` (raw finding 6)
* **Affected Scope:** Line 143 against lines 149-166
* **Discrepancy Description:** Stage 0 tells the builder, ui_ux, and qa agents to read product-context pages. The tools for that are added only in Stage 1. The `GUIDE_VERSION` bump makes agents re-read the guide, so the guide would point them at tools that do not exist yet. This breaks the rule that each stage leaves a working state.
* **Rationale & Recommendation:** Move the playbook text that names product-context tools into Stage 1. Or add the tools in Stage 0 as a no-op first.

### M3. Stage 2 and Decision 2 disagree on the approved-PRD check, and Stage 1 has no row for it - Severity: 🟡 Major
* **Reviewer Lens:** `egm-style` (raw finding 5)
* **Affected Scope:** Line 198 against line 84 (Decision 2, outside this range) and the Stage 1 table (lines 149-190)
* **Discrepancy Description:** Line 84 says `createPlanningItem` no longer checks for an approved PRD, and `planning_draft_item` no longer requires the source fields. Stage 2 (line 198) moves that removal to a later stage. The Stage 1 server table has no row for either change.
* **Rationale & Recommendation:** Either add both changes to the Stage 1 server table, or change line 84 to say the check stays until Stage 2.

### M4. Log format contradicts itself and does not name the code location - Severity: 🟡 Major
* **Reviewer Lens:** `egm-implementation-readiness` (raw finding 7), `egm-style` (raw finding 12, merged)
* **Affected Scope:** Lines 142, 145
* **Discrepancy Description:** Line 142 says the fields are "the same structured fields as the request log in `server/src/app.ts` (`logRequest`), plus `tool`". The field list in the same line adds key id, workspace id, result code, and response size. `logRequest` (`app.ts` line 20) takes method, path, status, durationMs, and requestId only. The line also names "tool name" and then "plus `tool`", which is the same field twice. The log level, how response size is measured, and the function in `routes/mcp.ts` that writes the line are not given.
* **Rationale & Recommendation:** List each log field with its name, type, and source. State the log level and how response size is measured. Name the function in `routes/mcp.ts` where the line is written. Remove the duplicated tool field.

### M5. Playbook changes are not written out, and the role name is wrong - Severity: 🟡 Major
* **Reviewer Lens:** `egm-implementation-readiness` (raw finding 8), `egm-style` (raw finding 6, merged), `egm-codebase-details` (raw finding 3, merged)
* **Affected Scope:** Lines 143, 144
* **Discrepancy Description:** "Add product-context reads" and "correct the backend playbook text" give no wording. The doc does not name the file for the backend playbook. The reviewers found it at `server/src/services/mcp-guides.ts` line 306, and the paraphrase matches it. The doc calls one playbook "builder", but no role is called `builder`. That constant serves the `frontend` and `mobile` roles (`mcp-guides.ts` lines 308 and 351). The ui_ux and qa playbooks are `uiUx` (line 275) and `qa` (line 322). The test update at line 144 names no assertions.
* **Rationale & Recommendation:** Give the exact replacement text for each playbook. Name the roles by their role names, and name the backend playbook's file and line. Name the test assertions to change.

### M6. The page read is under-specified and includes a redundant join - Severity: 🟡 Major
* **Reviewer Lens:** `egm-implementation-readiness` (raw finding 9), `egm-codebase-details` (raw finding 2, merged)
* **Affected Scope:** Line 162
* **Discrepancy Description:** The function name, signature, ordering, and limit behavior are not given. The phrase "joining through `projects` to `workspace_id`" is unneeded: `planning_documents` already has `workspace_id` (migration `0008_planning_documents.sql` line 3), and existing queries filter on `d.workspace_id` (repository lines 24 and 29). The exclusion "lines 24 to 29" also covers the single-document query at line 24, not only the list query.
* **Rationale & Recommendation:** Give the read's function name, signature, and SQL shape. Filter on `d.workspace_id` directly, or justify the join. Narrow the exclusion to the list query.

### M7. The agent write path does not say which permission check runs - Severity: 🟡 Major
* **Reviewer Lens:** `egm-implementation-readiness` (raw finding 10)
* **Affected Scope:** Line 163
* **Discrepancy Description:** The existing draft functions (`draftMcpPrd`, `uploadMcpBrd` in `services/mcp-access.ts`) call `createPlanningDocument`, which calls `requirePlanningPm` and `ensureWorkspaceProject` (`services/planning.ts` lines 169-170). Line 163 does not say whether the new agent functions reuse that path. If they do, agents are checked as PM. If not, the implementer must invent a new check. The owning project for a new page (Decision 1) is not chosen in this section either.
* **Rationale & Recommendation:** State whether the agent functions bypass `requirePlanningPm`, name the check they use, and state how the owning project is chosen for a new page.

### M8. Portal routes, error codes, and refusal codes are not specified - Severity: 🟡 Major
* **Reviewer Lens:** `egm-implementation-readiness` (raw finding 12), `egm-style` (raw finding 3, merged)
* **Affected Scope:** Lines 169, 170, 178
* **Discrepancy Description:** Line 169 gives no paths, methods, request bodies, response shapes, or status codes, and does not say how the publish limit is enforced. Line 170 names three error codes with no HTTP status and no messages. The server rule in `server/AGENTS.md` requires English and Indonesian messages. Line 170 does not say whether "size cap reached" applies to writes, which would conflict with the read rule. Line 178 says a refused write returns "the named code", but no refusal code is named. "Listed for the right roles" does not define the roles.
* **Rationale & Recommendation:** Give each route's method, path, body, response, and error codes. Name each error code with its HTTP status and both messages. State whether writes above the cap are refused, and with which code. Name the refusal code and the roles in the test row.

### M9. The web work is under-specified - Severity: 🟡 Major
* **Reviewer Lens:** `egm-implementation-readiness` (raw finding 13)
* **Affected Scope:** Lines 185-190
* **Discrepancy Description:** The view props, the navigation entry that makes the page reachable, the route key and URL segment, the i18n keys, the service function names, and the query keys are not given. Line 190 gives correct line numbers for `portal-route.ts` but does not say which map (for example `PAGE_TABS` at line 29) receives the new key.
* **Rationale & Recommendation:** Name the route key, the URL segment, the map entry, the view props, the service function names and signatures, the query keys, and the i18n keys with their text in both languages.

### M10. The web file list misses two files a new tab needs - Severity: 🟡 Major
* **Reviewer Lens:** `egm-implementation-readiness` (raw finding 14)
* **Affected Scope:** Lines 181-190
* **Discrepancy Description:** `WorkspaceSection` is defined in `web-new-2/src/features/portal/models/portal.model.ts` (line 5). The sidebar that selects tabs is `web-new-2/src/features/portal/views/portal-sidebar.view.tsx`. Neither file is in the Stage 1 web table, so the change would go outside the stated file boundary.
* **Rationale & Recommendation:** Add both files to the web table, with the change each one needs.

### M11. The test plan has no expected results and misses areas - Severity: 🟡 Major
* **Reviewer Lens:** `egm-implementation-readiness` (raw finding 15)
* **Affected Scope:** Lines 174-179, 192
* **Discrepancy Description:** The server test cases give no expected status or error code. There are no tests for the migration (the kind check accepting `product_context`), the event mapping, the tool catalog, or the playbook text. The web behavior (PM and Tech Lead edit, others read-only, plain text) has no web test, and the Stage 1 exit check lists none.
* **Rationale & Recommendation:** Add the expected status and error code to each server case. Add tests for the migration, events, catalog, and playbook text. Add web tests for the role split and the read-only view, and list them in the Stage 1 exit check.

---

### N1. Stage 2 trigger has no measurable condition - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-style` (raw finding 7)
* **Affected Scope:** Line 198
* **Discrepancy Description:** "Once installed clients have moved off those tools" cannot be measured. Stage 3 (line 199) uses a logged count.
* **Rationale & Recommendation:** Use the same measurable condition as Stage 3, for example zero BRD or PRD write calls in the logged window.

### N2. Cache claim has no cited evidence - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-style` (raw finding 8)
* **Affected Scope:** Line 143
* **Discrepancy Description:** "Agents cache the guide, so the version must change" describes client behavior without a source.
* **Rationale & Recommendation:** Cite how clients read `GUIDE_VERSION`, or state the reason for the bump without the caching claim.

### N3. Test claim has no cited evidence - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-style` (raw finding 9). The codebase reviewer confirmed that `mcp-guides.test.ts` has no `GUIDE_VERSION` assertion.
* **Affected Scope:** Line 144
* **Discrepancy Description:** "The test checks text only today" is not backed by a cited assertion list.
* **Rationale & Recommendation:** Name the assertions that show it, or drop the clause.

### N4. Compatibility claim is asserted without a check - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-style` (raw finding 10)
* **Affected Scope:** Line 205
* **Discrepancy Description:** "These clients keep working without a release" has no compatibility test behind it.
* **Rationale & Recommendation:** Narrow it to the verified scope, for example "No tool is removed or renamed in this change set." Name the check that proves compatibility, such as a client test run.

### N5. Exit checks do not match the checks in `cloud/AGENTS.md` - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-style` (raw finding 11)
* **Affected Scope:** Lines 147, 192
* **Discrepancy Description:** The section cites `cloud/AGENTS.md` but lists different checks. The "Checks before push" list there includes `cloud:test` and `api:typecheck`, which these lines do not list.
* **Rationale & Recommendation:** Use the AGENTS.md check names, or say which subset is deliberate.

### N6. Line references are hedged - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-style` (raw finding 13)
* **Affected Scope:** Line 167
* **Discrepancy Description:** "Entries around lines 52 to 61" is approximate.
* **Rationale & Recommendation:** Give the exact range after checking it, or name the array.

### N7. "Why" cell states a source, not a reason - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-style` (raw finding 14)
* **Affected Scope:** Line 176
* **Discrepancy Description:** "Role rules are the author's rules" names a source and gives no rationale.
* **Rationale & Recommendation:** State the reason, for example which roles can publish and why, or remove the cell text.

### N8. Parenthetical records an earlier correction - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-style` (raw finding 15)
* **Affected Scope:** Line 190
* **Discrepancy Description:** "(not `App.tsx`)" records a correction from an earlier draft and does not help an implementer.
* **Rationale & Recommendation:** Drop it.

### N9. Folder reference names no files - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-style` (raw finding 16)
* **Affected Scope:** Line 186
* **Discrepancy Description:** "As in the rest of the folder" does not identify the files to match.
* **Rationale & Recommendation:** Name the hook files that the new viewmodel should follow.

### N10. "Until the deferred work" is undefined - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-style` (raw finding 17)
* **Affected Scope:** Line 200
* **Discrepancy Description:** The deferred work is not named.
* **Rationale & Recommendation:** Name the later stage or design document.

### N11. Migration is described but its statements are not written - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-implementation-readiness` (raw finding 16)
* **Affected Scope:** Line 155
* **Discrepancy Description:** "Replace the kind check" does not give the DROP and ADD statements. The constraint is in `0030_epic_feature_documents.sql` lines 28-29.
* **Rationale & Recommendation:** Give the exact statements, following the pattern in 0030.

### N12. Line numbers are unverified, and the test log capture is not stated - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-implementation-readiness` (raw finding 17)
* **Affected Scope:** Lines 136, 145
* **Discrepancy Description:** Line 136 says line numbers "must be checked again before the edit", so the file list is not final. The log-capture method for the `mcp.test.ts` cases at line 145 is not stated.
* **Rationale & Recommendation:** Remove the caveat once the lines are verified. State how the test captures log lines.

### N13. Relative path to AGENTS.md is wrong under the section's own convention - Severity: 🟢 Nit
* **Reviewer Lens:** `egm-codebase-details` (raw finding 4)
* **Affected Scope:** Line 147
* **Discrepancy Description:** Paths in this section are relative to `cloud/` (line 136). The reference "`cloud/AGENTS.md`" would therefore resolve to `cloud/cloud/AGENTS.md`. The file exists at `cloud/AGENTS.md`.
* **Rationale & Recommendation:** Write `AGENTS.md`.

---

## Reviewer Notes

### egm-implementation-readiness
Raw findings: 17. Merged into B1, B2, B3, B4, B5 (raw 11), M1, M2, M4, M5, M6, M7, M8, M9, M10, M11, N11, N12. Its findings on the stage phasing, role rules, and web scope are in M1, M2, and M9 to M11.

### egm-codebase-details
Raw findings: 4. Merged into B5 (raw 1), M5 (raw 3), M6 (raw 2), and N13 (raw 4). Verified without a mismatch: the existing files cited without "(new)"; the line numbers for the kind check, `PortalRoute`, `readRoute`, `routeUrl`, `planning.ts` lines 44 and 171, the repository filter, `planning-audience.ts` lines 60-64, `mcp-access.ts` lines 146-157, `mcp-tool-catalog.ts` lines 52-61, `models/mcp.ts` line 153, and `app.ts` line 20; migration number 0041 is free; the "(new)" files do not exist yet. Note outside this range: `cloud/AGENTS.md` refers to a `web/` folder that does not exist. The web paths in this section correctly use `web-new-2/`, so no change is needed here.

### egm-style
Raw findings: 17. Merged into B1 (raw 4), B3 (raw 1), M1 (raw 2), M3 (raw 5), M4 (raw 12), M5 (raw 6), M8 (raw 3), and N1 to N10 (raw 7 to 11, 13 to 17).
