# Goldfish Review Report

**Target:** `/home/respati/Projects/my-github-repo/RestriFlow/cloud/docs/designs/workspace-wiki.md` (lines 1-264)
**Stage:** 8, Intermediate Zoom Out (audit of the Stage 6 Comprehension and Stage 7 Critic additions)

**Verdict:** False compromise detected.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-zoom-out` (one instance, fresh context) | completed |

## Prioritized Findings (Blockers -> Major -> Nits)

### Settled labels on open items, and an owner rule that does not match the code - Severity: Blocker

* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** lines 15, 47, 53, 102, 109, 110-113, 237 (and the same label at 15 and 237, which is correct where it is a true author decision)
* **Discrepancy Description:**
  * Line 47 says the tree, cascade delete, 5-level depth, and related choices were "Decided on 2026-12-04 and recorded in the Technical Plan." The only record cited is the Technical Plan, which uses the same label. No dated decision record outside this file was supplied. The depth limit of 5 has no evidence behind it in this document.
  * Line 109 says pages are stored with their owning project "as `planning_documents` already does." The reviewer reports that `insertPlanningDocument` in `cloud/server/src/repositories/planning-documents.repository.ts` (around line 48) sets `project_id` to the earliest project in the workspace (`ORDER BY created_at, id LIMIT 1`). If that is correct, every page in a workspace lands on one project, and deleting that project deletes the workspace's whole product context. The document states the project-delete cost as if it were per-project. The reviewer did not re-verify the repository code against a current migration or branch; I did not check it either.
  * Line 109 ends with "This cost is stated here so the author can see it in the record." That sentence is written for a reviewer, not for a reader of the design.
  * Line 102 says the author "kept that choice after the conflict was shown." The conflict is never described, so the claim cannot be checked from the document.
* **Rationale & Recommendation:** Remove "author decision" and "decided" wording from any item that has no dated record outside this document. Mark those items "proposed, pending author confirmation" and move them to Open Questions. Rewrite line 109 to state the real placement rule and its effect on project delete. Then pick one fix: pin pages to the workspace, block project delete while pages exist, or show the page count before a project delete. Restate the depth limit as a proposal with the data that would confirm it. Delete the line 109 sentence and the phrase in line 102.

### Delete confirmation counts pages only, but the cascade removes more - Severity: Major

* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** lines 42, 113, 114, 218
* **Discrepancy Description:** Line 113 requires the portal to show "the number of pages that a delete removes." The count covers pages only. The reviewer reports that in `cloud/server/migrations/0008_planning_documents.sql`, `planning_document_versions.document_id` is `ON DELETE CASCADE`, so version rows are removed silently with their page. The reviewer also reports that `planning_comments.target_id` is `TEXT NOT NULL` with no foreign key, so comments on a deleted page are not cascaded and remain as orphan rows that the count does not show. Line 114 says comments reuse this target. Non-Goal 8 (line 42) excludes version history, yet the cascade deletes it. The reviewer checked migration 0008 only. Later migrations may change either behavior.
* **Rationale & Recommendation:** Make the confirmation count pages, versions, and comments. Choose a comment rule: delete comments in the same transaction by target id, or keep them and say so. State that versions are removed by cascade, and reconcile that with Non-Goal 8.

### The tree rules expand a deferred feature, and the refusals have no error codes - Severity: Major

* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** lines 35, 110-113, 201, 203, 218
* **Discrepancy Description:** The tree rules add a move operation, a cycle check, a depth check, a cascade delete, and a delete-count confirmation to the first change set. Non-Goal 1 (line 35) says the tree "comes later, only if measurement shows agents need them." Goal 1 needs only a read of one page. The addition makes the tree the largest new surface in the first change set without a measured need. Line 111 says a cycle refusal uses "a named error." The Stage 1 error list (line 203) names four codes: page not found, parent not found, page is not a draft, and size cap reached. None covers a cycle refusal, a depth refusal, or a refused publish by an agent. Line 112 gives a depth refusal with no code either.
* **Rationale & Recommendation:** Until the tree question from the Stage 5 report is resolved, keep the move, cycle, depth, and cascade rules out of Decision 1 and out of Stage 1. If the tree stays, add codes for cycle refusal, depth refusal, and move to line 203 in both languages, and add the move route to the Stage 1 route list.

### Agents cannot read back their own drafts - Severity: Major

* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** lines 29, 52, 107, 196-197
* **Discrepancy Description:** Goal 3 and line 196 let agents create and update drafts. Line 196 also gives agents a read tool. Line 197 says members and agents see published pages only. So the agent's read tool cannot return the draft the agent created. The agent has no way to check a draft after writing it, to list drafts, or to see a PM's later edits. The document does not state this consequence. It also depends on the draft-visibility question at line 52, which is still open.
* **Rationale & Recommendation:** State whether the creating key can read its own drafts. If yes, add that rule to the audience branch in line 197. If no, say that agents write without read-back, and remove the update tool unless it takes an explicit draft id. Keep the draft-visibility question as a blocking entry for Stage 1.

### Rejections give an outcome but no reason, and one citation cannot be checked - Severity: Major

* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** lines 128, 134, 140, 152, 158, 164
* **Discrepancy Description:** Alternatives B, D, E, and F say "Rejected by author: the author chose Option N," then "The author has not stated why they chose the other option." The first sentence states a decision. The second says no reason exists. The pair makes the table look complete while the reason is empty. Line 134 cites "Stated by the review of 2026-12-04" as the authority for the superseded status. No review report carries that date, so the citation cannot be checked. Line 128 tells the author what to do, which is directive text inside the design body.
* **Rationale & Recommendation:** Give a technical or scope reason for each rejection in the document's own voice. Record the author's stated reason, with a date, only if the author has actually given one. Where there is none, mark the entry "Rejected, reason pending author" and list it under Open Questions. Remove the repeated disclosure sentence and the directive in line 128.

### Review-process wording sits in the design body - Severity: Nit

* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** lines 53, 102, 109, 111, 128, 134
* **Discrepancy Description:** Phrases such as "is an assumption from the review," "Decided here.," and "Stated by the review of 2026-12-04" address the reviewer, not the reader of the design.
* **Rationale & Recommendation:** Remove reviewer-facing wording from the design body. Keep the review history in the review folder and cite it there.

## Scope of this synthesis

* The reviewer returned findings from the target document and read the three earlier reports (Stage 5, 6, and 7). This synthesis did not re-read those earlier reports, and it did not re-check any claim about repository code or migrations beyond the lines of the target document. Where a finding depends on code, the text above says so.
* I spot-checked the target document lines cited in the Blocker and the Major findings against the file. The quoted wording matches the file.
* Not checked: a baseline copy of the document to diff against the Stage 5 state, migrations after 0008 (comment triggers and project-delete cascade behavior), any author decision record outside the document (none was supplied), and the `epic_id IS NULL` list filters in the repository.
