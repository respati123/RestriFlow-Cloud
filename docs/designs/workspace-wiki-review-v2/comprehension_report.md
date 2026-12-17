# Comprehension Report: workspace-wiki.md (v2)

Note: the comprehension reviewer had no file-writing tool. The orchestrator saved this report from the reviewer's output.

Target: `/home/respati/Projects/my-github-repo/RestriFlow/cloud/docs/designs/workspace-wiki.md`
Scope: FeatureRange lines 1-133, DetailedRange lines 134-205. Mode: REVIEW.

Counts: 🔴 Blocker 2, 🟡 Major 12, 🟢 Nit 11.

## What this proposes

The change adds one product-context page per project inside a workspace. The page is stored as a new kind in the existing `planning_documents` table, and AI agents read it through MCP at the start of a session. The PM and Tech Lead write and publish pages in the portal, and agents may only create or update drafts. The first change set also logs every MCP tool call by name, adds playbook text that tells agents to read the page, and stops requiring a source document for new epics and stories.

## How the existing system works, per this document

A workspace is one product. Inside it, projects hold epics, stories, tasks, and subtasks in a Jira-like structure. The product's scope lives in BRD and PRD planning documents, which the team does not use in production, and agents change work through MCP without checking that scope. New epics and stories currently need an approved PRD as their source, and the insert code assigns new documents to the oldest project in the workspace. The request log has no tool name, so usage cannot be measured per tool.

## Findings

### 🔴 Blocker

**B1. Who may call the page write tools is contradictory.**
- Affected scope: Overview (line 15), Goal 3 (line 29), `mcp-access.ts` row (line 163), `routes/mcp.ts` row (line 168), tests (line 178).
- Discrepancy: Goal 3 says "An agent can only create and update drafts," and line 163 says agents write drafts. Line 168 says "Write tools for PM and Tech Lead only." Line 178 says "A member cannot write." The document never says whether an agent counts as a PM, a Tech Lead, or a member, so a reader cannot tell whether agents can write at all.

**B2. Removal of the approved-PRD check is either in or out of this change set.**
- Affected scope: Decision 2 (lines 84 and 86), Stage 1 tables (lines 149-192), Stage 2 (line 198), Non-goal 3 (line 37).
- Discrepancy: Decision 2 says "`createPlanningItem` no longer checks for an approved PRD," which reads as part of this change. Stage 1 has no row for `createPlanningItem`. Stage 2 says the same removal happens later, after clients have moved off the tools. A reader cannot tell whether the check is removed now.

### 🟡 Major

**M1. Number of pages per workspace is unclear.** The Overview and Stage 1 say one page per project. Goal 1 and the read scope describe "the product-context pages of the workspace." Line 75 says pages "usually sit on one project." A reader cannot tell how many pages a workspace has. (Overview line 13, Goal 1 line 27, Decision 1 outcome lines 75-76, Stage 1 line 149.)

**M2. Size cap semantics conflict and are undefined.** Goal 2 says "Each page has a size cap." Line 76 says "The size cap applies to the whole result." The document does not say what happens when the cap is hit: whether content is truncated, whole pages are dropped, or both. "Never cuts silently" is stated without the mechanism. (Goal 2 line 28, line 76, Stage 1 read row line 162, test row line 179.)

**M3. The measurement window and cap method are undefined.** "The window set by the author" appears twice, and no value or location is given. Stage 0 says to "use the result to set the size cap" without saying how a cap is derived from measured reads. The Stage 0 exit check and the Stage 3 gate cannot be run as written. (Stage 0 exit check line 147, Stage 3 line 199, Open Questions line 52.)

**M4. Roles are used but never defined.** The document uses PM, Tech Lead, member, agent, builder, ui_ux, qa, and "backend" playbook. It never lists the roles, says which exist, or maps agent identities to them. "Backend" appears in Stage 0 but is not one of the three playbooks named in the same paragraph. (Overview line 15, Stage 1 lines 168, 169, 176, 178, Stage 0 line 143.)

**M5. "Playbook" and `documents_list` are not introduced in the feature spec.** The term "playbook" is central to Goal 1 and the Problem, but the feature section never says what a playbook is or where it lives. `mcp-guides.ts` appears only in the detailed section. `documents_list` and its "confirmed BRDs and approved PRDs" wording are used without explanation, and the reader cannot tell what text is wrong or why. (Goal 1 line 27, Problem line 23, Stage 0 line 143.)

