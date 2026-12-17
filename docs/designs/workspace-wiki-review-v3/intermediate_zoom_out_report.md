# Intermediate Zoom Out Report (Stage 8)

**Target:** `/home/respati/Projects/my-github-repo/RestriFlow/cloud/docs/designs/workspace-wiki.md` (version 3, 261 lines)
**Reviewer:** `egm:egm-zoom-out`, one instance, fresh context
**Inputs audited:** `zoom_out_report.md` (Stage 5), `comprehension_report.md` (Stage 6), `critic_report.md` (Stage 7), all in `/home/respati/Projects/my-github-repo/RestriFlow/cloud/docs/designs/workspace-wiki-review-v3/`

## Scope and limits

- Code-level claims come from the earlier reports and were not re-checked against the codebase.
- The README and context.md alignment check was not run because those files were not supplied.
- The v2 file was not supplied, so fix audits compare v3 text against the earlier reports only.
- The reviewer gave no severity for the audit lines in Part 1 or the fix audits in Part 2. The severities below for those items were assigned when this report was written. They are judgments, not reviewer output.

## Part 1. Earlier-finding audit

Status only. Severity of each item stays as stated in its source report. No new severity is assigned here.

**Stage 5 (zoom_out_report.md)**
- Z1 role gates bypassed on MCP path (Blocker): holds. Line 110 unchanged; no gate change.
- Z2 generic planning routes accept page ids: holds. Line 89 still says the project delete is the only way a page is deleted; lines 205-208 add no kind guard.
- Z3 page edit un-publishes; version equality blocks epic publish: holds. Line 67 open.
- Z4 tech leads cannot write drafts through the PM guard: holds. Lines 116 and 213.
- Z5 "same project" has no project for agents: holds. Lines 54 and 86.
- Z6 size cap gated on an unmeasurable measurement: partly resolved. Line 191 names BRD/PRD `responseBytes` as proxy; line 65 still says "measured reads"; line 25 says BRD/PRD are not used in production; byte/character mismatch remains (line 186 vs line 65).
- Z7 alternatives rejected without reasons: holds. Lines 128-163 still say "Reason not recorded."
- Z8 Detailed Implementation at wrong altitude: holds. Lines 178-249; line 180 adds a recheck note only.
- Z9 rollback claim false for pre-Part-A code: holds. Lines 80, 175.
- Z10 playbook coverage incomplete; no GUIDE_VERSION bump in Part A: holds. Line 96; line 246. The cited lines 306-307 do not exist; the file ends at line 261.
- Z11 tool-description location wrong: holds. Line 210.
- Z12 read visibility in wrong module; tech-lead rule conflicts with table: holds. Lines 115, 119, 208.
- Z13 truncation lets source rule pass partial reads; no reply budget: holds. Lines 32, 34, 172.
- Z14 item source is a page id only, no proof of read: holds. Line 87; line 245.
- Z15 scope enforcement waits on external release; Alternatives F and G not examined: holds. Lines 106, 153, 158.
- Z16 Part A and Part B mixed in Technical Plan (Nit): holds. Lines 84-90.
- Z17 draft-write ownership inconsistent (Nit): holds. Lines 15, 33 vs 116.
- Z18 "builder" is not a role (Nit): holds. Lines 27, 96.
- Z19 Part B omits rebase path (Nit): holds. Lines 242-243.
- Z20 new error codes duplicate existing ones; line 214 conflicts with line 172: holds. Lines 172, 214, 234.
- Z21 line 61 cites undefined "Option 1": holds.
- Z22 "no search code" statement false (Nit): holds on the cited code; lines 41, 142.
- Z23 `documents_list` source of truth states the wrong tech-lead rule: holds. Line 187.
- Z24 `logRequest` is not reusable (Nit): holds. Line 186.

