# Comprehension Test (Stage 6): workspace-wiki.md, v3

Note: the comprehension reviewer had no file-writing tool. The orchestrator saved this report from the reviewer's output.

**Mode:** REVIEW. The reviewer read the whole document (lines 1 to 261) and the persona file. It did not read any other repo file and applied no document standard. Findings: 1 Blocker, 13 Major, 2 Nit.

## What this proposes

The change adds one product-context page per project, stored as a new kind in the existing planning documents table. PMs and Tech Leads write and publish these pages in the web portal. Agents can create and update drafts through MCP, and read published pages through a new read tool with a size cap. Part A ships the page, its tools, logging, and playbook text without refusing any call. Part B, after clients are updated, replaces the approved-PRD source rule for new epics and stories with a rule that the item must point to a published page in its own project.

## How the existing system works, per this document

A workspace is one product, and the projects inside it hold epics, stories, tasks, and subtasks. Product scope currently lives in BRD and PRD documents stored in planning_documents. The only check on a new epic is that an approved PRD exists, and none exists in production. Agents call the server through MCP with keys tied to roles, and writes are refused from keys that have not read a current guide within 12 hours. Document access is decided per role, and ui_ux, qa, frontend, and mobile currently get no document access.

Two parts of this paraphrase stay partial: what an epic publish does, and what happens when a published page is edited. The findings below explain both.

## Findings

### 🔴 Blocker 1: "Publish" names two different actions, and epic publish is never described

- **Severity:** Blocker
- **Affected scope:** Non-Goal 6 (line 45, "epic approval gate"), Non-Goal 5 (line 44, "spec, design, and contract ... approval steps"), Open Question "Publish check" (line 68), Part B publish check (line 243), Part B epic-workflow summary (line 247), Roles table (lines 112 to 117).
- **Discrepancy and rationale:** The document uses "publish" for a page (draft to approved, line 205) and also for an epic or item (line 243 "publish check", line 247 "publish summary"). Nothing says what publishing an epic does, who does it, what the "epic approval gate" checks, or how "spec, design, and contract" fit into it. Part B's second change therefore cannot be paraphrased beyond "publishing an item also needs a valid source." The Part B exit check (line 249) tests publish, so a tester cannot write that test from this document. The document needs a definition of epic publish and the approval gate, and an explicit statement that page publish and epic publish are different actions.

### 🟡 Major 2: "Workspace," "project," and "product" are used loosely for the read scope

- **Severity:** Major
- **Affected scope:** Overview (lines 13, 15, 17), Goal 1 (line 31), Decision "Owner and read scope" (line 54), Non-Goal 8 (line 47), Stage 1 repository row (line 206).
- **Discrepancy and rationale:** Line 13 says a workspace is one product. Line 15 says each project gets one product-context page. Line 54 says a read returns the published pages of every project in the workspace. A reader cannot tell whether one product has one scope page or several, which page wins if they disagree, or whether the read is a list of scope rules or a single document. Line 17 scopes the rule to "a project," so an epic is checked only against its own project's page, while the read returns pages from all projects. The document does not explain how these fit together.

### 🟡 Major 3: "Stage" and "Part" are never defined, and nothing gates the move between them

- **Severity:** Major
- **Affected scope:** Header and Overview (lines 19 to 21), Goal 2 (line 32), Open Questions (lines 65, 70), Part A (lines 92 to 98), Stage 0 heading (line 182), Stage 1 heading (line 193), Stage 0 exit check (line 191), Later Stages (line 251).
- **Discrepancy and rationale:** "Stage 0" and "Stage 1" are used as work phases inside Part A, but the document never says so. Stage 0 has a window "set by the author" (line 70) with no duration, and the cap must be set before Stage 1's read tool ships (line 191). The reader cannot tell what starts Stage 1, how long Stage 0 runs, or who approves the move.

### 🟡 Major 4: Part B's trigger has no check

- **Severity:** Major
- **Affected scope:** Overview (line 21), Part B (lines 100 to 106), Risks row "Old clients fail" (line 169), Outside This Repo (line 260), Stage 0 log fields (line 186).
- **Discrepancy and rationale:** Part B waits "until the desktop app and the MCP package send the page as the source" (line 106), but the document does not say how the team learns this. The Stage 0 log fields (line 186) carry no client version or page-source field. The release order is pointed to `cloud/AGENTS.md`, and the document does not restate it. A reader cannot tell who decides Part B is ready or what happens if a client never updates.

### 🟡 Major 5: The "builder" role appears but is not one of the defined roles

