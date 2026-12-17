# Comprehension Report: workspace-wiki.md

Mode: REVIEW. Persona: Comprehension Goldfish. Scope: FeatureRange lines 1-167 and DetailedRange lines 168-263. Only self-containment was checked.

Note: the comprehension reviewer had no file-writing tool. The orchestrator saved this report from the reviewer's output.

Counts: 2 Blocker, 13 Major, 7 Nit.

## What this proposes

The document adds a product-context page to each project in a workspace, stored as a new kind in the `planning_documents` table with a `parent_id` column for a page tree. AI agents read the page through MCP at the start of a session. The PM and Tech Lead write and publish it, and agents may only create drafts. The first change set also stops new BRD and PRD writes while keeping their reads, logs each MCP tool call by name, and removes the requirement that new epics and stories cite an approved PRD.

## How the existing system works, per this document

Projects in a workspace hold epics, stories, tasks, and subtasks, mirroring Jira without an integration. Product scope currently lives in BRD and PRD planning documents, which the team does not use in production, and new epics and stories must name an approved PRD as their source. The builder, ui_ux, and qa agent playbooks do not mention these documents, and the request log has no tool name. The document does not describe the status workflow those planning documents use, or how an agent is told to read the page.

## Findings

**F1. 🔴 Blocker. Page tree in or out of scope (lines 35, 47, 110-113, 134, 197-202)**
Non-Goal 1 (line 35) says a page tree "comes later". Open Questions (line 47) and Decision 1 outcome (line 110) say the tree is decided for the first change set. Stage 1 implements `parent_id` and move routes. Alternative A (line 134) says the tree is deferred. A reader cannot tell whether to build the tree.

**F2. 🔴 Blocker. Whether BRD and PRD kinds are removed (line 104 vs lines 15, 37, 188, 252)**
Line 104 says "Only the BRD and PRD kinds are removed in this change set." Line 15 says no table or code holding BRD and PRD rows is removed, Non-Goal 3 (line 37) keeps their read path, line 188 only widens the kind check, and line 252 says the kind check stays as it is. The reader cannot tell whether the kinds leave the schema in this change set.

**F3. 🟡 Major. Page version history (line 42 vs line 114)**
Non-Goal 8 excludes page version history. Decision 1 outcome (line 114) says version history is reused through `planning_document_versions` for pages.

**F4. 🟡 Major. Publish path through MCP (line 13 vs lines 29, 196, 202)**
Line 13 says PMs and Tech Leads publish "in the web portal or through MCP." Goal 3 (line 29) and line 196 give MCP only create-draft, update-draft, and read functions. Publish appears only as a portal HTTP route (line 202). The reader cannot tell whether an MCP client can publish.

**F5. 🟡 Major. Who may write (lines 29, 196, 197, 201, 211)**
Goal 3 and line 196 say agents create and update drafts. Line 201 registers write tools "for PM and Tech Lead (write)." Line 211 says "members cannot write pages" and "agents cannot publish." "Members" and "agents" appear as separate groups, and the document never says whether an agent is a member or which role it acts under.

**F6. 🟡 Major. Which page is "the" page (lines 13, 27, 109, 110, 195)**
Goal 1 and the Overview speak of "the" product-context page. Pages belong to projects, form a tree, and the Stage 1 read "returns the pages of every project in the workspace." The session-start read is undefined: one page, all pages, or a tree.

**F7. 🟡 Major. Status workflow undefined (lines 107, 179, 194)**
The text uses "existing status workflow," "draft," "published," "confirmed BRDs," and "approved PRDs," but never lists the existing statuses. Line 107 says the mapping of "published" to an existing status "must be stated before implementation," and line 194 requires it, but no mapping is given. BRD and PRD are never expanded.

**F8. 🟡 Major. Read trigger not in the feature spec (lines 21, 27)**
The Problem says nothing tells an agent to read product scope. Goal 1 says agents read the page at session start, but the feature spec never says how. The only mechanism is playbook text in Stage 0 (line 179), which sits in the DetailedRange. A reader of the spec cannot tell whether the read is enforced or advisory.