**Stage 6 (comprehension_report.md)**
- C1 "publish" means two things; epic publish undefined (Blocker): holds. Lines 68, 243, 247.
- C2 "workspace," "project," "product" used loosely: holds. Lines 13, 15, 54.
- C3 "Stage" and "Part" undefined; no move gate: holds. Lines 70, 182, 193.
- C4 Part B trigger has no check: holds. Line 106.
- C5 "builder" undefined: holds. Line 96.
- C6 agent-access terms (key, guide, playbook, member) undefined: holds. Lines 110, 116.
- C7 BRD/PRD tools and "confirmed" status unexplained: holds. Line 187.
- C8 published page has no edit path: holds. Line 67.
- C9 size-cap semantics conflict: partly resolved. Proxy named (line 191); line 214 still conflicts with line 234; unit mismatch remains.
- C10 source rule covers only epics and stories; existing items not addressed: holds. Lines 17, 90.
- C11 "named error" never named; old-client outcome undescribed: holds. Lines 59, 103, 214.
- C12 "no existing behavior changes" side effects; GUIDE_VERSION silent in Part A: holds. Lines 94, 96, 246.
- C13 item source fields undefined: partly resolved. Line 87 states what is stored; "item" and where `sourceOutdated` shows (line 88) remain undefined.
- C14 decisions and alternatives refer to missing history: holds. Lines 7, 55, 61.
- C15 terms unexpanded (Nit): holds. MCP, BRD, PRD; `planning_draft_item` and `draftMcpItem` both named (lines 244-245).
- C16 missing thresholds (Nit): holds. Line 171; line 254.

**Stage 7 (critic_report.md)**
- B1 read contract undefined (cap scope, truncation, continuation): holds. Lines 32, 54.
- B2 "no existing behavior changes" contradicted by Part A: holds. Lines 20, 94 vs 96, 187.
- M1 rollback-safety claim conflicts with list-query rule: partly resolved. Line 82 now says "must exclude"; lines 80 and 175 still claim rollback is safe; no query named.
- M2 who may write drafts through an agent: holds. Lines 15, 33 vs 116.
- M3 playbook coverage and role names mismatch: holds. Line 31 vs line 96.
- M4 draft visibility bypassed through unchanged read paths: holds. Lines 60, 66.
- M5 one page per project stated but not enforced: holds. Line 15; line 76.
- M6 problem premise has no source: holds. Line 25.
- M7 size-cap source inconsistent; calibration window unset: partly resolved. Source named; window still "set by the author" (line 70); line 65 still says "measured reads."
- M8 editing a published page undecided, but Part A depends on it: holds. Line 67; lines 213-214.
- M9 Part B trigger has no verifiable gate: holds. Line 106.
- M10 project-delete cascade unresolved while Part A adds pages: holds. Lines 69, 174.
- M11 architecture section has no component layout or data flow: holds. Lines 72-119.
- M12 decisions cite earlier entries that do not appear: holds. Lines 55, 61.
- M13 Part B source rule written in present tense: holds. Lines 84-90.
- M14 effect of the source rule overstated: holds. Lines 15, 17.
- M15 `issues.source_version` not in schema plan: holds. Line 87; line 61; line 199.
- N1 section names do not match the standard (Nit): holds.
- N2 old-client rule has no Part label (Nit): holds. Line 59.
- N3 goals not labeled by part (Nit): holds. Lines 31-36.
- N4 missing blank lines before lists (Nit): holds. Lines 19, 78, 94.
- N5 named error codes never named (Nit): holds.
- N6 review cited without reference (Nit): holds. Line 27.
- N7 statements repeated (Nit): holds. Lines 17, 42, 56, 57, 61.
- N8 requirement written as completed state (Nit): holds. Line 82.
- N9 "only way" and UI claims unverified (Nit): holds. Line 89.
- N10 source rule and publish check blurred (Nit): holds. Lines 57, 68.
- N11 line-number claim written as current fact (Nit): holds. Line 119.

## Part 2. Fix audit (v3 fixes that create a false compromise or a false guarantee)

Severity assigned in this report. Each item names the v3 text and the reason.

