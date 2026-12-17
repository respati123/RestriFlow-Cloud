# Concepts Brief: Workspace Wiki for Agent Context (v3 review)

**Mode:** BRAINSTORM
**FeatureConcept:** AnchoredFeatureHypothesis v3. A wiki per workspace, a tree of parent and child pages, read by AI agents through MCP and edited in the web portal. Removes BRD and PRD and the epic approval gate.
**Date:** 2026-12-04
**Repo root reviewed:** `/home/respati/Projects/my-github-repo/RestriFlow/cloud` (paths below are relative to this root unless absolute). The portal is `web-new-2/`.
**Previous round:** `/home/respati/Projects/my-github-repo/RestriFlow/cloud/concepts_brief.round1.md`

## Overview

**Verdict: not ready to plan.** Five blockers remain. The main problem is that v3 bundles four separate changes into one scope: a new wiki store with a tree and links, removal of the BRD and PRD kinds, removal of an "epic approval gate" that the spec, design and contract code depends on, and new portal views. Each has different data, client and rollback risks.

The reviewers agree on the smallest version that serves the core job ("agent stays in scope"):

1. Logging and playbook text first, with no schema change. Log one line per MCP tool call, and tell builder, ui_ux and qa agents to read product context.
2. One product-context page per workspace, size-capped, read at session start. Storage is the author's choice (see Key Decisions).
3. Only then the BRD and PRD removal, staged so that installed clients and existing rows are handled first.
4. The epic gate change as its own change, after the author names which check is meant.

Tree, epic and story links, search, and portal tree editing wait until measurement shows a need.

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

## Facts Checked Directly in This Synthesis

These were read in the repo during synthesis. Everything else in this brief marked "(reported)" comes from reviewers and was not re-read here.

- `server/migrations/0030_epic_feature_documents.sql` lines 28-31: the `planning_documents` kind CHECK is `('brd','prd','spec','design','contract')`. A second CHECK ties spec, design and contract to `epic_id`. Lines 33-34: one live document per epic per kind.
- `server/src/services/planning.ts` lines 274-275: `createPlanningItem` requires `document.kind === 'prd'`, status `approved`, and not `sourceOutdated`.
- `server/src/services/planning.ts` lines 396-402: `publishPlanningEpic` requires the epic's source document to be approved and current.
- `server/src/services/planning.ts` line 184: a BRD written through MCP starts as `draft`. A BRD written in the portal (no `via`) starts as `approved`.
- `server/src/app.ts` lines 17-24: the request log records status, duration and request id. No tool name.
- `server/src/models/mcp.ts` lines 173-186: `defaultToolsFor` and `toolsForRoles` return every MCP tool, marked "Temporary". The per-role lists are not applied.
- `server/src/services/mcp-guides.ts` line 5: `GUIDE_VERSION = '2026-12-01.1'`.
- A case-insensitive search of `web-new-2/src` for `brd` or `prd` matches only `web-new-2/src/features/portal/utils/mcp-catalog.test.ts`. No BRD or PRD portal view was found.

## Analysis

### Round-one blockers