- **Severity:** Major
- **Affected scope:** Problem (line 27), Part A (line 96), Roles list (line 110).
- **Discrepancy and rationale:** Line 110 lists seven roles: pm, tech_lead, backend, ui_ux, qa, frontend, and mobile. Lines 27 and 96 name "the builder, ui_ux, and qa roles" as the playbooks to change. "Backend" is on the list but not in the playbook set. The reader cannot tell whether "builder" means backend, frontend, or a group, so the set of playbooks to edit in Part A is unclear.

### 🟡 Major 6: Agent-access terms (key, guide, playbook, member) are used without definition

- **Severity:** Major
- **Affected scope:** Overview (line 15), Goal 1 (line 31), Roles section (lines 110 to 117), Alternative H (lines 160 to 163), Stage 0 guide row (line 187), Risks row "Agents act without reading" (line 171), Stage 1 test rows (lines 231, 233).
- **Discrepancy and rationale:** "Key," "key id," "agents acting for them," "member," "guide," "guide text," "playbook," and "backend playbook text" are never defined. Line 187 fixes "backend playbook text" in the guide service, line 161 describes a guide-read gate, and line 246 bumps GUIDE_VERSION, so "playbook" and "guide" may or may not be the same thing. "Member" is used as a category in lines 15, 231, and 233 but is never set against the role names. A reader cannot tell who holds a key, what a key's role is, or what the 12-hour gate covers.

### 🟡 Major 7: Existing BRD/PRD read and write tools, and the "confirmed" status, are not explained

- **Severity:** Major
- **Affected scope:** Non-Goal 4 (line 43), Read tool decision (line 60), Stage 0 guide row (line 187), Page status (line 58).
- **Discrepancy and rationale:** `documents_list` and `documents_read` are named as things that stay or change, and line 187 quotes what `documents_list` currently says: it "shows only confirmed BRDs and approved PRDs." The document never says what these tools return, who calls them, or what "confirmed" means for a BRD. The only statuses defined are draft and approved, and those are for pages (lines 58, 76). The Stage 0 change cannot be understood from the document, and the reader is sent to a line in another file for the source of truth.

### 🟡 Major 8: A published page has no defined edit path

- **Severity:** Major
- **Affected scope:** Open Question "Editing a published page" (line 67), Storage (lines 76 to 82), Stage 1 server rows (lines 205, 214), Roles table (line 117), Risk "No published page exists" (line 170).
- **Discrepancy and rationale:** Each page has one row, one status, and one current version (line 76). The allowed transitions are draft-to-approved (line 205) and create or update for drafts only. Line 214 adds a "page not a draft" error. The open question offers two options: send the page back to draft, which blocks new epics until republish, or keep the published version live while an edit waits. The second option needs a second version, which the storage design does not have. Under the first option, the write path is closed for published pages. The reader cannot say how a page that is already live gets changed.

### 🟡 Major 9: Size-cap semantics conflict, and the proxy measures a different unit

- **Severity:** Major
- **Affected scope:** Goal 2 (line 32), Open Question "Size cap value" (line 65), Stage 0 log fields (line 186) and exit check (line 191), Stage 1 error codes (line 214), Stage 1 tests (line 234), Risks row "The read is too large" (line 172), Alternative E (line 147).
- **Discrepancy and rationale:** Line 214 adds an error code "size cap reached," but line 234 says an over-cap read "returns truncated: true," which is a successful reply. The document does not say whether an over-cap read is an error or a truncated success, or whether the cap also limits writes; Alternative E cites a 2,000-character limit as a drawback, which suggests a write limit. Separately, line 65 says the cap unit is characters, but the proxy in line 191 uses the logged `responseBytes` field (line 186) from BRD and PRD reads. The document does not explain how bytes map to characters, whether the JSON envelope is counted, or why BRD and PRD sizes stand in for page sizes.

### 🟡 Major 10: The new source rule covers only epics and stories, and existing items are not addressed

- **Severity:** Major
- **Affected scope:** Overview (line 17), Problem (lines 13, 25), Source of a new epic or story (lines 84 to 90), Part B (lines 242 to 243).
- **Discrepancy and rationale:** Line 13 lists tasks and subtasks as items in a project, and line 25 says agents create and change tasks without a check. The rule in line 17 applies to epics and stories only. The document never says why tasks and subtasks are excluded, so a reader cannot tell whether scope is enforced for all agent-created work. Line 90 says existing rows are not rewritten, but it does not say whether existing unpublished epics and stories are checked at publish under Part B (line 243).

### 🟡 Major 11: "Named error" is never named, and the old-client outcome is not described