1. 🔴 **Blocker. Draft exposure is not closed by the separate read tool.** Lines 60 and 119 add `product_context_read` and say existing `documents_list` and `documents_read` "do not change." Those reads already return page rows (Z2, M4), so drafts stay visible through existing paths. The fix reads as protection but protects nothing. Recommendation: apply the kind filter or access check to the existing read paths, or state the exposure and accept it in writing.
2. 🔴 **Blocker. Deletion guarantee is broken by the generic route.** Line 89 says the project delete is the only way a page is deleted. The generic delete route accepts any document id (Z2), and the foreign key then leaves items with no source. Recommendation: add a kind guard to the generic route, or correct line 89.
3. 🔴 **Blocker. "Portal only" publish rule is not enforced.** Lines 49 and 117 say only the portal can publish a page. The MCP role gate is bypassed (Z1), and the generic status route accepts any document id (Z2). Recommendation: fix Z1 and Z2 first, then restate the rule.
4. 🟡 **Major. Size cap is calibrated on data that probably does not exist.** Line 191 sets the cap from BRD/PRD response sizes. Line 25 says no BRD/PRD is used in production, so the proxy is likely empty. Line 65 still says "measured reads." Recommendation: calibrate from a source that exists, or label the cap as unmeasured.
5. 🟡 **Major. `sourceOutdated` detects later edits only.** Lines 86-88 store the version current at create time, not the version the agent read, and line 88 says the item "was built on an older page version." The state misses any edit made before creation. Recommendation: store the version the agent read, or narrow line 88 to what the check detects.
6. 🟡 **Major. Reusing `approved` for the published state carries a hidden cost.** Line 58 presents the reuse as free. `approved` is shared with BRD/PRD and the generic status route, so the page publish gate can be reached without the portal. Recommendation: add a separate state, or list the shared paths as a cost.
7. 🟡 **Major. Old PRD refusal changes an error message without saying so.** Lines 59, 103, and 169 frame the Part B refusal as protecting old clients. Line 25 says no approved PRD exists in production, so old PRD-sourced creation already fails there. Line 94 says there are no existing behavior changes, which is false for the message. The error code is still unnamed (N5). Recommendation: state the message change and name the code.
8. 🟡 **Major. Rejected alternatives have no recorded reason.** Lines 128-163 say "reason not recorded." Alternative F's stated downside ("nothing could be created," line 153) is the state Part A leaves in production (see new finding 1). Recommendation: record a reason for each rejected alternative.
9. 🟡 **Major. The guide copies a wrong source of truth.** Line 187 gives `routes/mcp.ts` line 205 as the source of truth for the tech-lead rule. Z23 says that rule is wrong, so the playbook text carries the error into the guide. Line 187 also conflicts with line 94. Recommendation: correct the source and the rule before the guide text is fixed.
10. 🟡 **Major. Per-tool logs cannot show what was read.** Line 171 says logging per tool shows read rates. Logs record tool calls, not page content. Part B checks only a page id, which an agent can supply without reading the page (Z14). The risk row presents measurement as control. Recommendation: log the page id and the read result, and say that logs measure calls only.
11. 🟡 **Major. Visibility test uses an unconfirmed rule.** Line 173 says draft visibility is tested in the portal and MCP. Line 66 leaves the visibility rule open. The test would check a rule nobody has confirmed, and it does not cover the existing read paths (finding 1). Recommendation: confirm the rule (line 66) before writing the test.
12. 🟡 **Major. Removing `sourceSection` removes provenance with no stated trade-off.** Line 244 drops the `sourceSection` requirement in Part B. Line 87 leaves `source_section` empty, while the Part A PRD path still requires it. Recommendation: state the trade-off, or keep the field.

## Part 3. New findings

