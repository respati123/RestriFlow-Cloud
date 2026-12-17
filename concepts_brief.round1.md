# Concepts Brief: Workspace Wiki for Agent Context

**Mode:** BRAINSTORM
**FeatureConcept:** AnchoredFeatureHypothesis. A wiki (docs) per workspace in the cloud app, used as project context for AI agents through MCP.
**Date:** 2026-12-04
**Repo root reviewed:** `/home/respati/Projects/my-github-repo/RestriFlow/cloud` (paths below are relative to this root unless absolute)

## Reviewer Status

| Lens | Reviewer | Status |
| --- | --- | --- |
| Design critic | `egm:egm-design` | completed |
| Codebase details | `egm:egm-codebase-details` | completed |
| Zoom-out (scope) | `egm:egm-zoom-out` | completed |
| Comprehension | `egm:egm-comprehension` | completed |
| Implementation readiness | `egm:egm-implementation-readiness` | completed |
| Structural | `egm:egm-structural` | completed |
| Inventive catalyst | `egm:egm-inventive-catalyst` | completed |

No reviewer failed, so no retry was needed.

## Verdict

Not ready to plan. Three problems block it:

1. "Delete the planning tables" is not one decision. `planning_documents` holds the BRD and PRD, and also the epic spec, design and contract that back the live epic workflow. Other planning tables are still read.
2. The workspace already has a document store with versions, uploads, comments, MCP reads and a portal. Most of what the wiki promises exists in some form.
3. There is no bounded design for how an agent loads context. The one list that exists silently truncates at 100 rows.

Recommended order: (a) a text-only fix to agent playbooks plus per-tool logging, and a measurement; (b) a decision on whether the wiki reuses the existing store or replaces it; (c) deletion as a separate, staged change after the author answers the questions at the end.

## Facts Checked Directly in This Synthesis

These were read in the repo during synthesis.

- `server/migrations/0030_epic_feature_documents.sql` lines 27-35: spec, design and contract are rows of `planning_documents` with `epic_id` set. A CHECK ties the kind to `epic_id`. One live document per epic per kind is enforced by a unique index.
- `server/migrations/0026_drop_legacy_planning_tables.sql`: drops only `planning_items_legacy`, `tasks_legacy`, `task_subtasks_legacy` and `task_dependencies`. It has no CASCADE and uses divide-by-zero guards. It does not touch `planning_documents`. The hypothesis cannot treat it as a precedent for dropping the BRD and PRD table.
- `server/migrations/0023_agile_projects.sql` line 106: `issues.source_document_id REFERENCES planning_documents(id) ON DELETE SET NULL`. Migration 0024 copies `source_document_id`, `source_version` and `source_section` onto issues (`0024_issues_data.sql` lines 72-80).
- `server/src/models/mcp.ts` lines 173-186: `defaultToolsFor` and `toolsForRoles` both return every MCP tool, marked "Temporary". The per-role lists above them (for example the `pm` list at line 164) are not applied.
- `server/src/routes/mcp.ts` lines 205-206: `documents_list` and `documents_read` read BRDs and PRDs. `documents_list` shows all of them to PM and tech lead, and approved ones to backend keys.
- `server/src/routes/mcp.ts` lines 67-68: `planning_upload_brd` and `planning_draft_prd` both target the `managers` audience.
- `server/AGENTS.md` error-code rule: each error code needs an Indonesian and an English message. A new code costs two strings.
- `cloud/AGENTS.md` "Changes across repos": server first, old behavior kept for installed clients, then deploy and check production, then the client.

Items marked "(reported)" below come from reviewer findings and were not re-read during synthesis.

## Blockers

### 🔴 Blocker B1: "Delete the planning tables" covers three different sets