**M6. Option numbers are never listed in one place.** Storage Option 1 (new table), Option 2 (reuse `planning_documents`), and Option 3 (`projects.product_goal` field) must be inferred from the Alternatives section. Provenance Option 1 (no source) is described only in Decision 2, and Options 2 and 3 are described only in the Alternatives. Nowhere does the document state what each option is in one place. (Decision 1 line 61, Decision 2 line 78, Alternatives lines 92-132, Open Questions line 48.)

**M7. The document depends on v1 for context it does not give.** Line 7 says v2 "replaces its first change set," but never says what that set was. Line 35 says the tree decision "reverses the 2026-12-04 decision" without stating that decision. Alternative A refers to "four separate changes" that are not listed. A reader without v1 cannot tell what was removed or why. (Header line 7, Non-goal 1 line 35, Alternative A line 95.)

**M8. "Installed clients" is used throughout but defined only in the last section.** The term first appears in Goal 5 without explanation. The desktop app and MCP package are named only at line 205. Stage 2 says to proceed "once installed clients have moved off those tools," but no way of checking that is given. (Goal 5 line 31, Non-goal 3 line 37, Stage 2 line 198, Outside This Repo line 205.)

**M9. "The review" is referenced twice without identifying it.** The text says "a finding from the review" and "an assumption from the review." The reader cannot tell which review, where its findings are recorded, or who re-checks the finding in Stage 0 and with what result. (Problem line 23, Open Questions line 57.)

**M10. Two names for one check, and the Open Question conflicts with Stage 4.** The document uses both "epic approval gate" and "epic publish check" and never says whether they are the same. Open Questions says which check is removed is "an assumption ... not confirmed." Stage 4 states flatly that the publish check requiring an approved PRD source is removed. (Non-goal 6 line 40, Open Questions line 57, Stage 4 line 200.)

**M11. Core storage terms are not defined in the feature spec.** "Planning document," "kind," and the existing `planning_documents` table are used from line 21 onward. The feature spec never explains that one planning document table holds BRD, PRD, spec, design, and contract kinds. The full list appears only in Stage 1 (line 155). (Problem line 21, Decision 1 lines 63-67.)

**M12. Source-provenance fields are named but not explained.** `source_document_id`, `source_version`, `source_section`, and `sourceOutdated` are never defined. Line 86 says `sourceOutdated` becomes NULL "once the source is deleted," but deleting sources is not part of this change (Non-goal 4) and no path for it is given. The rule that the UI must show NULL as "no source" has no stage row that implements it. (Decision 2 lines 80-86.)

### 🟢 Nit

**N1.** "MCP" is never expanded or linked, although the whole feature depends on it (lines 15, 27, and throughout).

**N2.** `web-new-2` is used as the portal folder (lines 185-190), but the document never says it is the same app as "the web portal" (line 15).

**N3.** The Indonesian requirement appears in Alternative D (line 113) and Stage 1 (lines 170, 189), but the feature spec never states it as a requirement. "Indonesian text-search setup is not verified" does not say what is unverified or why it matters.

**N4.** "key id" (line 142) and `GUIDE_VERSION` (line 143) are used without explanation.

**N5.** Draft status is never named, and the published status is chosen from an unnamed list of "statuses already used by `planning_documents`" (lines 53, 70).

**N6.** Line 190 says "not `App.tsx`" without saying why a reader would expect `App.tsx`.

**N7.** Stage 1 states draft visibility as a rule (line 164), while Open Questions says it is unconfirmed (line 54). The cross-reference is present but the table reads as settled.

**N8.** Non-goal 8 excludes "page version history UI," but Decision 1 says versions are stored in `planning_document_versions`. The distinction between stored versions and the excluded UI is not explained.

**N9.** The Problem says the team "does not use them in production" about BRD and PRD documents (line 21), which is ambiguous. The text does not say where product scope lives today.

**N10.** BRD and PRD are not expanded (lines 21, 36, 38). The status words "confirmed" and "approved" are used as if they had fixed meanings.

**N11.** The "Outside This Repo" section (line 205) says these clients "keep working without a release," but the feature section never says whether a release is normally needed or what a release involves.