1. 🟡 **Major. Part A leaves epic creation blocked in production.** Sections: Overview lines 19-21; The Problem line 25; Part A line 94; Alternative F lines 150-153; Risk row line 170. Line 25 says no approved PRD exists in production, and the PRD check is the only check on a new epic. Part A keeps that check ("no existing behavior changes," line 94), so every new epic in production is refused during Part A. Part B changes an error message, not production behavior. The risk row at line 170 implies a PM publishing a page helps, but nothing changes until Part B ships. Recommendation: state the production state of epic creation during Part A, then either accept a window that checks both rules or record the pause with an owner and a date.
2. 🟡 **Major. The Part B rule is a presence check, not a scope check.** Sections: Overview line 17; Source of a new epic or story lines 84-90; Part B lines 100-106; Part B table line 242. Part B accepts any approved page in the same project (lines 86, 242). After one page is published, every new epic or story in that project passes, whatever its content and whether or not the agent read the page. Line 17 says the rule "keeps agents inside the product scope," which a presence check cannot do. Recommendation: rewrite line 17 to say what the rule checks, and name the existing step that judges epic content against the page, if one exists.
3. 🟡 **Major. Agent draft writes have no stated use case.** Sections: Overview line 15; Goal 3 line 33; Roles table line 116; Stage 1 rows lines 97, 212. The doc says PMs and Tech Leads write pages in the portal (line 15), then adds an MCP draft-write tool for agents with no stated reason. The problem statement asks for agents to read product scope, not write it. This one write path causes the role findings (Z1, Z4, Z17, M2). Recommendation: remove `product_context_draft` from Part A, or document the concrete agent workflow before building it.
4. 🟡 **Major. A second read and authorization path is added beside the existing read.** Sections: Decisions "Read tool" line 60; Roles and permissions lines 108-119; Stage 1 rows lines 205-212. The doc adds a read tool, catalog entry, MCP registration, planning-audience branch, access rule, and route for data `documents_read` already serves with role checks. The stated reason ("do not change") does not hold for a kind filter, which changes no existing row. The result is at least four places that decide who sees a page, which is why the roles table disagrees with the gate code (Z4, Z12, M4). Recommendation: use one access function for the `product_context` kind, called by all four places, or extend the existing read with a kind parameter and state its effect on existing behavior.
5. 🟡 **Major. The guide-gate variant of the read tool is not examined.** Sections: Alternative H lines 160-163; Goal 1 line 31. The server already requires a guide read at least every 12 hours (lines 161, 163). Alternative H rejects reusing that gate because a guide read proves nothing about page content. It does not consider returning the published page text in the response the gate already requires, which would remove the separate read tool, its cap, and its playbook text. The rejection has no recorded reason (Z7, C14). Recommendation: evaluate this variant against the cap and truncation design, and record the result in Alternative H. Whether the guide can carry per-workspace text was not checked.
6. 🟢 **Nit. `sourceOutdated` has no defined consumer.** Section: Source of a new epic or story, line 88. The column, comparison, and UI state have no named screen or action. Recommendation: drop it from the plan, or name the screen and the action it drives.
7. 🟢 **Nit. Comments and version history reuse existing tables without a stated requirement.** Sections: Storage decision line 53; Non-goal 8 line 47. "Versions and comments use the existing tables" gives pages a comment surface the doc never specifies. Non-goal 8 excludes version history UI, yet versions are kept. Recommendation: state whether comments are in scope for pages; if not, say the comment route is not exposed for `product_context`.
8. 🟢 **Nit. BRD and PRD writes stay live after the rule that consumes them is removed.** Sections: Non-goals 3 and 4 lines 42-43; Part B line 242; Later Stages lines 253-254. After Part B, the PRD source check is gone, and the doc does not say what reads BRD or PRD documents. Those writes stay available with no retirement date, and the PM playbook still teaches the BRD-to-PRD-to-epic path (Z10). Recommendation: state in Part B what, if anything, still reads BRD and PRD documents, and set a trigger date for retiring their writes.

## Counts

- 🔴 Blocker: 3
- 🟡 Major: 14 (9 from Part 2, 5 from Part 3)
- 🟢 Nit: 3

Counts cover Parts 2 and 3 only. Part 1 items are status checks and carry their source-report severities.
