# Stage 8 Intermediate Zoom Out Report

**Target:** `/home/respati/Projects/my-github-repo/RestriFlow/cloud/docs/designs/workspace-wiki.md` (full file, 206 lines, version 2)
**Stage:** 8, Intermediate Zoom Out. Mode: REVIEW. GoldfishContext: none.
**Reviewer:** `egm-zoom-out` (one instance, fresh context). Persona: `agents/zoom_out.md`. Standard: `resources/document_standards/zoom-out-standard.md`.
**Earlier reports also given to the reviewer:** Stage 5 zoom-out, Stage 6 comprehension, Stage 7 critic (version 2). Their findings were not repeated here. Their Comprehension and Critic additions were audited (see the audit section).

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-zoom-out` | completed |

## Prioritized Findings (Blockers -> Major -> Nits)

### The only enforced scope check is removed, and only advice replaces it - Severity: Major
* **Affected Scope:** Problem (lines 21-23), Goal 1 (line 27), Decision 2 (lines 84-86), Alternatives (lines 88-132)
* **Discrepancy:** The Problem says agents change work without checking product scope. Today, `createPlanningItem` rejects an epic or story unless its source PRD is approved and current (`cloud/server/src/services/planning.ts` line 275). `draftMcpItem` rejects a draft with no `sourceSection` (`cloud/server/src/services/mcp-access.ts` line 162). Decision 2 removes both. Goal 1 says the replacement is "advice, not an enforced rule." No alternative in lines 88-132 keeps the gate or adds an enforced read check.
* **Rationale & Recommendation:** This is a root-problem failure. The change drops the one enforced control and adds only advice, so the stated problem gets weaker. The simplicity gained is a deleted check. The cost is the control, and the document does not name that trade. This is about the design direction, not the timing contradiction already reported in Stage 5. Keep an enforced precondition on epic and story creation until a replacement exists, or add an Alternative that keeps the gate with a stated rejection reason. Either way, Goals should say the change weakens enforcement and why that is accepted.

### The existing guide-freshness gate is not considered - Severity: Major
* **Affected Scope:** Goal 1 (line 27), Stage 0 playbook row (line 143)
* **Discrepancy:** The server already refuses write tools unless the key has read the current guide within 12 hours and the guide version matches (`cloud/server/src/services/mcp-access.ts` lines 42-47; `cloud/server/src/routes/mcp.ts` line 232). The document calls the playbook "advice" and never mentions this gate. Stage 0 already relies on the same mechanism by bumping `GUIDE_VERSION` (line 143).
* **Rationale & Recommendation:** This is the leverage-existing-check case. The code already enforces a read before writes, and the document gives no reason for not using it. The gate proves a guide read, not a product-context read, so the document must say what it would and would not check. Add an Alternative for the existing gate with a reason to accept or reject it. If rejected, state that the gate checks only guide version and time.

### Existing document read tools are not reused - Severity: Major
* **Affected Scope:** Goal 1 (line 27), Stage 1 rows at lines 163, 166, 167, and 168
* **Discrepancy:** The server already lists and reads planning documents by key role through `documents_list` and `documents_read` (`cloud/server/src/routes/mcp.ts` lines 205-206), and `planning_list` at line 207. Stage 1 adds three new agent functions (line 163), three new tool descriptions (line 166), catalog entries (line 167), and route registrations (line 168). The document cites none of the existing read tools.
* **Rationale & Recommendation:** This is reinventing an existing utility. `documents_list` already has a role-based gate and a workspace argument. A kind filter or a sibling argument would add one read path, not a parallel tool family. Reuse is not free: `documentAccess` (`cloud/server/src/services/planning.ts` lines 117-121) returns `none` for ui_ux, qa, frontend, and mobile, so the access rule must change either way. The document should state that rule rather than add a parallel tool. This covers the read path. The Stage 5 finding on the write path (epic draft and revise) still stands. Extend `documents_list` and `documents_read` with the product-context kind, or show why a separate tool needs a different gate. Cut the Stage 1 file list to match.

### "Accept and ignore" source fields silently break a playbook promise - Severity: Major
* **Affected Scope:** Decision 2 (lines 85-86), Stage 0 playbook row (line 143)
* **Discrepancy:** Line 85 says clients that still send source fields "keep working," and the server "ignores them for new items." The playbook tells agents that `sourceSection` is copied exactly from the PRD and that "The server rejects text that is not in the PRD" (`cloud/server/src/services/mcp-guides.ts` line 158). Step 3 tells agents to send it (line 183). The rejecting check is `planning.ts` line 276, which is on the path Decision 2 drops. No stage row updates the guide text for this.
* **Rationale & Recommendation:** This is a false compromise. A call succeeds but records nothing, and the agent is told the server validates a field it no longer checks. "Keep working" here means no error is returned, not that the link is kept. Either keep storing source fields when a client sends them, or refuse with a named error code. In either case, update the guide text in Stage 0 or Stage 1 and remove the statement that the server rejects text not in the PRD, unless that check is kept. Decide this before the Decision 2 change ships.

### Comments on product-context pages are implied, not scoped - Severity: Nit
* **Affected Scope:** Decision 1 (line 63), Non-goals (lines 33-44)
* **Discrepancy:** Line 63 says comments use `planning_comments`. That table allows `target_kind = 'document'` (`cloud/server/migrations/0008_planning_documents.sql` line 59), so pages would accept comments by default. Goals do not include comments, and Non-goals do not exclude them.
* **Rationale & Recommendation:** Scope that arrives by default is still scope. State whether comments on pages are in or out of this change set.

## Audit of Stage 6 (Comprehension) and Stage 7 (Critic) Additions

Only items that are wrong, overstated, or unverified are listed. Items not listed were consistent with the full file and the code they cite.

**Comprehension report** (`comprehension_report.md`)
- **M1, wrong citation.** It cites "Overview line 13" for one page per project. Line 13 defines a workspace as one product. The per-project statement is at line 15. The finding itself stands.
- **N5, overstated.** It says "Draft status is never named." Line 70 names Draft. The unnamed item is the published-status list. The actual set is in `cloud/server/src/services/planning.ts` line 45: draft, review_pm, review_team, approved, superseded, discarded.

**Critic report** (`critic_report.md`)
- **N3, partly resolved by the full file.** It says "Later Stages" and "Stage 0" are not defined in range. Both are defined in the full file: "### Stage 0" at line 138 and "## Later Stages" at line 194. Only the option-numbering legend point still holds.
- **M16, count error.** Line 48 lists six decided items, not five (storage, provenance, owner, read scope, tree deferred, existing BRD and PRD rows).
- **M9, overstated.** Non-goal 5 (line 39) reads "Changing spec, design, or contract data, code, or approval gates." The natural reading scopes "code" to spec, design, and contract. The ambiguity is worth flagging, but the claim that it excludes part of the change set is not supported.
- **M17, unverified.** The "third document store" count is not settled. The repository also has `story_designs` and `story_contracts` (`cloud/server/migrations/0014_story_artifacts_subtasks.sql`, lines 22 and 36), which may count as document stores. The "second" correction is therefore not established.
- **B2, partly overstated.** It says Alternative A "repeats the decision rather than giving a reason." Line 96 gives "size and risk" as the trade-off. The rejection-rationale point for C, E, F, and G is correct.
- **M11, unverified.** The Postgres full-text point is general knowledge, as the Critic notes. It was not checked against documentation in this review.
- **Standard basis.** The Critic cites `feature-spec-standard.md`, not the zoom-out standard supplied for this stage. Its B2, B3, M14, M15, and N1 rest on that standard. The clauses it relies on say what the Critic says. They are not zoom-out requirements.

**Checked and correct:** Critic B1 (`planning.ts` line 275), M5 (repository lines 24 and 29), M7 (repository line 48, `cloud/server/migrations/0024_issues_data.sql` line 153, `workspace-record.ts` line 20), M10 (`0020_planning_document_discarded.sql` line 3), M12 (`models/mcp.ts` line 1, `mcp-access.ts` lines 42-46, `mcp-guides.ts` lines 308 and 351), M13 (`issue-import.ts` line 42 and `mcp.ts` line 220), N14 (`0030_epic_feature_documents.sql` line 31). Critic B3 (no Risks section in lines 1-133) is confirmed against the full file: "risk" appears only at lines 95-96 inside Alternative A, and no Risks heading exists in lines 134-206. The Blocker stands, based on the feature-spec standard's "Risks & Limits" requirement.

## Totals

**Findings:** 🔴 Blocker 0, 🟡 Major 3, 🟢 Nit 1.