**F9. 🟡 Major. Stage 0 playbook references pages that do not exist yet (lines 174, 179, 182)**
Stage 0 has no schema change and no page feature, but line 179 adds "product-context reads" to three playbooks. The page tools and read path arrive in Stage 1. The reader cannot tell what agents are told to call during Stage 0.

**F10. 🟡 Major. Size cap measurement is not reachable in the stated sequence (lines 28, 51, 176-182)**
Line 51 says the cap is set "after Stage 0 measures actual reads" of "a real workspace page." Stage 0 builds logging and playbook text only, and no product-context page exists until Stage 1. The "per-session budget" in line 51 is not described anywhere else.

**F11. 🟡 Major. Stage 2 and Stage 4 ordering (lines 229, 231-232, 258)**
Stage 2 removes the approved-PRD check in `createPlanningItem` and makes source fields optional. Stage 4 (line 258) removes the epic publish check that requires an approved PRD source, and says it "must go" because of Stage 2. The document does not say whether Stage 4 must ship with Stage 2. If Stage 2 ships alone, new sourceless epics may fail the publish check.

**F12. 🟡 Major. Epic approval gate scope (lines 39, 53, 254-259)**
Non-Goal 5 (line 39) says this document does not change the epic approval gate because the author has not named the check. Open Questions (line 53) calls the removed check "an assumption from the review." Stage 4 then removes "check (b)" and "check (c)" from "the review," which the reader does not have. The reader cannot tell whether Stage 4 is in scope.

**F13. 🟡 Major. Undefined external references and dangling pointers (lines 53, 71, 102, 104, 134, 172, 178-259, 252)**
- "The review" (lines 53, 134, 172, 258, 259) and the "(reported)" line numbers throughout Stage 0-4 cannot be checked from this document.
- "The brief" (line 102) is neither linked nor summarised.
- "The earlier plan to drop the planning tables" (line 104) and "the later stage" that removes the planning store (lines 71, 104) are never described.
- Line 71 says "see Decision 2 in the Overview," but Decision 2 is in the Technical Plan and the Overview has no Decision 2.
- `legacy-tables-drop.test.ts` (line 252) and the deferred "spec, design, and contract" work (lines 38, 62, 103, 252) are not explained.

**F14. 🟡 Major. Empty section (line 172 and line 261)**
Line 261 "### Outside this repo" has no content. Line 172 says the desktop app and MCP package are "listed in their own section," and Goal 5 (line 31) depends on that client change order.

**F15. 🟡 Major. Draft visibility stated as settled and open (lines 52, 107, 197)**
Stage 1 (line 197) and Decision 1 outcome (line 107) state that members see only published pages. Open Questions (line 52) calls this a working assumption the author has not confirmed.

**F16. 🟢 Nit. Depth and create-path rules (lines 112, 202)**
It is not stated whether the root counts as level 1 in "5 levels." The depth refusal is described only for moves, not for creating a page under a parent at the limit.

**F17. 🟢 Nit. Cascade and count details (lines 113, 188, 218)**
The `parent_id` migration row does not state `ON DELETE CASCADE`, which line 113 requires. The portal delete-count step (line 218) names no server read that produces the count.

**F18. 🟢 Nit. New tool names not given (lines 196, 200)**
The three new MCP tools have no names, so Goal 1 cannot be mapped to a tool.

**F19. 🟢 Nit. Undefined or unexpanded terms**
MCP (line 13), playbook and guide (lines 19, 179, 248), `GUIDE_VERSION` (line 179), "key id" (line 178), "resource" (line 241), "issues" (lines 233, 244), "staleness" and `sourceOutdated` (line 120), "backend playbook" (line 179, a role not named in the Problem at line 21), and why Indonesian text search matters (line 145).

**F20. 🟢 Nit. Unclear phrasing (lines 170, 229)**
Line 170 "stop new BRD and PRD writes that the server allows from new items" is hard to parse. Line 229 "Stage 2 in the staging" is unclear.

**F21. 🟢 Nit. Wrong cross-reference (line 119)**
"The rule from the Overview" points to Goal 5 (line 31), not the Overview.

**F22. 🟢 Nit. Size cap value (lines 28, 51)**
No cap value is given. The item is disclosed as open, but Goal 2 cannot be checked against a number.