- **Lens:** codebase details, zoom-out, implementation readiness, inventive catalyst, design, comprehension.
- **Affected scope:** `migrations/0008`, `0023`, `0024`, `0026`, `0030`; `planning-documents.repository.ts`; `routes/mcp.ts`; portal `project-specs.view.tsx`, `epic-documents.view.tsx`, `epic-context-rail.view.tsx`.
- **Discrepancy:**
  - BRD and PRD rows (`epic_id IS NULL`) are project-level documents.
  - Spec, design and contract rows (`epic_id` set) are the live epic workflow. They are read by `epic_documents_read`, written by `epic_document_draft` and `epic_document_revise`, gate acceptance criteria, and `ticket_read` returns the epic's contract (reported).
  - `planning_items`, `planning_comments`, `planning_events` and `planning_participants` are not covered by the hypothesis. `planning_participants` is read for story access (reported). `planning_comments` backs the portal comment calls and MCP discussion (reported).
- **Rationale:** dropping `planning_documents` by name would delete live epic documents and break `issues.source_document_id`.
- **Recommendation:** write a table-by-table, column-by-column inventory with foreign keys, comment targets and tool names. Decide per document kind. Keep spec, design and contract unless production counts show they are unused and the author confirms the epic flow is retired.
- **Production data:** "not used in production" cannot be checked from the repo. Run read-only counts first: `planning_documents` by kind, status and `epic_id IS NULL`, and `planning_events` by action over 90 days.

### 🔴 Blocker B2: Removing the BRD and PRD path breaks installed clients and loses provenance

- **Lens:** codebase details, implementation readiness, zoom-out, design.
- **Affected scope:** `routes/mcp.ts` lines 205-229 and 924-937 (tools and the `planning-document` resource); `services/mcp-guides.ts` (`GUIDE_VERSION`, reported as `2026-12-01.1`); `repositories/issues.repository.ts` and `releases.repository.ts` (joins on `planning_documents`, reported).
- **Client compatibility:** `cloud/AGENTS.md` requires server first, with old behavior kept until installed clients move. Agents call `documents_*`, `planning_upload_brd`, `planning_draft_prd` and `planning_list`, and the playbook names them. Agents cache the guide for 12 hours (reported). Changing the guide needs a version bump.
- **Provenance:** dropping the table sets `issues.source_document_id` to NULL with no error. `source_section` and `source_version` stay behind as dangling values.
- **Tests that would change:** `routes/planning-document-removal.test.ts`, `routes/mcp.test.ts`, `routes/mcp-keys.test.ts` (uses `planning_draft_prd`, `planning_upload_brd`, `documents_*`), `routes/mcp-standard.test.ts`, `legacy-tables-drop.test.ts` (asserts `planning_documents` survives 0026, reported), and several tests that insert into `planning_documents` directly (reported).
- **Recommendation: staged release.**
  1. Stop BRD and PRD writes. Keep the reads. Return a clear deprecation code.
  2. Move or import any real content. Decide what happens to `source_document_id`.
  3. Remove the tools, guide references and portal entries.
  4. Drop tables in a later migration, with a guard that raises an error naming the table, not a divide-by-zero.
  5. Back up before any production migration.

### 🔴 Blocker B3: Agent context loading has no bound, and the existing list truncates silently

- **Lens:** all seven reviewers. Strongest in comprehension, design, implementation readiness, inventive catalyst.
- **Affected scope:** `repositories/planning-documents.repository.ts` line 29 (`LIMIT 100`, ordered by `updated_at DESC`, reported); `services/document-upload.ts` line 29 (500,000-character cap, reported); `models/epic-document.ts` lines 13 and 24 (20,000 characters per section, 11 spec sections, reported).
- **Discrepancy:** option (a), load every page, has no ceiling. A single upload can be about 125,000 tokens at four characters per token. One epic spec can reach about 220,000 characters. These token figures are estimates, not measurements.
- **Silent truncation:** a wiki with more than 100 pages drops the oldest from `documents_list` with no error. This is the drift the feature is meant to stop.
- **Recommendation:** index first, then read. The index returns id, title, a one-line summary and `updatedAt`, with a cursor. A read returns one page, capped in size. The author sets a per-session budget in characters or tokens, measured on a real wiki, before choosing a retrieval method.

### 🔴 Blocker B4: Agent writes conflict with the approval rule

