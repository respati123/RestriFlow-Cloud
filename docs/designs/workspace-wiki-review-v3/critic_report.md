# Critic Review: Workspace Wiki, FeatureRange (v3)

**Target:** `/home/respati/Projects/my-github-repo/RestriFlow/cloud/docs/designs/workspace-wiki.md` (lines 1 to 120, from the title through "Technical Plan (Architecture)")

**Scope note:** The request gave the range as lines 1 to 133 and also as "up to the Alternatives section." Line 121 is the Alternatives heading, so the review covers lines 1 to 120. Lines 121 to 133 (Alternatives A and B) are noted only as out of scope.

**Standard:** `feature-spec-standard.md` for the design critic and structural reviewers. No standard for the style reviewer.

**Version:** v3, revised 2026-12-06. Earlier reports were not used.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-design` (design critic) | completed, 1 Blocker, 11 Major, 3 Nit as raised |
| `egm-structural` | completed, 0 Blocker, 4 Major, 4 Nit as raised |
| `egm-style` | completed, 1 Blocker, 9 Major, 7 Nit as raised |

Counts below are after deduplication. Where reviewers gave different severities for the same issue, the higher severity is kept and the disagreement is noted.

## Totals

| Severity | Count |
| --- | --- |
| 🔴 Blocker | 2 |
| 🟡 Major | 15 |
| 🟢 Nit | 11 |

---

## Prioritized Findings

### 🔴 B1. The read contract is not defined (cap scope, truncation, continuation)
* **Raised by:** design critic (Blocker)
* **Affected scope:** Lines 32, 48, 54, 60, 65
* **Discrepancy:** Goal 2 caps "each read." Line 54 says one read returns the published pages of every project in the workspace, so one reply can span many pages. The doc does not say whether the cap applies to the whole reply or to each page. The cap value is unset (line 65). The reply only sets a `truncated` flag. There is no paging or continuation, and Non-goal 9 rules out compressing context. An agent can receive a partial product scope with no defined way to get the rest, and no rule for what it must do with an incomplete scope.
* **Rationale and recommendation:** Define the cap per reply and per page. Define which content is cut first. Add a continuation (cursor or per-project read), or state what the agent must do with a truncated reply. State the expected reply size for a stated number of pages per workspace.

### 🔴 B2. "No existing behavior changes" is contradicted by Part A
* **Raised by:** style (Blocker); design critic (Major, kept at Blocker); structural (not raised)
* **Affected scope:** Lines 20, 27, 94, 96, 36
* **Discrepancy:** Lines 20 and 94 say Part A changes no existing behavior. Line 96 rewrites the playbook text for the builder, ui_ux, and qa roles, and fixes the backend text about `documents_list` in Stage 0. The doc does not say whether `GUIDE_VERSION` is bumped in Part A. The style reviewer notes that the server refuses writes from keys that have not read the current guide within 12 hours (line 161, out of scope). If Part A bumps the guide version, installed clients could be refused writes, which breaks Goal 6 (line 36).
* **Rationale and recommendation:** Narrow lines 20 and 94 to the tool and API contracts. State that Part A changes guide text. State whether `GUIDE_VERSION` is bumped in Part A. If it is, explain how installed clients keep working, or move the bump to Part B.

### 🟡 M1. The rollback-safety claim conflicts with the list-query rule
* **Raised by:** design critic, structural, style
* **Affected scope:** Lines 80, 82, 175 (out of scope, cited for context)
* **Discrepancy:** Line 80 says "Old code never writes this kind, so a rollback is safe." Line 82 says the BRD and PRD list queries filter on `epic_id IS NULL` and must be changed to exclude `product_context`. A page has no epic, so after a rollback the old list queries would return pages as BRDs or PRDs. "Never writes" does not cover reads. Line 58 reuses the `approved` status, so any status-only query would also match pages. Line 82 says "every list and read query must be checked" but names none of them.
* **Rationale and recommendation:** Either add the kind filter to the old list queries before Part A ships, or drop the rollback-safe claim. List each list and read query that touches `planning_documents`, with its filter, and check each one for `approved` status matches. Rewrite the claim to depend on that check.

### 🟡 M2. Who may write drafts through an agent is undefined
* **Raised by:** design critic, structural, style
* **Affected scope:** Lines 15, 33, 110, 116
* **Discrepancy:** The Overview (line 15) and Goal 3 (line 33) say agents can create and update drafts with no role limit. Line 116 limits draft writes to `pm`, `tech_lead`, and "agents acting for them." Line 110 says an agent acts with the role of its key, so an agent with the ui_ux or qa role is covered by lines 15 and 33 but refused by line 116. The doc never states how an agent is tied to a PM or Tech Lead, so the rule cannot be implemented or tested as written.
* **Rationale and recommendation:** State one rule, for example "a key with role `pm` or `tech_lead` may write drafts." Make lines 15 and 33 match it. Name the check that enforces the rule.

### 🟡 M3. Playbook coverage and role names do not match the role list
* **Raised by:** design critic; style (two findings, merged)
* **Affected scope:** Lines 27, 31, 96, 110
* **Discrepancy:** Line 96 names a "builder" role, but the role list at line 110 has no builder. The doc does not say whether builder means backend, frontend, or both. Goal 1 (line 31) says the playbook tells "an agent that works through MCP" to read pages at session start, with no role limit. Line 96 adds product-context playbook text only for builder, ui_ux, and qa. Agents with the pm, tech_lead, backend, frontend, or mobile role get none in Part A.
* **Rationale and recommendation:** Use the exact role keys from line 110 throughout. List the roles that receive playbook text, and make Goal 1 match that list or add the other roles to Part A.

### 🟡 M4. Draft visibility can be bypassed through the unchanged read paths
* **Raised by:** design critic
* **Affected scope:** Lines 60, 115, 119
* **Discrepancy:** Line 60 says `documents_list` and `documents_read` "do not change." Line 119 says the new access rule "applies only to `product_context`." The doc never states that the existing read paths refuse a `product_context` draft to members. The draft rule (line 115) is enforced only in the new tool and the new audience branch (line 208, out of scope). If `documents_read` checks access by kind or id alone, a member with BRD or PRD read rights could read a draft page by id. The draft rule itself is still an open question (line 66).
* **Rationale and recommendation:** State that `documents_read` and the portal document routes refuse `product_context` drafts to roles outside `pm` and `tech_lead`. Add a test that reads a draft page through the existing tool. Confirm the draft rule before Part A.

### 🟡 M5. One page per project is stated but not enforced
* **Raised by:** design critic
* **Affected scope:** Lines 15, 54, 76, 86 (out of scope, cited for context)
* **Discrepancy:** Line 15 says the change "adds one product-context page to each project." Lines 54 and 31 use plural "pages." Line 76 says pages are rows and gives no uniqueness rule. The source check (line 86, out of scope) accepts any approved page in the same project. Nothing prevents a second approved page in one project, and then the source check has no defined answer.
* **Rationale and recommendation:** Add a uniqueness rule on (project, `product_context`) to the storage section, or state that several pages per project are allowed and how the source check chooses one.

### 🟡 M6. The problem premise has no source
* **Raised by:** design critic, style
* **Affected scope:** Lines 23 to 27
* **Discrepancy:** Line 25 says "the only check on a new epic is that a PRD exists and is approved, and none exists in production." No query, log, or date is cited. Lines 23 to 25 say agents create and change work "without a person checking each step." The case for changing the source rule and the Part B timing (line 102) depends on these claims. The problem section gives no example or count of harm from out-of-scope work.
* **Rationale and recommendation:** Cite the query or record behind each claim, with its date. Otherwise mark each claim "as of 2026-12-06, not verified." Give one concrete example or count of the harm this design prevents.

### 🟡 M7. The size cap source is inconsistent and the calibration window is unset
* **Raised by:** design critic, style
* **Affected scope:** Lines 32, 65, 70, 186, 191 (out of scope, cited for context)
* **Discrepancy:** Line 65 says the cap is "set in Stage 0 from measured reads." No product-context pages exist before Stage 1, so nothing can be measured. Line 191 (out of scope) says the proxy is the logged size of existing BRD and PRD reads, and calls this "a choice made in v3, not an author decision." The cap unit is characters (line 65), but the logged field is `responseBytes` (line 186, out of scope), so the proxy is in a different unit. The window that sets the proxy is "set by the author" (line 70), with no value. Part A's read tool cannot ship until this is done (line 65).
* **Rationale and recommendation:** Replace "measured reads" with the proxy. Name its source, unit, and the unit conversion. State the window length, or the date by which the author will set it. Name the owner of the Stage 1 gate.

### 🟡 M8. Editing a published page is undecided, but Part A depends on it
* **Raised by:** design critic
* **Affected scope:** Lines 67, 97, 116
* **Discrepancy:** Line 67 asks whether an edit sends a published page back to draft or keeps the published version live. The author has not chosen. Part A includes the create and read paths (line 97), and line 116 allows draft updates. The answer decides whether new epics are blocked during an edit, so Part A's update and publish behavior cannot be finalized.
* **Rationale and recommendation:** Decide line 67 before Part A ships. Record the choice in Decisions Made, including whether an approved page stays readable and usable as a source during an edit.

### 🟡 M9. The Part B trigger has no verifiable gate
* **Raised by:** design critic
* **Affected scope:** Lines 19 to 21, 59, 106
* **Discrepancy:** Line 19 says the change ships "so installed clients are not broken." Line 21 says Part B refuses old clients that send a PRD. Line 106 says Part B waits until clients send the page id, but no check, log query, threshold, or version floor is defined to confirm this. The release order in `cloud/AGENTS.md` requires a production check, which the doc does not reference here.
* **Rationale and recommendation:** State that Part B refuses old clients by design. Define a measurable gate, for example zero PRD-source requests in the Stage 0 logs over a stated period. Name who signs off on the gate.

### 🟡 M10. The project-delete cascade is unresolved while Part A adds pages
* **Raised by:** design critic
* **Affected scope:** Lines 69, 97
* **Discrepancy:** Line 69 says deleting a project deletes its pages, epics, and stories. The author has not decided whether to block the delete. Part A (line 97) adds pages, so the cascade grows in the first shipped part before the decision is made.
* **Rationale and recommendation:** Decide before Part A ships whether project delete is blocked, soft-deleted, or cascades. Record the decision in Decisions Made.

### 🟡 M11. The architecture section has no component layout or data flow
* **Raised by:** structural
* **Affected scope:** Lines 72 to 119
* **Discrepancy:** The feature-spec standard requires the architecture section to cover component layout, data flows, and ecosystem integration. The section covers storage, the source rule, the two parts, and the role table. It does not describe the request path for reads, drafts, publish, or item creation (agent, MCP tool, server service, repository, database, portal routes). The only component list is in Detailed Implementation (line 178 and later, outside this scope).
* **Rationale and recommendation:** Add a short component and data-flow subsection, or a diagram, covering the read path, the draft and publish path, and the item create path. Name each layer the request passes through.

### 🟡 M12. Decisions cite earlier entries that do not appear in the document
* **Raised by:** structural (Major); style (Nit); design critic (Nit, the "Option 1" point)
* **Affected scope:** Lines 55, 61
* **Discrepancy:** Line 55 says the tree deferral "reverses the tree decision of 2026-12-04," but Decisions Made has no 2026-12-04 tree decision. Line 61 says the provenance rule replaces "Option 1 of 2026-12-04," which is not defined anywhere in the document. A reader cannot see what was reversed or replaced. Severity kept at Major (structural's rating).
* **Rationale and recommendation:** Restate each earlier decision in the bullet, or add it to Decisions Made, or link to the earlier version named at line 7.

### 🟡 M13. The Part B source rule is written in the present tense
* **Raised by:** style
* **Affected scope:** Lines 84 to 90, with Part B at lines 94 and 102
* **Discrepancy:** The section "Source of a new epic or story" states the create-path check (line 86), the stored page id and version (lines 87 to 88), and the foreign key behavior (line 89) as current facts. It has no Part label. Lines 94 and 102 place this rule in Part B, which must not ship before clients are updated. A reader could ship it in Part A.
* **Rationale and recommendation:** Add "(Part B)" to the heading and first sentence, or move lines 84 to 90 into the Part B section.

### 🟡 M14. The effect of the source rule is overstated
* **Raised by:** style
* **Affected scope:** Lines 15, 17, 31, 19 to 21
* **Discrepancy:** Line 17 says "The rule is what keeps agents inside the product scope." Line 15 says pages mean agents "know what the product is and what is out of scope." The rule ships in Part B. Line 31 says the playbook is advice only. In Part A, neither the enforced rule nor an enforced read exists, so the claim does not hold for the first release.
* **Rationale and recommendation:** Write that the rule is meant to keep agents inside the product scope, and that it takes effect in Part B. In line 15, present "so they can know" as the intended effect, or drop the clause.

### 🟡 M15. `issues.source_version` is not in the schema plan
* **Raised by:** style
* **Affected scope:** Lines 61, 87 to 88, 199 (out of scope, cited for context)
* **Discrepancy:** Line 61 names `issues.source_document_id` as an existing column. Line 87 uses `issues.source_version` as if it also exists. The Stage 1 migration (line 199, out of scope) covers only the kind check and says "Make no other change." The doc never says whether `source_version` exists.
* **Rationale and recommendation:** State whether `source_version` exists. If it is new, add it to the migration plan and to the Stage 1 database table.

### 🟢 N1. Section names do not match the standard
* **Raised by:** structural
* **Affected scope:** Lines 23, 29, 72
* **Discrepancy:** The standard names "Problem Statement," "Goals & Non-Goals," and "Proposed Architecture." The document uses "The Problem," separate "Goals" and "Non-Goals" headings, and "Technical Plan (Architecture)." The content is present, but a checker has to map the names by hand.
* **Rationale and recommendation:** Rename the headings to the standard's terms, or add them in parentheses.

### 🟢 N2. The old-client rule has no part label
* **Raised by:** structural
* **Affected scope:** Line 59
* **Discrepancy:** Goal 6 (line 36) says no tool is refused in Part A. Line 59 says old-client PRD requests "are refused with a named error code until the client is updated" with no part. Read alone, it sounds like it takes effect now.
* **Rationale and recommendation:** Add "(Part B)" to the Decisions Made bullet.

### 🟢 N3. Goals are not labeled by part
* **Raised by:** structural; style (Goal 4 only)
* **Affected scope:** Lines 31 to 36
* **Discrepancy:** Goal 4 (line 34), the new epic and story rule, is delivered only in Part B (lines 102 to 103). The other goals are not mapped to a part either.
* **Rationale and recommendation:** Add the part number to each goal, or add a sentence after the list that maps each goal to a part.

### 🟢 N4. Missing blank lines before lists
* **Raised by:** structural
* **Affected scope:** Lines 19 to 20, 78 to 79, 94 to 95
* **Discrepancy:** A list directly follows a paragraph line at these three points. Other lists have a blank line before them. Most renderers still display these correctly.
* **Rationale and recommendation:** Add a blank line before each list.

### 🟢 N5. Named error codes are referenced but never named
* **Raised by:** design critic
* **Affected scope:** Lines 59, 103
* **Discrepancy:** Both lines refer to "a named error code" for refused PRD sources. The code is not named anywhere in the document.
* **Rationale and recommendation:** Name the code in the Part B section so the client release team can match on it.

### 🟢 N6. A review is cited without a reference
* **Raised by:** design critic
* **Affected scope:** Line 27
* **Discrepancy:** "This was found in review and must be checked again in Stage 0." The review has no date, author, or link.
* **Rationale and recommendation:** Add the review date and reference, or remove the sentence.

### 🟢 N7. Statements are repeated
* **Raised by:** style
* **Affected scope:** Lines 17, 42, 56, 57, 61
* **Discrepancy:** The BRD and PRD rows are kept (lines 42 and 56). The PRD source rule is replaced (lines 17, 57, 61). Each decision is stated twice.
* **Rationale and recommendation:** State each decision once and refer to it elsewhere.

### 🟢 N8. A requirement is written as a completed state
* **Raised by:** style
* **Affected scope:** Line 82
* **Discrepancy:** The heading "List queries exclude the new kind" states a finished condition. The next sentence says the queries "must" exclude it.
* **Rationale and recommendation:** Change the heading to "List queries must exclude the new kind."

### 🟢 N9. The "only way" and UI claims are not verified
* **Raised by:** style
* **Affected scope:** Line 89
* **Discrepancy:** "The only way a page is deleted is that its project is deleted" holds only if no delete route exists. The document does not say that. "The UI still treats NULL as 'no source'" states existing UI behavior without evidence.
* **Rationale and recommendation:** Write "No route deletes a page in Part A or Part B." Verify the UI claim, or write "is expected to treat."

### 🟢 N10. Replacement of the source rule and the publish check are blurred
* **Raised by:** style
* **Affected scope:** Lines 57, 68
* **Discrepancy:** Line 57 records the replacement of the PRD source rule, decided 2026-12-06. Line 68 says the author has not confirmed that the same rule applies to publish. The two statements do not clearly separate creation from publish.
* **Rationale and recommendation:** State that line 57 covers creation and line 68 covers publish only.

### 🟢 N11. A line-number claim is written as current fact
* **Raised by:** style
* **Affected scope:** Line 119
* **Discrepancy:** Line 119 says `documentAccess` returns no access for four roles, stated as current behavior. Line 180 (out of scope) says line numbers come from a drafting search and must be rechecked before the edit.
* **Rationale and recommendation:** Write "At drafting (v3, 2026-12-06), `documentAccess` returned no access for..." or cite the check.

---

## Reviewer Findings

### Design critic (`egm-design`)
Found: B1, B2 (Major in its own rating), M1, M2, M3, M4, M5, M6, M7, M8, M9, M10, M12 (Nit in its own rating, the "Option 1" point), N5, N6.
Found nothing else.

### Structural reviewer (`egm-structural`)
Found: M1, M2, M11, M12, N1, N2, N3, N4.
Found nothing else.

### Style reviewer (`egm-style`)
Found: B2, M1, M2, M3, M6, M7, M12 (Nit in its own rating), M13, M14, M15, N3 (Goal 4 only), N7, N8, N9, N10, N11.
Found nothing else.

---

## Out of Scope (lines 121 to 133)

* The Alternatives entries give "Reason not recorded in words" or an author rejection with no link (lines 128, 138, 148, 153, 158, 163). The feature-spec standard requires concrete trade-offs and a linked source for any rejection attributed to a maintainer. Raised by the design critic, the structural reviewer, and the style reviewer.
* Not checked by the structural reviewer: the sibling version files named at line 7, and the code line numbers cited in the document.
