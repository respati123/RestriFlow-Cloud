# Goldfish Review Report

**Target:** `/home/respati/Projects/my-github-repo/RestriFlow/cloud/docs/designs/workspace-wiki.md` (`lines 1-133`, FeatureRange, version 2, reduced scope, revised 2026-12-06)
**Stage:** 7 (Critic Review). Mode: REVIEW. GoldfishContext: none.
**Standard:** `feature-spec-standard.md` (design critic and structural reviewer). No standard for the style reviewer.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-design` (Design critic) | completed |
| `egm-structural` (Structural) | completed |
| `egm-style` (Style) | completed |

## Verification Notes

- Reviewers read lines 1-133 only. Blocker B3 and Nits N1 and N3 depend on content after line 133. Check them against the full file before acting.
- The design critic cited repository files, line numbers, and migrations. I did not re-check those claims. Treat them as the reviewer's findings.
- The Postgres full-text search point in M11 comes from general knowledge. Context7 was not available in this session.
- The design critic's totals line reads "2 Blockers, 8 Majors, 1 Nit." Its listed findings contain 10 Majors. This report uses the listed findings.
- Findings are deduplicated across reviewers. Where two reviewers rated the same issue differently, the higher severity is shown and the other rating is noted.

## Summary

- 🔴 Blocker: 3
- 🟡 Major: 17
- 🟢 Nit: 14
- Total: 34

## Prioritized Findings (Blockers -> Major -> Nits)

### 🔴 Blocker

#### B1. The approved-PRD gate is removed, but the document says no approval flow changes - Severity: Blocker
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Lines 17, 21-23, 84
* **Discrepancy Description:** Line 17 says the change set "does not change any approval flow." Line 84 says `createPlanningItem` "no longer checks for an approved PRD." The server check that rejects epic and story creation without an approved, non-outdated PRD is the only precondition on that path. The Non-goals exclude only the epic approval gate and the epic publish check, so this gate is not excluded.
* **Rationale & Recommendation:** Either keep the approved-PRD precondition on the create path, or correct line 17 and add the removal to Goals, Non-goals, and Risks. For the removal, name the replacement control, such as a draft review step or a `sourceOutdated` check. Say explicitly that the epic publish check stays.

#### B2. Rejected alternatives state no documented reason, and rejections cite the author with no link - Severity: Blocker
* **Reviewer Lens:** `egm-design` (rated Blocker), `egm-structural` (rated Major)
* **Affected Scope:** Lines 88-90 (preface), 96, 102, 108, 114, 120, 126, 132
* **Discrepancy Description:** The alternatives section says "Rejected by author" with dates and no link to a decision record. Alternatives C, E, F, and G say "The author has not stated why." Alternative A repeats the decision rather than giving a reason. The standard requires specific, documented rejection reasons and links to the source of any attribution to a maintainer.
* **Rationale & Recommendation:** For each rejected option, state the concrete trade-off that drove the decision. The document already has material for this, for example the 2,000-character limit on `projects.product_goal` for Alternative E. Link each decision to its record. Where no record exists, label the rejection "reason not recorded" rather than presenting it as a documented reason.

#### B3. No Risks and Mitigations section appears in lines 1-133 - Severity: Blocker
* **Reviewer Lens:** `egm-structural` (rated Blocker), `egm-design` (rated Major)
* **Affected Scope:** Whole range. No risks section appears between lines 1 and 133.
* **Discrepancy Description:** The standard requires explicit constraints, failure modes, security implications, scalability limits, and mitigations. Within this range, risks appear only as scattered remarks (for example, lines 56, 101, 113). None is consolidated, and none names a security or scalability consequence with a mitigation.
* **Rationale & Recommendation:** Add a Risks and Mitigations section. If one already exists after line 133, this finding downgrades to a placement note. Cover at least: the PRD gate removal (B1), delete paths (M7), read scope and access (M8), size-cap truncation (M8), rollback with live pages (M5), and log content (M14).

### 🟡 Major

#### M1. The page count per project conflicts between sections - Severity: Major
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Lines 15, 75, 76
* **Discrepancy Description:** Line 15 says "one product-context page to each project." Line 75 says pages "usually sit on one project." Line 76 says the read returns pages of every project in the workspace. The count is central to the owner decision.
* **Rationale & Recommendation:** State the intended count once, for example "zero or more pages per project," and make lines 15, 75, and 76 agree.

#### M2. The publish rule and the read statuses are stated as settled but are still open - Severity: Major
* **Reviewer Lens:** `egm-style` (rated Major), `egm-design` (rated Major, part of finding 6)
* **Affected Scope:** Lines 15, 29, 44, 53-55
* **Discrepancy Description:** Lines 15, 29, and 44 state that agents cannot publish, and that publishing is portal-only. Line 55 says the author has not confirmed this. Goal 1 does not state which statuses the read returns, which depends on the open questions at lines 53 and 54. The document names no read tool, no role gate, and no response shape.
* **Rationale & Recommendation:** Mark the publish rule as proposed and unconfirmed in the Overview and Goals. Add the read-path behavior and mark any unconfirmed part as an assumption.

#### M3. The Overview claims an outcome the playbook advice does not guarantee - Severity: Major
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Line 15, compared with line 27
* **Discrepancy Description:** Line 15 says agents read the pages "so they know what the product is and what is out of scope." Goal 1 says the playbook is "advice, not an enforced rule." The Overview asserts an effect that the advice does not secure.
* **Rationale & Recommendation:** Rewrite line 15 to say the playbook advises agents to read the pages, and that this change does not verify they do.

#### M4. Current-state claims have no source, and "the review" is not named - Severity: Major
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Lines 21, 23, 57
* **Discrepancy Description:** Line 21 says the team does not use BRD and PRD in production, and gives no source. Line 23 states as fact that three playbooks omit the product-context tools, and then says the finding must be re-checked in Stage 0. Lines 23 and 57 refer to "the review" without naming it.
* **Rationale & Recommendation:** Give the source and check date for each current-state claim. Name the review at first mention. Mark claims as "as of 2026-12-06, to be re-checked in Stage 0" where the evidence is not in hand.

#### M5. The rollback claim covers writes only, and list queries are not excluded - Severity: Major
* **Reviewer Lens:** `egm-style` (rated Major), `egm-design` (rated Major)
* **Affected Scope:** Lines 67, 71
* **Discrepancy Description:** Line 68 says widening the kind check keeps old code working during a rollback, because old code never writes the new kind. That covers writes only. The old BRD and PRD list query filters only on `epic_id IS NULL`, so after a rollback, existing pages would appear in those lists. Restoring the old kind check would fail while `product_context` rows exist. The document does not list which queries need the exclusion, and no test is required for it.
* **Rationale & Recommendation:** Replace the rollback sentence with the actual scope: what old clients show once pages exist, and whether the list queries need a kind filter shipped first. Name every list and read query that needs the exclusion. Require a test that a `product_context` row does not appear in BRD or PRD lists.

#### M6. "Existing rows are unchanged" conflicts with the `sourceOutdated` rule - Severity: Major
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Lines 80, 86
* **Discrepancy Description:** Line 80 says nothing is deleted or rewritten. Line 86 says existing rows are unchanged, and that `sourceOutdated` becomes NULL once the source is deleted. That is a rewritten value. The trigger for the NULL is not named, and `sourceOutdated` is not defined in this range.
* **Rationale & Recommendation:** Replace "Existing rows are unchanged" with "This change does not rewrite stored source fields." Define `sourceOutdated`, or cross-reference its definition, and state what sets it to NULL.

#### M7. Owner and delete exposure are understated - Severity: Major
* **Reviewer Lens:** `egm-style` (rated Major, on "usually"), `egm-design` (rated Major, on delete paths)
* **Affected Scope:** Lines 56, 75, 38
* **Discrepancy Description:** Line 75 says pages "usually" sit on one project. The insert rule assigns new pages to the oldest project at insert time, so if that project is deleted, later pages move to the next-oldest project. Line 56 lists only project delete as a page-removal path. The design critic reports that workspace delete also cascades to every project and its pages, and that the workspace-delete route is live. The document has no backup or recovery position, and the pages are now the only copy of that content.
* **Rationale & Recommendation:** Replace "usually" with the exact rule and its exception. Add workspace delete to Open Questions and Risks, with a decision such as blocking the delete while pages exist, or restricting the cascade for `product_context` rows. State the backup and recovery position for pages.

#### M8. The size cap is described two ways, and truncation is undefined - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Lines 28, 52, 76
* **Discrepancy Description:** Goal 2 applies the cap per page. Line 76 applies it to the whole multi-project result. Neither line says which pages are dropped, in what order, or what the cut flag contains. The Stage 0 measurement depends on reads that do not exist yet. The unit is characters, while agent budgets are usually in tokens, and no conversion is given.
* **Rationale & Recommendation:** Choose one scope and state it identically in Goal 2 and line 76. Define the ordering, the truncation marker, and the flag's shape. Name the data source for the Stage 0 measurement and a fallback value. State the unit conversion.

#### M9. Non-goal 5 excludes "code," which this change set requires - Severity: Major
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Lines 39, 28, 30, 84
* **Discrepancy Description:** Non-goal 5 excludes "changing spec, design, or contract data, code, or approval gates." Goals 2 and 4 and Decision 2 require code changes. As written, the non-goal excludes part of the change set.
* **Rationale & Recommendation:** Narrow the phrase to what is excluded, for example "changing the code paths for spec, design, or contract documents, or their approval gates."

#### M10. Reusing the status "approved" for published pages couples them to the approval flow - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Lines 53, 70
* **Discrepancy Description:** The status check on `planning_documents` allows no "published" value. The only candidate is `approved`, which approval code keys on. A product-context page with that status would look like an approved PRD to any query that filters on status alone. Line 70 presents the mapping as settled.
* **Rationale & Recommendation:** State that a new status value would require widening the status check in the same migration. If `approved` is reused, list every query that filters on it and show that each also filters on kind. Remove the claim that no schema change is needed.

#### M11. The search deferral rests on a wrong premise, and the planned measurement cannot show misses - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Lines 30, 36, 113, 114
* **Discrepancy Description:** Non-goal 2 excludes search because the image lacks pgvector. Postgres full-text search does not need pgvector. The Indonesian configuration is a separate open question, and line 113 already flags it. Goal 4 logs only tool names, which cannot show a miss, such as a read that returned nothing useful or a retry with another query. (General knowledge, not verified against docs.)
* **Rationale & Recommendation:** Rewrite non-goal 2 to address full-text and vector search separately, with the real reason for each. Either extend the logging to capture what a miss looks like, or remove the claim that the logs will show misses.

#### M12. The playbook role list is wrong and incomplete - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Lines 23, 27
* **Discrepancy Description:** The design critic reports that `builder` is a playbook key, not a role. The role keys are `pm`, `tech_lead`, `ui_ux`, `backend`, `frontend`, `mobile`, and `qa`. The document omits `pm`, `tech_lead`, `backend`, and `mobile`. The design critic also reports an existing guide-freshness gate that refuses write tools after 12 hours without a guide read. The document calls the playbook advice and does not list this gate as an alternative.
* **Rationale & Recommendation:** Replace the role list with the actual keys and state which roles get the read instruction. Add the existing freshness gate to Alternatives, with a reason for accepting or rejecting it.

#### M13. Decision 2 misses a second path and a stale tool description - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Lines 80-86
* **Discrepancy Description:** Decision 2 names `createPlanningItem` and `planning_draft_item`. The design critic reports the same approved-PRD check in an issue-import path that the document does not mention, and an MCP tool description that still says "from an approved PRD."
* **Rationale & Recommendation:** List every path that enforces or documents the PRD precondition, including the import path, the tool description, and the guide text. For each, state whether it changes and how it is tested.

#### M14. No capacity, cost, logging, or redaction design - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Lines 28, 30, 52
* **Discrepancy Description:** Goal 4 logs every MCP tool call by name. The document does not say where the log lives, how long it is kept, who can read it, or whether arguments are captured. Pages can hold confidential product scope, and no redaction rule is stated. No read volume, storage size, or token budget is given. Goals 1 and 3 have no measurable success criteria.
* **Rationale & Recommendation:** Add a short capacity section with expected read and write rates, page size, and token budget per session. State the log's storage, retention, access, and redaction rule, including that arguments are not logged. Add one measurable criterion per goal, or state that the goal is not measured.

#### M15. The architecture section lacks the read, write, and logging data flows - Severity: Major
* **Reviewer Lens:** `egm-structural`, `egm-design`
* **Affected Scope:** Lines 59-86
* **Discrepancy Description:** The architecture section covers storage and provenance only. It does not describe the MCP read path, the draft-create path, the portal publish path, the logging component, or the playbook change. The standard requires component layout and data flows here. The design critic's read-path point overlaps with this.
* **Rationale & Recommendation:** Add a subsection for the read, write, and logging paths. For each, list the components, the data flow between the agent, the MCP server, the planning table, and the portal, and how the size cap and truncation flag are produced.

#### M16. Decided items sit under Open Questions, and decision history sits in Non-goals - Severity: Major
* **Reviewer Lens:** `egm-structural` (rated Major), `egm-style` (rated Nit, finding N9)
* **Affected Scope:** Line 48 (under Open Questions), line 35 (under Non-goals), line 23 (under The Problem)
* **Discrepancy Description:** Line 48 lists five decisions under "Open Questions." Line 35 holds decision history ("reverses the 2026-12-04 decision") in a non-goal. Line 23 places review commentary in the problem statement.
* **Rationale & Recommendation:** Move the decided list to a Decisions section ahead of Open Questions. Move the decision history to the Decisions section and keep only the non-goal statement in the list. Move the review note to a changelog or to Open Questions.

#### M17. The Alternative C store count is wrong - Severity: Major
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Lines 106, 108
* **Discrepancy Description:** Line 106 says the new table would be "a third document store beside planning_documents." The document names only one existing store. The new table makes a second.
* **Rationale & Recommendation:** Change "third" to "second," or name the other stores.

### 🟢 Nit

#### N1. Section headings differ from the names the standard requires - Severity: Nit
* **Reviewer Lens:** `egm-structural`
* **Affected Scope:** Line 19 ("The Problem"), lines 25 and 33 ("Goals", "Non-Goals (first change set)"), line 59 ("Technical Plan (Architecture)")
* **Discrepancy Description:** The content exists, but the headings do not match the standard's names, so a reviewer scanning for them will not find them directly.
* **Rationale & Recommendation:** Rename to "Problem Statement," "Goals and Non-Goals," and "Proposed Architecture," or add a note that maps the names.

#### N2. "Decision 1 outcome" is a peer heading, so Decision 1 has a hidden sub-decision - Severity: Nit
* **Reviewer Lens:** `egm-structural`
* **Affected Scope:** Line 73, between lines 65-71 and line 78
* **Discrepancy Description:** The owner and read-scope items are decisions, each marked "author decision," but they are titled as an outcome and are not numbered. The numbering skips them.
* **Rationale & Recommendation:** Number them as Decision 1a and 1b, or move the heading under Decision 1 as a sub-heading.

#### N3. Cross-references do not resolve within the range - Severity: Nit
* **Reviewer Lens:** `egm-structural`
* **Affected Scope:** Line 37 ("Later Stages"), lines 23, 28, 52 ("Stage 0"), lines 61, 78, 98-128 (option numbering)
* **Discrepancy Description:** "Later Stages" and "Stage 0" are not defined in range. The storage and provenance option numbers are used without a legend in range.
* **Rationale & Recommendation:** Add a short terms list, or define each option once in Decisions 1 and 2. Confirm that "Later Stages" and "Stage 0" exist in the full file. Correct them if not.

#### N4. Garbled sentence on project delete - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Line 56
* **Discrepancy Description:** "The value of this choice is recorded here, not decided" is unclear.
* **Rationale & Recommendation:** "This document lists the choice as open. It is not decided."

#### N5. The Alternatives section repeats the same template sentences - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Lines 96, 102, 108, 114, 120, 126, 132
* **Discrepancy Description:** "The trade-off this option carries is..." and "The author has not stated why" repeat in every entry. Several "Reason for Rejection" lines restate the decision rather than giving a reason.
* **Rationale & Recommendation:** Give one stated reason per alternative, or "No reason recorded." Drop the repeated template sentence.

#### N6. Alternative D is unattributed, and its terms are undefined - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Lines 113, 114
* **Discrepancy Description:** Alternative D says "Deferred," with no "Rejected by author" attribution, unlike the others. "Misses" and the Indonesian text-search setup are not defined.
* **Rationale & Recommendation:** Add the attribution and date. Define "miss" as a measurable condition. Name the text-search configuration.

#### N7. Subjective wording in Alternative C - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Line 106
* **Discrepancy Description:** "A clean page model" is a value judgment, not a trade-off.
* **Rationale & Recommendation:** "A page model separate from planning documents."

#### N8. Identifier types are unstated in Decision 2 - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Line 84
* **Discrepancy Description:** The text does not say whether `planning_draft_item` is a tool, a function, or a table.
* **Rationale & Recommendation:** State the type of each identifier on first use.

#### N9. Terminology drifts between sections - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Line 15 ("product-context page"), line 128 ("wiki page"), lines 80-86 and Alternatives F and G ("source" and "provenance"), line 28 ("cut")
* **Discrepancy Description:** The same object and the same concept each have more than one name. "Cut" is informal.
* **Rationale & Recommendation:** Pick one term per concept and use it throughout. Use "truncated" at line 28.

#### N10. Acronyms and terms are used before they are defined - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Line 15 (MCP), line 21 (BRD, PRD), line 17 (playbook), line 52 (Stage 0), line 76 (read tool)
* **Discrepancy Description:** None of these is defined within the range.
* **Rationale & Recommendation:** Expand each on first use, or add a short glossary. Name the read tool.

#### N11. Non-goals overlap - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Lines 39, 40
* **Discrepancy Description:** "Approval gates" in non-goal 5 covers the epic approval gate in non-goal 6. Non-goal 6 also names an "epic publish check," which is not clearly the same thing.
* **Rationale & Recommendation:** Merge the two items, and state whether "approval gate" and "publish check" are the same check.

#### N12. The scope framing is repeated - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Lines 4, 7, 17
* **Discrepancy Description:** "Reduced scope," "a smaller one," and "small on purpose" say the same thing.
* **Rationale & Recommendation:** Keep one statement, preferably line 17.

#### N13. A requirement is stated as a fact in a heading - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Line 71 (heading), line 71 (body)
* **Discrepancy Description:** The heading reads "List queries exclude the new kind." The body says "must." The heading states a requirement as settled fact.
* **Rationale & Recommendation:** Change the heading to "List queries must exclude the new kind."

#### N14. The `epic_id` constraint on the new kind is not mentioned - Severity: Nit
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Line 67
* **Discrepancy Description:** The design critic reports an existing constraint that ties the kind to `epic_id`. Pages with `epic_id` NULL pass it, but the document does not say so. A later change could break it unnoticed.
* **Rationale & Recommendation:** Add one sentence to the consequences that states the constraint and that `product_context` rows keep `epic_id` NULL.

## Per-Reviewer Results

### `egm-design` (Design critic)
Found 13 headed findings. Findings in this report: B1, B2 (Blocker), B3 (Major), M2, M5, M7, M8, M10, M11, M12, M13, M14, M15, N14. Several are reported with the reviewer's own severities, which are noted under each finding.

### `egm-structural` (Structural)
Found 7 findings. Findings in this report: B2 (Major), B3 (Blocker), M15, M16, N1, N2, N3.

### `egm-style` (Style)
Found 20 findings. Findings in this report: M1, M2, M3, M4, M5, M6, M7, M9, M16 (Nit), M17, N4 through N13. Style finding N9 (decided items) is merged into M16. The reviewer's totals line reads 9 Major and 11 Nit. This report lists 9 Major and 10 Nit, with its N9 merged into M16.