- **Lens:** zoom-out, implementation readiness, inventive catalyst, comprehension.
- **Affected scope:** `services/mcp-guides.ts` (the guide says agent writes are drafts that a person approves, reported); `routes/mcp.ts` line 212 ("Never write a BRD yourself", reported); `services/mcp-standard.ts` lines 40-41 (an agent key acts as its owner, reported).
- **Discrepancy:** the brief has agents write pages directly. The existing safety pattern makes every agent write a draft that a PM or tech lead publishes.
- **Recommendation:** the author chooses. The existing draft-then-publish pattern, with `expectedVersion` for concurrency, is the safer default. If agents write live pages, say so and accept that drift can enter product context.

## Majors

### 🟡 Major M1: The wiki duplicates an existing document store

- **Lens:** inventive catalyst, structural, zoom-out, codebase details, design.
- **Affected scope:** `planning_documents` (kind, status, versions, discard, comments, uploads), `routes/mcp.ts` lines 205-206 and 924-937, and `planning_comments` with target `document`.
- **Discrepancy:** the existing store already has versions, approval states, comments, uploads, an MCP resource and portal views. A wiki is that store plus a `parent_id`.
- **Other existing context channels:** `projects.description`, epic spec sections including `outOfScope` and `businessRules`, acceptance criteria, product flows, `project_read` (product goal, reported), and `api_requests_search` (the word "docs" collides with it).
- **Reviewers disagree on the shape:**
  - Inventive catalyst: add `parent_id` and a page kind to `planning_documents`. This removes the contradiction between deleting the table and keeping the content, but it couples the status workflow to pages.
  - Zoom-out and structural: add a new flat `wiki_pages` table, and leave BRD and PRD alone until the replacement is proven.
- **Decision needed:** does the wiki replace BRD and PRD storage, or sit beside it? A third store is the least simple option.

### 🟡 Major M2: Epic and story relevance needs one explicit rule

