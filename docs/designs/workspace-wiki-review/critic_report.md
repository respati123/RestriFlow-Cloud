# Goldfish Review Report

**Target:** `/home/respati/Projects/my-github-repo/RestriFlow/cloud/docs/designs/workspace-wiki.md` (lines 1-167)
**Standard:** `feature-spec-standard.md` (design critic and structural reviewers). The style reviewer ran without a standard.
**GoldfishContext:** none

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-design` (design_critic.md) | completed |
| `egm-structural` (structural.md) | completed |
| `egm-style` (style.md) | completed |

No reviewer failed, so no retries were needed.

**Severity counts (after deduplication):** 🔴 Blocker: 4 | 🟡 Major: 16 | 🟢 Nit: 11

---

## Prioritized Findings (Blockers -> Major -> Nits)

### 🔴 B1. The page tree is both deferred and included in the first change set - Severity: Blocker
* **Reviewer Lens:** `egm-design`, `egm-style`
* **Affected Scope:** Non-Goal 1 (line 35), Open Questions (line 47), Decision 1 outcome (lines 110-113), Alternative A (line 134)
* **Discrepancy Description:** Non-Goal 1 says the page tree and links come later. Line 47 and line 110 say the tree is in the first change set. Alternative A says the tree is deferred. A reader cannot tell whether the tree is built now.
* **Rationale & Recommendation:** Choose one position. Make Non-Goal 1, Alternative A, and the tree rules agree.

### 🔴 B2. BRD and PRD removal scope contradicts itself, and removal may silently null issue provenance - Severity: Blocker
* **Reviewer Lens:** `egm-structural`, `egm-style`, `egm-design`
* **Affected Scope:** Overview (line 15), Non-Goal 3 (line 37), Decision 2 Problem (line 83), Decision 1 outcome (line 104), Decision 2 outcome (line 120)
* **Discrepancy Description:** Lines 15 and 37 say no BRD or PRD rows are deleted and no code that holds them is removed. Line 104 says the BRD and PRD kinds are removed in this change set "once the reads are confirmed." Line 83 says nothing is deleted or rewritten, yet says the PRD source "no longer exists" once the kind is removed. Line 120 says `sourceOutdated` returns NULL "once a source is deleted." "Once the reads are confirmed" has no measurable test. The design critic reports (not re-checked by the synthesizer) that `issues.source_document_id` is `ON DELETE SET NULL` in `cloud/server/migrations/0023_agile_projects.sql` (line 106). If that is correct, deleting BRD or PRD rows would silently clear issue provenance.
* **Rationale & Recommendation:** State exactly what changes for BRD and PRD in this change set: the CHECK constraint, the write path, the read path, or the row data. Reconcile it with Non-Goal 3. If rows are deleted, specify a provenance migration, or block removal while issues reference them, with a test that proves no silent NULL. Define a measurable gate for "reads confirmed."

### 🔴 B3. Rejected alternatives B, D, E, and F have no documented reason, and A's rationale has no link - Severity: Blocker
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Alternative A (line 134), Alternative B (line 140), Alternative D (line 152), Alternative E (line 158), Alternative F (line 164), intro (line 128)
* **Discrepancy Description:** Each entry gives "the author chose Option N" as the reason, then says the author has not stated a reason. The standard requires a documented rejection reason. Alternative A cites "the review of 2026-12-04" with no link. Attributing a rejection to a person, with no linked record, does not meet the standard.
* **Rationale & Recommendation:** Record the concrete reason for each rejection, with a date and a link to the decision record. If no record exists, write the technical or scope reason in the document's own words, without attribution.

### 🔴 B4. No Risks and Limits section, and no risk has a mitigation - Severity: Blocker
* **Reviewer Lens:** `egm-structural`, `egm-design`
* **Affected Scope:** Whole range. Risk notes appear only as "Fails when" bullets (lines 67, 72, 77, 88, 93, 98) and in Open Questions (lines 51-54).
* **Discrepancy Description:** The standard requires a section covering constraints, failure modes, security, and scalability, with a mitigation for each. Risks here appear only as "Fails when" bullets, with no mitigation and no owner. Security items are open with no mitigation: draft visibility (line 52), publish authorization, MCP read scope, and cascade delete (line 113). Scalability items are open with no mitigation: the size cap (line 51), subtree delete size, and tree depth.
* **Rationale & Recommendation:** Add a Risks and Limits section that lists each failure mode, its mitigation, and its owner.

### 🟡 M1. The epic approval gate is out of scope and also removed - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Non-Goal 5 (line 39), Open Questions (line 53)
* **Discrepancy Description:** Non-Goal 5 says this document does not change the epic gate. Line 53 says Stage 4 removes publish check (b) and portal summary (c). A reader cannot tell whether Stage 4 is in this change set. The check to be removed is also not yet named.
* **Rationale & Recommendation:** State whether the gate changes in this change set. Make Non-Goal 5 and line 53 agree.

### 🟡 M2. Stages and a section are referenced but not defined - Severity: Major
* **Reviewer Lens:** `egm-structural`, `egm-style`
* **Affected Scope:** Open Questions (lines 51, 53, 54), Decision 1 outcome (line 113)
* **Discrepancy Description:** Stage 0, Stage 3, Stage 4, "Detailed Implementation," publish check (b), and portal summary (c) are used but not defined in lines 1-167. The file ends at line 166, so the referenced section may not exist. The sequence that the open questions depend on cannot be followed.
* **Rationale & Recommendation:** Define the stages and their order in the document, or link to where they are defined. Confirm that "Detailed Implementation" exists, or remove the reference.

### 🟡 M3. Version history is excluded and also reused - Severity: Major
* **Reviewer Lens:** `egm-style`, `egm-design`
* **Affected Scope:** Non-Goal 8 (line 42), Decision 1 outcome (line 114)
* **Discrepancy Description:** Non-Goal 8 excludes page version history. Line 114 says version history is reused through `planning_document_versions`.
* **Rationale & Recommendation:** Remove version history from the non-goals, or state the reuse as in scope.

### 🟡 M4. Draft visibility is stated as fact and also listed as open, and the status mapping is not tracked - Severity: Major
* **Reviewer Lens:** `egm-style`, `egm-design`
* **Affected Scope:** Overview (line 13), Open Questions (line 52), Decision 1 outcome (line 107)
* **Discrepancy Description:** Line 52 lists draft visibility as an unconfirmed working assumption. Lines 13 and 107 state it as fact. Line 107 says the "published" status mapping must be stated before implementation, but the mapping is not in Open Questions.
* **Rationale & Recommendation:** Mark lines 13 and 107 as working assumptions. Add the status mapping to Open Questions as a blocking item.

### 🟡 M5. The claim that every option meets the read requirements is false for Option 3 - Severity: Major
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Decision 1 lead-in (line 62), Option 3 (lines 74-77)
* **Discrepancy Description:** Line 62 says each option stores a page, supports a read tool with a `truncated` flag, and supports draft and publish. Option 3 is a text field with no status, no `truncated` flag, and no tree.
* **Rationale & Recommendation:** Narrow line 62 to exclude Option 3, or list Option 3 against each requirement.

### 🟡 M6. The problem statement makes claims with no evidence, and two of them conflict - Severity: Major
* **Reviewer Lens:** `egm-style`, `egm-design`
* **Affected Scope:** The Problem (lines 19, 21, 23)
* **Discrepancy Description:** Line 19 says the scope rules live in BRD and PRD documents, then says the team does not use them in production. Line 21 says the playbooks do not name the BRD or PRD tools. Line 23 says there is "no measured benefit" and cites no measurement. The production non-use claim has no source. The design critic notes that `cloud/concepts_brief.md` (line 215) already asks for read-only counts by kind over 90 days, so the data may exist.
* **Rationale & Recommendation:** Cite the playbook files, the usage counts, or the measurement. Otherwise label the claims as assumptions. Resolve the conflict between "live in" and "does not use."

### 🟡 M7. The page owner is project-level but described as workspace-level, and deleting a project deletes its pages - Severity: Major
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Overview (line 13), Goal 1 (line 27), Decision 1 outcome (line 109), Option 3 (lines 75-76)
* **Discrepancy Description:** Goal 1 refers to "the workspace's product-context page," and line 11 says a workspace is one product. Line 109 says each page belongs to its owning project, and deleting a project deletes its pages. The document does not say which project holds the workspace page. Deleting that project would remove the workspace's product context. Line 109 also says the server does not block the delete.
* **Rationale & Recommendation:** State which project holds the workspace page and what happens to it on project delete. Record this as an explicit decision.

### 🟡 M8. The stated measurement cannot detect search misses - Severity: Major
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Alternative C reason (line 146), Goals 2 and 4 (lines 28, 30)
* **Discrepancy Description:** The reason for deferring search says search waits until measurement shows misses. The measures in Goals 2 and 4 record tool names and truncation. Neither shows whether a read missed the page an agent needed.
* **Rationale & Recommendation:** Name the measure that would reveal misses, or restate the reason to match what the logging captures.

### 🟡 M9. The MCP tool-call log is unspecified - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Goal 4 (line 30), Open Questions (lines 51, 54)
* **Discrepancy Description:** The Stage 0 measurement and the removal gate depend on the MCP tool-call log. The document does not say where the log is stored, its fields, its retention, who reads it, or the query used. Stage 0 exit criteria are not stated.
* **Rationale & Recommendation:** Specify the store, schema, fields, retention, reader, and measurement query. State the Stage 0 exit criteria.

### 🟡 M10. The architecture section has the wrong heading and is missing required content - Severity: Major
* **Reviewer Lens:** `egm-structural`
* **Affected Scope:** Technical Plan heading (line 56), Decision 1 outcome (lines 100-113)
* **Discrepancy Description:** The standard requires a "Proposed Architecture" section with component layout, data flows, and ecosystem integration. The section uses a different heading. It does not describe the MCP read path, the publish path, or how the desktop app and MCP package consume the new read tool. The "published" status mapping is also missing (see M4).
* **Rationale & Recommendation:** Rename the heading or add a "Proposed Architecture" section. Add component layout and data flows for read, publish, and client integration.

### 🟡 M11. The cross-reference to Decision 2 points to the wrong place - Severity: Major
* **Reviewer Lens:** `egm-structural`, `egm-style`, `egm-design`
* **Affected Scope:** Decision 1 Option 2 trade-offs (line 71)
* **Discrepancy Description:** The text says "see Decision 2 in the Overview." The Overview has no Decision 2. Decision 2 is in the Technical Plan at line 79.
* **Rationale & Recommendation:** Point the reference to the Technical Plan's Decision 2.

### 🟡 M12. Publish authorization is not defined - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Overview (line 13), Goal 3 (line 29), Non-Goal 7 (line 41)
* **Discrepancy Description:** The document says only a PM or Tech Lead can publish, and agents can only draft. It does not say how the server checks the caller's role on an MCP call, what error a refused call returns, or which tests cover refusal.
* **Rationale & Recommendation:** Specify the role check (the caller's workspace role or the MCP key scope), the refusal response, and a test for each refusal.

### 🟡 M13. Subtree delete has no server-side confirmation - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Decision 1 outcome (lines 109, 112-113)
* **Discrepancy Description:** Deleting a page cascades to its whole subtree. The count confirmation is described only for the portal. The document does not say whether MCP callers can delete pages, or which roles can delete.
* **Rationale & Recommendation:** Require a server-side confirmation that carries the affected page count, or block delete over MCP. Specify which roles can delete.

### 🟡 M14. Tree move checks can race - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Decision 1 outcome, tree rules (lines 111-112)
* **Discrepancy Description:** The cycle check and the depth check are described as checks before a move. No transaction or lock is stated. Two concurrent moves can create a cycle or exceed depth 5.
* **Rationale & Recommendation:** Run the check and the update in one transaction, with a lock on the subtree or the workspace. Add a database constraint or trigger, and a concurrency test.

### 🟡 M15. The read contract is ambiguous across several pages - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Goal 1 (line 27), Open Questions (line 47), tree rules (lines 110-112)
* **Discrepancy Description:** The read is for "the workspace's product-context page" (singular). The read scope is every project in the workspace, and pages can form a tree. The document does not say which pages are returned, in what order, whether the size cap applies to the total, or what `truncated` means across several pages.
* **Rationale & Recommendation:** Define the read contract: which pages are returned, their order, the scope of the cap, and the meaning of `truncated`.

### 🟡 M16. The design does not close the stated problem - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** The Problem (lines 19-21), Decision 2 Option 1 (lines 85-88), Goal 1 (line 27), Decision 2 outcome (line 121)
* **Discrepancy Description:** The problem is that no step stops a story written against an unplanned feature. Decision 2 Option 1 removes the only source link for new epics and stories. The only enforcement is a playbook instruction. The trigger "at the start of its session" is not defined as a mechanism. Nothing in the design checks that a read happened.
* **Rationale & Recommendation:** Define the mechanism that makes the read happen and how it is verified. Alternatively, state that the problem is only partly addressed, and name the metric that measures it.

### 🟢 N1. Decided items appear under "Open Questions" - Severity: Nit
* **Reviewer Lens:** `egm-structural`, `egm-style`
* **Affected Scope:** Open Questions (lines 47, 54)
* **Discrepancy Description:** Line 47 lists decided items under the Open Questions heading. Line 54 says the window length "is set by the author," which reads as decided.
* **Rationale & Recommendation:** Move the decided list to a "Decided" subsection or to the Technical Plan. Reword line 54 so the author will set the window length.

### 🟢 N2. Extra blank lines before a section break - Severity: Nit
* **Reviewer Lens:** `egm-structural`
* **Affected Scope:** Lines 122-124
* **Discrepancy Description:** Two blank lines precede the horizontal rule at line 124.
* **Rationale & Recommendation:** Remove the extra blank line.

### 🟢 N3. Absolute and outcome claims are not tied to a mechanism - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Goal 2 (line 28), Goal 5 (line 31), Overview (line 13)
* **Discrepancy Description:** "Nothing is cut silently" and "installed clients keep working" are absolute. Line 13 says agents will "know what the product is and what is out of scope," which the design does not guarantee.
* **Rationale & Recommendation:** Tie each claim to its mechanism, for example "each read sets `truncated` when content is cut." Change line 13 to "so they can read what the product is and what is out of scope."

### 🟢 N4. Size judgment is subjective and unsupported - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Option 3 (line 76)
* **Discrepancy Description:** "The 2,000-character limit is small for a product scope that the BRD and PRD used to hold." The BRD and PRD size is not measured here, and line 51 says the cap values come from measurement.
* **Rationale & Recommendation:** Replace "small" with the measured BRD and PRD size, or remove the comparison.

### 🟢 N5. Tree rules are imprecise - Severity: Nit
* **Reviewer Lens:** `egm-style`, `egm-design`
* **Affected Scope:** Decision 1 outcome, tree rules (lines 111-113)
* **Discrepancy Description:** The "named error" is not named. The depth rule does not say whether the root counts as level 1. It covers moves only, and does not cover creating a page beneath a depth-5 page. Line 113 says the portal "should show" the delete count, then says the step "is added," which mixes modal verbs.
* **Rationale & Recommendation:** Name the error. Define how levels are counted. State the create rule. Use "must" for the delete-count requirement.

### 🟢 N6. Dangling references in the text - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Lines 102, 119
* **Discrepancy Description:** Line 119 says "the rule from the Overview," but the rule is Goal 5 (lines 27-31). Line 102 says "the brief" without identifying it.
* **Rationale & Recommendation:** Correct the section reference. Name or link the brief.

### 🟢 N7. Narration and repeated text - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Decision 1 outcome (lines 102, 109, 111), Alternatives intro (line 128), Alternatives B, D, E, F (lines 140, 152, 158, 164), Alternative E (line 156)
* **Discrepancy Description:** Line 109 says "This cost is stated here so the author can see it in the record." Line 111 says "Decided here" without naming who decided. Line 102 says the author "kept that choice after the conflict was shown," which does not name the conflict. The line 128 note is a directive to the author. The sentence "The author has not stated why they chose the other option" repeats in four entries. Line 156 calls Provenance Option 2 a "link," but it is a text snapshot.
* **Rationale & Recommendation:** Remove the line 109 sentence. Attribute line 111 to the author with a date. Replace line 102 with a dated decision record. Use one shared note for the "no reason stated" point. Change "link" to "trace" in line 156.

### 🟢 N8. The size cap has no provisional value - Severity: Nit
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Goal 2 (line 28), Open Questions (line 51)
* **Discrepancy Description:** Goal 2 requires a cap, but no interim value is given.
* **Rationale & Recommendation:** State a provisional value and the truncation rule, to be replaced after Stage 0. The reviewer cites the existing `projects.product_goal` limit of 2,000 characters as a reference point.

### 🟢 N9. The claim that no search code exists is overstated - Severity: Nit
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Non-Goal 2 (line 36), Alternative C (line 145)
* **Discrepancy Description:** "No search code exists in the server" is too broad. The design critic reports case-insensitive ILIKE search for users, MCP keys, and workspaces (for example `cloud/server/src/repositories/users.repository.ts` line 57). The accurate claim is that no document or full-text search exists. The synthesizer did not re-check this.
* **Rationale & Recommendation:** Restate the claim narrowly.

### 🟢 N10. The exclusion of pages from BRD and PRD lists has no named test - Severity: Nit
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Decision 1 outcome (line 108)
* **Discrepancy Description:** The existing list queries filter on `epic_id IS NULL`, so pages would appear in BRD and PRD listings unless excluded. The document says only "check every list and read query." The design critic cites `cloud/server/src/repositories/planning-documents.repository.ts` (lines 24 and 29) as the affected code. The synthesizer did not re-check this.
* **Rationale & Recommendation:** Name the queries, and add a test that asserts pages are absent from BRD and PRD lists.

### 🟢 N11. A second kind constraint is not mentioned - Severity: Nit
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** Decision 1 outcome, kind CHECK (line 105)
* **Discrepancy Description:** The design critic reports that migration `0030_epic_feature_documents.sql` (line 31) ties `epic_id` to the spec, design, and contract kinds. Pages must therefore keep `epic_id` NULL, which the document does not state.
* **Rationale & Recommendation:** State in the migration row that pages keep `epic_id` NULL.

---

## Per-Reviewer Results

All three reviewers reported findings. Each heading lists the consolidated findings that reviewer raised.

### Design critic (`egm-design`, design_critic.md)
Found: B1, B2, B3, B4, M1, M3, M4, M6, M9, M11, M12, M13, M14, M15, M16, N5, N8, N9, N10, N11.

### Structural reviewer (`egm-structural`, structural.md)
Found: B2, B4, B3, M2, M10, M11, N1, N2.

### Style reviewer (`egm-style`, style.md)
Found: B1, B2, M2, M3, M4, M5, M6, M7, M8, M11, N1, N3, N4, N5, N6, N7.

---

## Synthesizer notes

* The synthesizer read lines 1-167 of the target to confirm the Blocker-level line references. Claims about repository files and migrations come from the design critic and were not re-checked here. They are marked as reported in the findings above.
* The design critic was asked to read only the FeatureRange, plus other files needed to check claims. It did so.
* Deduplication merged overlapping findings and kept the highest severity reported for each. Where reviewers rated the same issue differently, the higher rating was kept.