- **Severity:** Major
- **Affected scope:** Overview (line 21), Decision "Old clients" (line 59), Stage 1 error codes (line 214), Part B (lines 103, 244), Part B exit check (line 249), Risks row "Old clients fail" (line 169).
- **Discrepancy and rationale:** The document says "named error" or "named error code" in several places, but gives no code name, HTTP status, message text, or client-visible behavior. The compatibility promise, that old clients get "a named error, not silent acceptance," cannot be checked from the document. The reader also cannot tell what an old client should do after the refusal: retry, fail, or fall back.

### 🟡 Major 12: "No existing behavior changes" in Part A has unstated side effects

- **Severity:** Major
- **Affected scope:** Overview (line 20), Goal 6 (line 36), Part A (line 94), Stage 0 guide fix (line 187), Stage 1 playbook text (line 96), Alternative H (lines 161 to 163), Part B GUIDE_VERSION row (line 246).
- **Discrepancy and rationale:** Part A changes the backend playbook text that agents receive (line 187) and adds playbook text for three roles (line 96). Alternative H says the server refuses writes from keys that have not read the current guide within 12 hours. The document does not say whether Part A changes the guide version. If it does, every agent's writes are refused until it re-reads the guide, which contradicts "no existing behavior changes." The document puts the version bump in Part B (line 246) and is silent on Part A.

### 🟡 Major 13: The item source fields are used without a definition of an item

- **Severity:** Major
- **Affected scope:** Provenance decision (line 61), Source of a new epic or story (lines 86 to 90), Part B row for `draftMcpItem` (line 244), Part B row for the publish summary (line 247).
- **Discrepancy and rationale:** The document uses "item," "issues," `source_document_id`, `source_version`, `source_section`, `sourceSection`, `sourceOutdated`, and "the UI" without linking them. The reader does not know that an item is an epic or story row in `issues`, what `source_section` was for, or why it is being removed in Part B. Line 88 says `sourceOutdated` "shows" the item was built on an older page, but the document does not say where it is shown, and "source_version" is not described as a number or an id. The provenance mechanism cannot be explained from the document.

### 🟡 Major 14: Decisions and alternatives refer to history this document does not contain

- **Severity:** Major
- **Affected scope:** Header (line 7, v1 and v2 files), Decision "Tree" (line 55), Decision "Provenance" (line 61), Problem (line 27, "found in review"), Alternatives A through H (lines 128, 133, 138, 143, 148, 153, 158, 163).
- **Discrepancy and rationale:** Line 55 says the tree decision "reverses the tree decision of 2026-12-04," but that earlier decision is not stated. Line 61 refers to "Option 1 of 2026-12-04," which is not described. Line 27 says "this was found in review," but the review findings are not included. Several rejected alternatives say "Reason not recorded in words." Line 7 directs the reader to earlier files, which are outside this document. The reader cannot paraphrase what changed between versions or why.

### 🟢 Nit 15: Terms and names used without expansion or explanation

- **Severity:** Nit
- **Affected scope:** Overview (line 15, "MCP"), Problem (line 25, "BRD and PRD"), Goal 6 (line 36), Storage (lines 76 to 82, `planning_documents`, `kind`, `epic_id IS NULL`), Alternative E (line 146, `projects.product_goal`), Non-Goal 4 (line 43, "telemetry"), Stage 1 (line 205, `documentAccess`, `planningScopeOf`), Part B (line 245, `planning_draft_item`, and line 244, `draftMcpItem`), Stage 1 tests (line 236, `TEST_DATABASE_URL`).
- **Discrepancy and rationale:** MCP, BRD, and PRD are never expanded, and the document does not say which MCP server is meant. The document uses two names for the item-drafting path (`planning_draft_item` and `draftMcpItem`) without saying whether they are the same thing. `TEST_DATABASE_URL` and "telemetry" are not explained. None of these blocks the reading, but each adds a lookup.

### 🟢 Nit 16: Some rationale and thresholds are missing

- **Severity:** Nit
- **Affected scope:** Alternative D (line 142, "Indonesian text-search setup is not verified"), Risks row "Agents act without reading" (line 171, "Logging per tool shows read rates"), Non-Goal 4 (line 43, "after telemetry shows zero calls"), Later Stages (line 254, "window set by the author"), Stage 1 exit check (line 236, "The migration runs before the server code that uses it").
- **Discrepancy and rationale:** The document does not say why the Indonesian language setup matters to search, since it is cited as a reason against search. It gives no target read rate or measurement window for the read-rate check and the zero-calls check. It also does not say how the migration is ordered before the server code, so the reader cannot tell whether that is enforced or a convention.