- **Lens:** design, comprehension, implementation readiness, inventive catalyst, zoom-out, codebase details.
- **Affected scope:** `issues.parent_id` (story to epic); `ticket_read` (returns the epic's contract, reported); `issues.source_document_id` (holds one document, so it cannot carry many pages).
- **Consensus:** explicit links are the scope authority. Search is only for discovery. A story inherits its epic's links through `parent_id`, and may add its own.
- **Open decisions:**
  - Cardinality: can a page be linked to several epics?
  - Who writes links: PM, tech lead, or the agent?
  - Delete behavior: cascade or restrict?
  - Staleness: a live pointer or a snapshot? `source_version` and `sourceOutdated` are a precedent (reported).

### 🟡 Major M3: Search options are framed wrongly

- **Lens:** design, codebase details, zoom-out, inventive catalyst, comprehension.
- **Facts:** the repo has no `tsvector`, GIN, `pg_trgm`, pgvector or embedding code (reported). Search today is `ILIKE`, with no index. `postgres:17-alpine` (in `docker-compose.yml` and `docker-stack.prod.yml`, reported) supports built-in Postgres full-text search without an extension, so it does not block option (c). pgvector would need a different image plus an embedding provider, and the server has no such configuration (reported).
- **Unverified:** whether Postgres ships an Indonesian text-search configuration. Team content is in Indonesian and English. This was not checked through Context7 in this synthesis, as `cloud/AGENTS.md` requires for library behavior.
- **Recommendation:** no search in version one. If misses are measured later, add full-text search only, off the agent's runtime path.

### 🟡 Major M4: Scope drift is already guarded at ticket level, and playbooks miss the documents

- **Lens:** zoom-out, codebase details, comprehension.
- **Facts (reported):** `ticket_read` returns `scope` and `outOfScope` and says "Never change what outOfScope names" (`routes/mcp.ts` line 381). The backend playbook already tells the agent to read the BRD and approved PRD. The builder, ui_ux and qa playbooks do not mention documents.
- **Implication:** the cheapest fix may be text in three playbooks plus a version bump, before any schema work.

### 🟡 Major M5: No per-tool MCP telemetry, so usage cannot be measured

- **Lens:** codebase details.
- **Facts (reported):** every MCP call hits `/api/mcp` and logs method, route, status, duration and request id, but not the tool name, key or workspace. Refused tool calls return HTTP 200 and are not logged. The rate limit is 240 calls per minute per key.
- **Consequence:** nobody can answer whether the planning tools are used in production, or detect an agent calling a deleted tool.
- **Recommendation:** add one `mcp.tool` log line per call (tool, key id, workspace id, error code or ok, duration, request id) before any deletion decision.

### 🟡 Major M6: Permissions are not enforced by the tool list

- **Lens:** design, implementation readiness, codebase details, comprehension.
- **Facts:** `models/mcp.ts` lines 173-186 give every role every tool (verified). The real gate is in the service layer, and reviewers report `services/project-roles.ts` lines 25-29 map owner to PM and tech lead, and editor to PM or tech lead. PM status is per project, but `listUserDisciplines` joins every project in the workspace (reported), so a PM in any project writes across the workspace.
- **Decision needed:** a permission matrix with rows for owner, PM, tech lead, backend, frontend, mobile, qa, ui_ux and viewer, and columns for read, write, draft and publish. Each cell gets a test. Enforce in the service, for both MCP and HTTP.

### 🟡 Major M7: Draft visibility conflicts with "others read"

- **Lens:** comprehension, zoom-out, implementation readiness.
- **Facts (reported):** epic drafts are visible only to approvers (`services/epic-documents.ts` line 105). `documents_list` shows backend keys only approved documents. The brief says every member reads pages.
- **Decision needed:** may members read drafts? What does an agent read by default: published only, or drafts too?

### 🟡 Major M8: Scope ownership, workspace or project

- **Lens:** codebase details, design, comprehension, zoom-out.
- **Facts (reported):** `planning_documents.project_id` is NOT NULL. `insertPlanningDocument` attaches each document to the workspace's oldest project by `created_at` (`repositories/planning-documents.repository.ts` lines 47-48). The brief says "one workspace".
- **Decision needed:** attach pages to the workspace or a project, and say what happens to pages when a project is deleted.

### 🟡 Major M9: Tree support is undefined

- **Lens:** comprehension, implementation readiness, structural.
- **Facts:** `planning_documents` has no `parent_id`. Nothing defines cycles, depth, moves, or what happens to children on delete.

## Nits

### 🟢 Nit N1: Stale paths in the repo guides

`cloud/AGENTS.md` names `web/` and `web/AGENTS.md`. The portal is `web-new-2/`. The hypothesis already notes this. Reviewers will look in the wrong place until it is fixed.

### 🟢 Nit N2: The hypothesis mixes facts, findings and open questions

The "Facts" section includes author statements, repo conclusions ("no full-text or vector search code was found") and open questions ("context size is unknown"). Split them.

### 🟢 Nit N3: Terms are undefined

"Product context", "in scope", "relevant pages", "folder-like", and "page" versus "document" are used without definitions.

### 🟢 Nit N4: Language of content is not decided

Team content is in Indonesian and English (reported). Decide the language rule for pages and search.

### 🟢 Nit N5: Upload formats are not decided

The BRD path accepts PDF, DOCX, MD and TXT up to 10 MB (reported). Decide whether pages accept uploads.

### 🟢 Nit N6: Comments on pages would orphan

`planning_comments` accepts target `document` without a foreign key (reported). Comments on a dropped table would be orphaned.

## Contradictions and Resolutions (brainstorm)

| Contradiction | Resolution | Cost |
| --- | --- | --- |
| Delete the planning table vs keep epic documents in it | Delete by document kind, not by table. Keep spec, design and contract. Guarded migration later. | Two migrations instead of one. |
| Replace BRD and PRD vs keep their content | Reuse the existing store: add `parent_id` and a page kind (inventive catalyst). Or add a new table and migrate content (zoom-out, structural). | Reuse couples status workflow to pages. A new table is a third store. |
| Load every page vs a bounded context | Index first, then read one page with a cap. Links decide what is in scope. | Extra round trip; an agent can still skip a page not linked to it. |
| Agent writes vs PM and tech lead writes | Draft-then-publish, using `expectedVersion`. Agents read published only unless asked. | Two read paths; publish latency. |
| Search vs no new infrastructure | Links first. Full-text search only after measured misses. No vectors. | Links need upkeep by PM or tech lead. |

## Smallest Version (consensus, with the difference noted)

1. **Step 0, text only:** add `documents_read` and `epic_documents_read` to the builder, ui_ux and qa playbooks, and bump `GUIDE_VERSION`. Add the per-tool log line (M5). Measure what agents read.
2. **Step 1:** one product-context document per workspace, read at session start, with a size cap. Use the existing BRD store, or one text field on the project. No tree, no new table, no search.
3. **Step 2, only if one document is too large:** an epic-to-page link. Stories inherit through `parent_id`.
4. **Step 3, only if misses are measured:** a title filter on the list, then full-text search.
5. **Not now:** tree, vectors, agent writes, deletion of any planning table.

Difference between reviewers: zoom-out and structural prefer a new flat table in Step 1. Inventive catalyst prefers reusing `planning_documents`. The author decides.

## Missing Non-Goals

- Jira or Confluence sync or import. The author said "no sync requirement", which should be a stated non-goal.
- Vector search and any embedding provider.
- Full-text search in version one.
- Real-time co-editing, rich text, and attachments or binary content.
- Version history UI and restore. Decide whether pages keep version history at all.
- Agent writes that skip approval.
- Any change to the epic spec, design or contract approval chain, acceptance criteria, sprints or timeline.
- Removing `story_*`, `epic_*` or `ticket_*` tools.
- Cross-workspace pages, public sharing and export.
- Automatic summarization or compaction of agent context.
- Desktop app and MCP package changes, and their release order.
- Migration of existing BRD, PRD and spec content, and a retention policy.
- Page permissions beyond the workspace roles.

Missing requirements (not non-goals, but absent from the brief): a per-page size cap, a per-session context budget, a maximum number of pages per workspace, and a cursor for the list.

## Questions the Author Must Answer Before Planning

1. Which tables count as "planning tables"? Do they include spec, design and contract, `planning_items`, comments, events and participants?
2. What production data exists per document kind? Is any BRD or PRD content to be kept?
3. Does the wiki replace BRD and PRD storage, or sit beside it?
4. Are agent writes drafts that a PM or tech lead publishes, or live pages?
5. May members read drafts?
6. Is the wiki scoped to the workspace or to a project?
7. Which MCP clients are installed, and which tools do they call?
8. What is the per-session context budget, measured on a real wiki?

## Evidence Limits

- No production data was checked. No MCP client installs were checked.
- Items marked "(reported)" come from reviewers and were not re-read during synthesis.
- The Postgres full-text search claim and the Indonesian configuration question were not checked through Context7.
- No file was changed except this brief.

---

## Revised Anchored Hypothesis (v2, 2026-12-04)

Status: draft for the author. Not reviewed by Goldfishes yet. Decisions D1 to D5 are open.

**Concept.** A workspace-level product-context document that AI agents read through MCP at the start of a session, so they know the product scope taken from the BRD and PRD. The PM and the Tech Lead write it through MCP or the web portal. All members can read it.

**Version 1 scope (smallest version):**
- One product-context document per workspace, with a size cap.
- Agent playbooks (builder, ui_ux, qa) tell agents to read it, and per-tool MCP logging measures the reads.
- Storage and deletion are not decided in this version (see D1 and D2).

**Not in version 1:** page tree, epic and story links to pages, full-text or vector search, agent writes, and deletion of any planning table.

**Changes from v1:**
- Deleting the planning tables moves to a later, separate change, after D2 and D3 are answered.
- The page tree moves to a later version.
- Epic and story relevance moves to a later step, when one document is too large.

**Open decisions:**
- **D1 Storage.** Reuse the existing `planning_documents` store, add a new flat table, or add `parent_id` to the existing store.
- **D2 Deletion scope.** Which tables count as "planning tables". Candidates in the migrations: `planning_documents`, `planning_document_versions`, `planning_items`, `planning_comments`, `planning_events`, `planning_participants`.
- **D3 Production data.** What exists in production per document kind, and what must be kept.
- **D4 Agent writes.** Does an agent write a draft that a PM or Tech Lead publishes, or a live page? May members read drafts?
- **D5 Scope owner.** Is the document per workspace or per project?

## Author Answers and Decisions (2026-12-04)

- **D1 Storage (author defers to the assistant).** Proposed: a new table for workspace pages, with `parent_id` from the start. Reason: `planning_documents` is being removed (D2), and the author already asked for a parent and child tree. This overrides the flat-table preference in the v1 review and needs the author's confirmation.
- **D2 Deletion scope (proposed by the assistant, from repo evidence):**
  - Remove: `planning_documents`, `planning_document_versions`, and `planning_comments` if the only target is a document. Check this first.
  - Remove: the provenance columns on `issues` (`source_document_id`, `source_version`, `source_section`) and their foreign key to `planning_documents` (defined in `0023_agile_projects.sql`).
  - Keep: `planning_participants`. Live code uses it for story assignees and the issues filter.
  - Keep: `planning_events`. It is the audit log of MCP writes and is workspace-wide, not document-specific.
  - Already gone: `planning_items` was renamed to `planning_items_legacy` in `0024`, and that table was dropped in `0026`. No live code references it.
- **D3 Production data.** The author states that production has no planning data. The repo cannot verify this.
- **D4 Agent writes.** Agents write drafts. A PM or Tech Lead publishes them. Default assumption: members see published pages only. The author has not confirmed draft visibility for members.
- **D5 Scope owner.** Scope is the workspace. In this codebase, "workspace" is the product, for example one e-commerce app. "Project" is the management feature (epics, stories, tasks, kanban, timeline). It is not the wiki's scope.

## Open item that blocks the final hypothesis

Removing `planning_documents` also removes the spec, design, and contract approval gates on epics. The portal's epic workflow (`gateStateForDocument` and `summarizeEpicGates` in `web-new-2`) and the planning MCP tools depend on them. The author must decide whether epics keep an approval gate, and what it checks, after the change.

## Anchored Hypothesis v3 (2026-12-04, author-confirmed scope)

**Concept.** A wiki per workspace. In this codebase a workspace is one product, for example one e-commerce app. The wiki holds the product context that used to live in BRD and PRD. It is a tree of parent and child pages in a new table with `parent_id`. AI agents read it through MCP, and people read and write it in the web portal.

**Who does what.**
- Agents write drafts through MCP. A PM or Tech Lead publishes them.
- PM and Tech Lead can write in the portal, publish drafts, and manage the tree.
- Other members read published pages only.

**Epics and stories.** An epic or story can link to wiki pages. When an agent works on a story, it loads the linked pages, within a per-page size cap and a per-session budget. Without a link, the agent reads only the workspace's top-level product page.

**Scope of this change.**
- Add the wiki tables, server routes, MCP tools, and portal views.
- Remove BRD and PRD: their kinds in `planning_documents`, their MCP tools, and their portal views.
- Remove the epic approval gate from the Projects flow. Epics work like Jira: no approval step.
- Do not touch `spec`, `design`, and `contract` data or code in this change. The author deferred them.
- Keep `planning_participants` and `planning_events`.

**Not in this change.** Vector search, full-text search (add only if measured misses justify it), Jira sync, agent publishing without approval, page version history UI, rich text, attachments, cross-workspace pages, and summarization of context.

**Measurement first.** Log each MCP read of wiki pages per tool and per session before any search work.

**Points for reviewers to test.**
- Removing the epic gate while `spec`, `design`, and `contract` remain creates an inconsistent state. Is this acceptable until the deferred change?
- The mechanism for linking epics and stories to pages is a new surface. Is it the smallest version that stops scope drift?
- Does BRD and PRD removal alone leave `planning_documents` in a usable state?