| Round-one item | Status now | Evidence |
| --- | --- | --- |
| **B1** Planning tables are not one decision | **Changed, still open.** v3 decides by kind: BRD and PRD go; spec, design, contract, `planning_participants` and `planning_events` stay. Three items are still undecided: `planning_document_versions`, document comments (deleted by hand at `server/src/repositories/planning-documents.repository.ts` lines 79-81, reported), and the `issues` provenance columns (the author's D2 listed them for removal; v3 is silent). Removing the epic gate also reopens the question, because the gate reads spec, design and contract (Blocker 1). | `0030` lines 28-31 (checked); v2 D2 in round-one brief (reported). |
| **B2** BRD and PRD removal breaks installed clients and loses provenance | **Open.** v3 removes tools, kinds and views in one change. No staged deprecation, no `GUIDE_VERSION` plan, no decision on `issues.source_document_id`. | `GUIDE_VERSION` line 5 (checked). `cloud/AGENTS.md` "Changes across repos" requires server first with old behavior kept (reported as cited by the author's brief). |
| **B3** Agent context loading has no bound; the list truncates silently | **Open.** v3 names a per-page cap and a per-session budget but sets no values, no index, no cursor, and no truncation flag. The silent 100-row list stays. | `LIMIT 100` at `planning-documents.repository.ts` line 29 (reported). |
| **B4** Agent writes conflict with the approval rule | **Resolved in policy, open in mechanism.** The v3 rule (agents write drafts, a PM or tech lead publishes) matches existing code. Still open: where a draft lives beside a published page, the `expectedVersion` check, and whether members see drafts. Tool lists do not enforce any of it (Major 4). | `planning.ts` line 184 (checked). Draft visibility for epics at `epic-documents.ts` line 105 (reported). |

### Blockers

**Blocker 1. "The epic approval gate" names three different checks, and v3 bans changes to one of them.**
- *Lens:* all seven reviewers, most strongly design, comprehension, implementation readiness and structural.
- *Affected scope:* (a) the API approval chain: `server/src/services/epic-documents.ts` lines 142-143 and 212-218, `server/src/models/epic-document.ts` lines 19 and 61-68, `server/src/services/acceptance-criteria.ts` lines 75-77, `server/src/services/tickets.ts` lines 45-48 (reported). (b) the publish check: `server/src/services/planning.ts` lines 396-402 (checked), which requires an approved PRD source. (c) the portal summary: `web-new-2/src/features/portal/utils/epic-workflow.utils.ts` lines 43-117 (reported), read by `project-specs.view.tsx` and `epic-context-rail.view.tsx` (reported).
- *Discrepancy:* v3 says "do not touch spec, design and contract code" and also "remove the epic approval gate". Check (a) is the spec, design and contract approval chain. Removing only the portal summary (c) leaves the API refusing design and contract actions with 409 errors that the UI no longer explains. Removing (a) edits the code v3 excludes. Check (b) is the only one that depends on BRD or PRD, so it is the only one the BRD and PRD removal can touch.
- *Rationale and recommendation:* the author names which check is meant. The consistent option is to remove (b) and its portal wording, and keep (a) and (c) until the deferred spec, design and contract change. Stop describing spec, design and contract as untouched if (a) changes.

**Blocker 2. Narrowing the kind CHECK fails while BRD or PRD rows exist, and rollback runs old code against the new CHECK.**
- *Lens:* codebase details, implementation readiness, structural, inventive catalyst.
- *Affected scope:* `0030` lines 28-29 (checked). Existing rows: `planning_document_versions` cascades from the document (`0008` line 17, reported). Service delete refuses documents with dependents (`PLANNING_DOCUMENT_IN_USE`, reported).
- *Discrepancy:* the new CHECK must come after any `brd` or `prd` row is removed or moved, or the migration fails (Postgres validates existing rows on `ADD CONSTRAINT CHECK` unless `NOT VALID` is used; reported, not checked against Postgres docs in this synthesis). Deleting those rows bypasses the service's dependent check. `cloud/AGENTS.md` rollback is an older tag, which runs old code against a new CHECK.
- *Recommendation:* stop writes first, keep the reads, then a guarded data migration that raises a named error with row counts (not a divide-by-zero, see `0026_drop_legacy_planning_tables.sql` lines 5-10, reported), then the CHECK change in a later release. Back up before any production migration. Production has no planning data according to the author; the repo cannot verify it, so run read-only counts by kind and status first.

**Blocker 3. Provenance is lost silently, and new epics and stories have no source once the PRD kind goes.**
- *Lens:* codebase details, implementation readiness, comprehension, inventive catalyst.
- *Affected scope:* `planning_draft_item` requires `sourceDocumentId` and `sourceSection` (`server/src/routes/mcp.ts` lines 216-221, reported). `createPlanningItem` requires an approved PRD (`planning.ts` lines 274-275, checked). `issues.source_document_id` is `ON DELETE SET NULL` (`0023` line 106, reported). `source_version` and `source_section` stay behind as dangling values (`0024` lines 72-80, reported). The `issue_draft` path has optional provenance (`services/issues.ts`, reported).
- *Discrepancy:* v3 does not say what provenance replaces the PRD for new epics and stories, or what happens to historic rows. After the SET NULL, staleness checks (`sourceOutdated`) return no value, not `false`.
- *Recommendation:* decide before the change: new epics and stories carry no source document (and the playbook says so), or they carry a text snapshot, or a wiki page id. For historic rows, either keep the three columns as plain values with a documented meaning, or copy the title and version into the issue as text before any drop.

**Blocker 4. Installed agents and desktop clients break, and v3 has no staged order.**
- *Lens:* codebase details, zoom-out, implementation readiness, structural, design.
- *Affected scope:* `server/src/routes/mcp.ts` lines 205-215 (`documents_list`, `documents_read`, `planning_upload_brd`, `planning_draft_prd`, reported). The `planning-document` resource at lines 924-937 (reported). The backend playbook names the BRD and PRD tools (`mcp-guides.ts` line 300, reported). Agents cache the guide for 12 hours (reported, `mcp-access.ts` line 46, freshness constant not re-read).
- *Discrepancy:* v3 removes these in one change. `cloud/AGENTS.md` requires server first, old behavior kept for installed clients, then deploy, check production, then the client. The installed base is unknown (no client code in this repo).
- *Recommendation:* (1) keep the reads, and refuse writes with a named error code that has both Indonesian and English messages (`server/AGENTS.md` rule, reported); (2) bump `GUIDE_VERSION` (checked: currently `2026-12-01.1`); (3) remove the tools and resource only after the per-tool log (Blocker 5) shows zero calls over an agreed window.

**Blocker 5. There is no bound on agent reads, and no measurement that can show whether the bound works.**
- *Lens:* all seven reviewers.
- *Affected scope:* `planning-documents.repository.ts` line 29 (`LIMIT 100`, reported). `server/src/services/planning.ts` line 171 (500,000-character cap, reported). `server/src/models/epic-document.ts` line 24 (20,000 characters per section, reported). `planning.ts` lines 149-152 (a read returns full content and all versions, reported). `server/src/app.ts` lines 17-24 (checked: no tool name in the log).
- *Discrepancy:* v3 names "a per-page size cap and a per-session budget" and "measure each MCP read per tool and per session". None of these has a value, an enforcement point, an index step, a list cursor, or a defined session. The request log has no tool name, and no session identifier was found (not exhaustively checked). A single upload can be about 125,000 tokens and one epic spec about 220,000 characters (round-one estimates at four characters per token, not measured).
- *Recommendation:* first, one `mcp.tool` log line in the MCP tool dispatch, with tool name, key id, workspace id, result code, response size and request id, logged for refusals too. Then set the budget from a measured wiki. The read tool returns one page, capped, with an explicit `truncated` flag and a cursor. Never a silent cut.

### Majors

**Major 1. The tree and the top-level page are undefined.** `parent_id` with no rules: cycles, maximum depth, moves, sibling order, and what happens to children on delete (CASCADE removes a subtree silently and, through links, drops scope). "Top-level product page" implies one root per workspace, which v3 does not enforce. The existing `issues` tree uses CASCADE (`0023` line 90, reported). Recommendation: defer the tree. If it ships, add an ancestor check on move, a depth cap, a partial unique index for the root, and RESTRICT on delete for pages with children.

**Major 2. Epic and story links: in scope or not, and undefined if in.** The concept says links exist. The "Scope of this change" list does not mention them. If they ship: cardinality (one page to many epics?), who writes links (PM, tech lead or agent?), delete rule, and workspace check (issue to workspace runs through `projects`, `0023` line 87, reported). `issues.source_document_id` holds one value and cannot carry several links. A link table following the `story_contracts` pattern (`stories.repository.ts`, reported) is the cheapest form. Stories can inherit through `issues.parent_id` in a query, not stored rows. Recommendation: defer links until measurement shows agents loading the wrong context. The in-scope guard already exists at ticket level: `ticket_read` returns `outOfScope` and says "Never change what outOfScope names" (`routes/mcp.ts` line 381, reported).

**Major 3. Draft and publish storage, visibility and wording are undefined.** A single row cannot hold both a draft and a published version. An agent draft written over a published row leaks to readers. Options: a published-version pointer plus a draft revision row, using the existing compare-and-set (`planning-documents.repository.ts` lines 58-62, reported). Member visibility: epic drafts are visible only to approvers and creators (`epic-documents.ts` line 105, reported), and backend keys see approved documents only (`mcp.ts` line 206, reported). v3 says members read published pages only. Also, "publish" already means putting an epic on the board (`planning.ts` lines 396-408, checked), so the wiki's publish needs a different word or an explicit statement that the two are distinct.

**Major 4. Permissions are not enforced by the tool lists.** `server/src/models/mcp.ts` lines 173-186 (checked) give every role every tool. The real gate is in the service layer. Reviewers report that `services/project-roles.ts` maps owner to PM and tech lead, and that PM status is per project while `listUserDisciplines` joins every project in the workspace (reported). Recommendation: a matrix of role against read published, read draft, write draft, publish and manage tree, with a test per cell, enforced in the service for both MCP and HTTP.

**Major 5. Owner: workspace or project.** v3 says the wiki belongs to the workspace. In code, `planning_documents.project_id` is NOT NULL and cascades from the project (`0024` lines 151-153, reported), and inserts attach to the oldest project (`planning-documents.repository.ts` lines 47-48, reported). Deleting a project would delete its pages. `projects.product_goal` (up to 2000 characters, `0023` line 8, reported) is already returned by `project_read` (`routes/mcp.ts` line 496, reported): an existing product-context field at project level. Decision needed before storage.

**Major 6. The wiki duplicates existing stores.** `planning_documents` already has versions, status, comments, uploads and an MCP resource. `projects.product_goal` and the epic chain already carry product context. A new table is a third store next to these (reported by four reviewers). Recommendation: use the smallest existing home for step 1 (see Alternatives), and decide once, not per feature.

**Major 7. There are no BRD or PRD portal views to remove.** The case-insensitive search of `web-new-2/src` (checked above) finds no BRD or PRD view. The epic views that exist (`project-specs.view.tsx`, `epic-documents.view.tsx`, reported) are epic-only. `cloud/AGENTS.md` names `web/`, which does not hold the portal (author fact). The portal work for the wiki is new, not a removal. Recommendation: name the server routes to remove (`server/src/routes/planning.ts` lines 17-48, reported) and budget the wiki UI as new work.

**Major 8. The removal list is incomplete.** Reviewers report these items missing from v3: the `planning-document` MCP resource (`routes/mcp.ts` lines 924-937); `planning_list` (`routes/mcp.ts` line 207); the older BRD and PRD playbook sections (`mcp-guides.ts` lines 105-125, reported); the tool catalog entries (`server/src/services/mcp-tool-catalog.ts` lines 52-61, reported); the planning-audience kind branch (`server/src/services/planning-audience.ts` lines 60-64, reported); event-routing maps (`server/src/services/events.ts` lines 38-45, reported); document comments (Blocker 2); and about 15 tests and fixtures (`routes/planning-document-removal.test.ts`, `routes/mcp.test.ts`, `routes/mcp-keys.test.ts`, `routes/mcp-standard.test.ts`, `legacy-tables-drop.test.ts`, `epic-feature-schema.test.ts`, `services/mcp-guides.test.ts`, and others, reported). Recommendation: list each file with its new expected result before planning.

**Major 9. The change bundles four topics.** Wiki storage and routes, BRD and PRD removal, the epic gate change, and the portal views would be one pull request. `cloud/AGENTS.md` says one topic per pull request and server-first order across repos. Recommendation: split as in Key Decisions.

**Major 10. The playbook already gives part of the answer, and it drifts.** The backend playbook already tells agents to read the BRD and the approved PRD (`mcp-guides.ts` line 300, reported). The builder, ui_ux and qa playbooks do not mention documents (reported). The backend text at line 306 says `documents_list` shows confirmed BRDs and approved PRDs, which conflicts with `routes/mcp.ts` line 205 and `models/mcp.ts` line 152 (reported). Recommendation: fix this drift and add product-context reads to the three missing playbooks, with a `GUIDE_VERSION` bump. This is the cheapest step and needs no schema.

**Major 11. New wiki routes need entries in three maps, or events drop silently.** `server/src/router.ts` lines 135-137 skip broadcast when the target is null (reported). The audience map is `planning-audience.ts` lines 23-36 and the event map is `events.ts` lines 38-45 (reported). The `planning_comments` target CHECK (`0024` lines 172-173, reported) excludes wiki pages. Recommendation: add each wiki route to these maps, with one test per route.

**Major 12. Existing readers of `planning_documents` keep the table alive.** `issues.repository.ts` line 5 and `releases.repository.ts` line 11 LEFT JOIN `planning_documents` on issue reads (reported), and `planning-audience.repository.ts` line 15 reads it (reported). So the table stays, and only the kinds go. Dropping the table is not in scope. Recommendation: state this in v3.

### Nits

**Nit 1.** The name `planning_documents` will not match its contents once BRD and PRD go. Decide whether to rename it in the removal change, or leave it and say so.

**Nit 2.** `parent_id` already means three different things: `issues.parent_id` (story to epic, `0023` line 90, reported), `planning_comments.parent_id` and `planning_items.parent_id` (`0008`, reported). A new `parent_id` on pages needs a clear note or a different name.

**Nit 3.** Undefined terms, used without definition in v3: "product context", "in scope", "relevant pages", "top-level product page", "page" versus "document" (BRD and PRD are documents; the wiki is pages), and "publish".

**Nit 4.** "Epics work like Jira" is vague. Replace it with the concrete rule that changes (for example, "Projects publish no longer requires a PRD source").

**Nit 5.** Stale comments at `server/src/models/mcp.ts` lines 173 and 182 say "Temporary" (checked). Fix or remove them with the permission work.

**Nit 6.** `web-new-2/src/features/portal/utils/mcp-catalog.test.ts` uses `prd` as a fixture value (checked). It will need updating with the kind change.

**Nit 7.** Content language (Indonesian and English) and upload formats (PDF, DOCX, MD, TXT up to 10 MB, round-one, reported) are undecided.

**Nit 8.** Stale path in `cloud/AGENTS.md` (`web/` instead of `web-new-2/`). Reviewers and agents will look in the wrong place.

### Answers to the five test points

**1. Removing the epic gate while spec, design and contract remain.** Inconsistent as written. The API still refuses design and contract actions until the spec is approved (Blocker 1a), and the portal would stop explaining why. It is acceptable only if the gate removed is check (b), the publish check that depends on the PRD, and check (a) stays until the deferred change. Otherwise the change reaches code v3 excludes.

**2. Epic and story page links: smallest surface, or wait?** Wait. One product page read at session start, with a cap, solves "agent stays in scope" for v1. Links add a table, cardinality, write authority, delete rules and staleness, and the ticket-level `outOfScope` already gives a guard. Links come only after measurement shows agents loading the wrong context.

**3. Does removing only BRD and PRD leave `planning_documents` usable?** For spec, design and contract, yes. Their provenance runs within the epic chain (`epic-document.ts` line 19, reported), not to BRD or PRD. But existing BRD and PRD rows block the new CHECK (Blocker 2), provenance on issues goes dangling (Blocker 3), and new epics and stories have no source (Blocker 3). The table stays for the joins in Major 12. Usable after those three are handled, not before.

**4. Does the design cover how agents read the wiki, and how it is measured?** No. v3 names a cap and a budget but sets no values, no index, no cursor, no truncation flag, and no session definition. The per-tool log does not exist (Blocker 5). Measurement is named, not designed.

**5. Scope creep.** Yes. Tree, links, a new store, a publish flow for pages, portal tree editing, the epic gate and the BRD and PRD removal together exceed the smallest version. The smallest version is the playbook text, the per-tool log, and one capped product page.

## Goals vs Non-Goals

**Goals (for the first change set):**
- Agents read a capped product-context page at session start, so they stay in scope with the BRD and PRD gone.
- Each MCP tool call is logged per tool, so usage can be measured before any removal.
- Installed clients keep working during the transition.
- Agent writes are drafts, and a PM or tech lead publishes them.

**Non-goals (stated in v3, plus reviewer additions):**
- Vector search, embeddings, and an embedding provider. No pgvector in the current image (`postgres:17-alpine`, checked in the author's facts).
- Full-text search in version one. Add only if measured misses justify it, and off the agent's runtime path.
- Jira sync or import. The Projects feature has no integration, and the author does not use Jira.
- Agent publishing without approval.
- Page version history UI, rich text, attachments, real-time co-editing, public sharing, export.
- Cross-workspace pages.
- Summarization or compaction of agent context.
- Any change to the spec, design or contract data or code, unless the deferred change says so.
- Dropping `planning_documents`, `planning_participants` or `planning_events`.
- Removing `story_*`, `epic_*` or `ticket_*` tools.
- Tree, links, and tree editing in version one (deferred, see Key Decisions).

## Alternatives Weighed

| Option | What it is | Cost | Verdict |
| --- | --- | --- | --- |
| A. v3 as written | New `wiki` table with `parent_id`, links, portal tree UI, MCP tools, and BRD and PRD and epic-gate removal in one change | Largest. Four topics, new store, tree rules, link rules, staged removal not planned | Not ready |
| B. Reuse `planning_documents` with a page kind and `parent_id` | Inventive catalyst's option | Couples the status workflow (draft, review, approved) to pages; `project_id` ownership and cascade stay | Possible later, not step 1 |
| C. New flat table, no tree | Zoom-out and structural's option | Third store next to `planning_documents`; table needs a migration plan for BRD and PRD content | Possible after step 1 measures a need |
| D. One product-context text, read with a cap, plus playbook text and a per-tool log | Consensus smallest version | `projects.product_goal` is 2000 characters (reported); may be too small, and is per project, not workspace | **Recommended for step 1** |
| E. Full-text or vector search now | Discovery across pages | No measured misses; no search code; Indonesian text-search configuration unchecked (no Context7 in this session) | Rejected until measured |

## Key Decisions and Staging

These are recommendations. The author decides (questions below). The order follows `cloud/AGENTS.md`: server first, keep old behavior, deploy, check production, then the client.

**Stage 0. Measure and fix the text (no schema).**
- Add the per-tool `mcp.tool` log line (Blocker 5).
- Add product-context reads to the builder, ui_ux and qa playbooks, fix the backend playbook drift (Major 10), and bump `GUIDE_VERSION`.
- Measure for a window the author sets.

**Stage 1. One product-context page per workspace (storage decided by the author).**
- One read tool, capped, with a `truncated` flag and a cursor (Blocker 5).
- No tree, no links, no search.
- Owner and delete rule stated (Major 5).

**Stage 2. Stop BRD and PRD writes, keep the reads.**
- Refuse writes with a named error code in both languages. Keep reads.
- Decide provenance for new and historic epics and stories (Blocker 3).
- Bump `GUIDE_VERSION`.

**Stage 3. Guarded removal, after zero-call telemetry.**
- Guarded data migration that refuses while rows remain, with named errors (Blocker 2). Backup first.
- Narrow the kind CHECK. Remove document comments in code.
- Remove tools, the resource, catalog entries, playbook sections and the listed tests (Major 8).

**Stage 4. The epic publish-check change (separate change).**
- Name which check is removed (Blocker 1). Remove the publish check (b) and its portal wording, server first, then the portal.
- Spec, design and contract approval (a) and the summary (c) stay until the deferred change.

**Stage 5. Only if measured.** Links (Major 2), a tree (Major 1), then full-text search.

**Not now:** vectors, agent direct publishing, and any drop of `planning_documents`, `planning_participants` or `planning_events`.

## Questions the Author Must Answer Before Planning

1. **Which epic gate is removed?** (a) the spec, design and contract approval chain, (b) the publish check that requires an approved PRD source, or (c) the portal summary? The brief recommends (b) and (c), with (a) kept for the deferred change. Confirm.
2. **What is the provenance for new epics and stories once PRDs are gone?** No source, a text snapshot, or a wiki page id? And what happens to the existing `source_document_id`, `source_version` and `source_section` on issues?
3. **Production data.** The author says there is no planning data. May we run read-only counts by document kind, status and `epic_id IS NULL`, and `planning_events` by action over 90 days, before any migration?
4. **Storage for step 1.** A new wiki table (v3), a page kind in `planning_documents` (inventive catalyst), a flat table (zoom-out, structural), or one product-context text on the project (`projects.product_goal`, consensus smallest)?
5. **Owner.** Is the wiki per workspace (v3) or per project (where the code attaches documents)? What happens to pages when a project is deleted?
6. **Draft visibility.** May members read drafts? Do agents read published pages only by default?
7. **Publish.** Is publishing a page the same as publishing an epic, or a separate action? Who may publish (PM only, or PM and tech lead)?
8. **Budget and cap.** What per-page cap, per-session budget and truncation behavior do you want? Set from a measured wiki, or fixed now?
9. **Links.** Are epic and story links in version one, or deferred until measurement shows a need?
10. **Installed clients.** Which MCP clients and desktop app versions are installed, and which tools do they call? (The repo cannot show this.)
11. **Stage order.** Do you accept Stage 0 (logging and playbook text) before any schema change, and the BRD and PRD removal as a separate, later change?

## Round-one blocker status (summary)

- **B1 (planning tables):** changed, still open. Kind decision made; versions, comments and provenance columns undecided; the epic gate removal reopens it (Blocker 1).
- **B2 (installed clients and provenance):** open. No staging in v3.
- **B3 (unbounded context):** open. Cap and budget named, not set.
- **B4 (agent writes vs approval):** resolved in policy (draft, then publish). Mechanism and visibility open.

No round-one blocker is fully resolved.

## Evidence Limits

- No production data was checked. No MCP client installs were checked.
- Items marked "(reported)" come from reviewers and were not re-read in this synthesis, except where noted.
- The Postgres `ADD CONSTRAINT CHECK` validation behavior and the Indonesian text-search configuration were not checked against documentation (no Context7 tool in this session).
- The MCP session identifier was not found in an exhaustive search.
- Round-one token estimates (125,000 tokens per upload, 220,000 characters per spec) were not measured.
- No file was changed except this brief.
