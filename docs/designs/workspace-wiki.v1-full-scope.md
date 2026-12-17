# Workspace Wiki for Agent Context

*   **Author:** Respati Tri Susetyo
*   **Status:** Proposed
*   **Date:** 2026-12-04

--------------------------------------------------------------------------------

## Overview

The cloud app (`cloud/`) stores the work of a team. A workspace is one product, for example one e-commerce app. Inside a workspace, the Projects feature holds epics, stories, tasks, and subtasks. It mirrors the structure of Jira, but it has no integration with Jira.

This change adds a product-context page to the workspace. In the storage design, each page belongs to a project inside the workspace (see Decision 1 outcome, "Owner"). AI agents read this page through MCP at the start of a session, so they know what the product is and what is out of scope. The Product Manager (PM) and the Tech Lead write and publish the page, in the web portal or through MCP. Other members read the published page.

This document covers the first change set only. It adds the page, measures how agents read it, and stops new writes of the old BRD and PRD planning documents. Existing BRD and PRD rows stay in the database and stay readable (author decision, 2026-12-04). No table or code that holds them is removed in this document.

## The Problem

Agents now work on the product through MCP. They create and change epics, stories, and tasks without a person checking each step. The rules that define the product's scope live in BRD and PRD documents. Those documents are stored as planning documents, and the team does not use them in production.

Nothing tells an agent to read the product scope before it creates or changes work. The agent playbooks for the builder, ui_ux, and qa roles do not name the BRD or PRD tools. A story can therefore be written against a feature that the product does not plan to build, and no step in the flow stops it.

The current planning documents also carry a Jira-like approval flow that the team does not use. Keeping them adds code and data that every agent tool has to handle, with no measured benefit.

## Goals

1.  An agent that works through MCP reads the workspace's product-context page at the start of its session.
2.  The product-context page is capped in size, and each read reports whether the content was cut. Nothing is cut silently.
3.  The PM and the Tech Lead can create and update the page in the web portal and through MCP. An agent can only create a draft. A PM or Tech Lead publishes it.
4.  Every MCP tool call is logged with its tool name, so the team can see which tools agents use before any removal happens.
5.  Installed clients keep working during the change. The server changes first, and the desktop app and MCP package change after.

## Non-Goals

1.  A page tree, and links from epics or stories to pages. These come later, only if measurement shows agents need them.
2.  Search of any kind, full-text or vector. The production database image (`postgres:17-alpine`) does not include pgvector, and the server has no search code.
3.  Deleting BRD and PRD rows, or removing the read path for them. The author decided to keep existing rows readable. New BRD and PRD writes stop.
4.  Removing or changing spec, design, and contract data or code. The author deferred them.
5.  The epic approval gate. The author has not yet named which check is meant, so this document does not change it.
6.  Jira sync or import.
7.  Agents that publish a page without a PM or Tech Lead approving it.
8.  Page version history, rich text, attachments, real-time co-editing, public sharing, export, and pages that span more than one workspace.
9.  Summarizing or compressing context before the agent receives it.

## Open Questions

Decided on 2026-12-04 and recorded in the Technical Plan: storage (Option 2), provenance (Option 1), owner (project), read scope (every project in the workspace), tree in the first change set, tree delete (`CASCADE`), tree depth (5 levels), and existing BRD and PRD rows (kept and readable).

Still open:

*   **Size cap and per-session budget.** The values come from measurement of a real workspace page, not from an estimate. The number is set after Stage 0 measures actual reads.
*   **Draft visibility.** The working assumption is that members see published pages only. The author has not confirmed this.
*   **Epic approval gate.** The author said epics work like Jira. Which check is removed in Stage 4 (publish check (b), portal summary (c)) is an assumption from the review. The author has not confirmed it.
*   **Stage 0 measurement window.** The length of the window before Stage 3 is set by the author.

## Technical Plan (Architecture)

Status: Decision 1 (Option 2) and Decision 2 (Option 1) are made by the author on 2026-12-04.

### Decision 1: Where the product-context page is stored (chosen: Option 2)

Each option below stores the page, supports one read tool that returns a capped page with a `truncated` flag, and supports draft and publish by a PM or Tech Lead. None of them changes the spec, design, or contract data.

**Option 1. New table for workspace pages, with `parent_id`.**
*   **Mechanism:** a new table holds one row per page: workspace, parent page, title, body, status (draft or published), author, and update time. The server adds routes and MCP tools for it.
*   **Trade-offs:** the page model is separate from the planning documents, so it does not depend on their status flow. The tree works from the first version. The table is new, so there is no migration of existing rows. The cost is a third document store beside `planning_documents` until that store is removed. Any feature that needs version history, comments, or approval must be built again for pages.
*   **Fails when:** the team later wants pages to share the version, comment, or approval features of planning documents. Then the same features exist twice.

**Option 2. Reuse `planning_documents` with a new kind and a `parent_id`.**
*   **Mechanism:** add a `product_context` kind to `planning_documents`. Pages use the existing version table (`planning_document_versions`) and the existing status workflow. A `parent_id` column adds the tree.
*   **Trade-offs:** version history and comments already exist for these rows. The cost is that the page lifecycle follows a status workflow built for BRD and PRD documents. The planning-document store is also the store that the later stage removes (see Decision 2 in the Overview). Keeping pages in it means the removal must leave this kind in place.
*   **Fails when:** the planning-document store is removed in the later stage without this kind moved out first. It also fails when the status workflow changes for BRD and PRD and the pages change with it.

**Option 3. One text field on each project (`projects.product_goal`).**
*   **Mechanism:** the field already exists. It is a text column with a limit of 2,000 characters, and it belongs to a project. The agent reads the field for the project it works on. No new table and no tree.
*   **Trade-offs:** this is the smallest change. It needs no migration, and the server only has to expose the field through the read tool. The cost is that the field belongs to one project, but a workspace holds several projects, so the context of the product must be copied or chosen per project. The 2,000-character limit is small for a product scope that the BRD and PRD used to hold.
*   **Fails when:** the product context does not fit in 2,000 characters, or when the context needs sections, a tree, or per-page permissions.

### Decision 2: Provenance for new epics and stories

Status: Option 1 is chosen by the author on 2026-12-04.

Today, a new epic or story must name the approved PRD it came from (`createPlanningItem` in `server/src/services/planning.ts` requires an approved PRD, and `planning_draft_item` requires `sourceDocumentId` and `sourceSection`). When the PRD kind is removed, that source no longer exists. In every option below, existing rows keep their current `source_document_id`, `source_version`, and `source_section` values unchanged. Nothing is deleted or rewritten.

**Option 1. No source for new epics and stories (chosen).**
*   **Mechanism:** the create path stops requiring a source document and section. The playbook tells agents that new items carry no source. The provenance columns stay in the table for existing rows only.
*   **Trade-offs:** the smallest change. Nothing new is stored, and no copy of the product text can go stale. The cost is that a story cannot be traced back to the product context after it is created.
*   **Fails when:** the team needs to find, months later, which product statement a story came from.

**Option 2. A text snapshot stored with each new epic and story.**
*   **Mechanism:** a new text column holds a capped quote of the product-context text that the agent or person used when creating the item, together with the page id as plain text. No foreign key.
*   **Trade-offs:** the trace survives page edits and page deletes. The cost is duplicated text, a size cap to set, and a copy that becomes outdated when the page changes, with no warning.
*   **Fails when:** the page is edited and the quote no longer matches it, and nobody sees the mismatch. It also fails when the quote is too short to carry the reason.

**Option 3. A live link from each new epic and story to one wiki page.**
*   **Mechanism:** a new column holds the id of a `product_context` page in `planning_documents`, with a foreign key and `ON DELETE SET NULL`.
*   **Trade-offs:** the link is live, and the page stays the single source of the text. The cost is that one item can point to one page only, and deleting a page sets the link to NULL without leaving a record. This is the same silent loss that the current `source_document_id` has.
*   **Fails when:** a story needs two pages, or when a page is deleted and the link is lost without a trace.

### Decision 1 outcome: consequences of Option 2

*   **The brief recommended Option 3** (`projects.product_goal`) for the first step. The author chose Option 2 on 2026-12-04 and kept that choice after the conflict was shown.

*   **The `planning_documents` table stays.** It holds the spec, design, and contract documents, which the author deferred. Pages live in it as a new kind. The earlier plan to drop the planning tables is therefore postponed until spec, design, and contract move out. Only the BRD and PRD kinds are removed in this change set, once the reads are confirmed.
*   **The kind CHECK adds `product_context`.** This widens the check, so old code that never writes this kind keeps working during rollback.
*   **`parent_id` is added to `planning_documents`.** The tree rules apply only to the new kind. Existing spec, design, and contract rows keep `parent_id` as NULL.
*   **The status workflow needs a mapping.** The existing statuses are used for pages. The mapping of "published" to an existing status must be stated before implementation. Draft visibility follows the status: members see only the published status.
*   **Existing list queries must exclude the new kind.** The current list queries filter on `epic_id IS NULL`, so pages would appear in the BRD and PRD listings unless the kind is filtered out. The implementation must check every list and read query.
*   **Owner: project (author decision, 2026-12-04).** Pages are stored with the project that owns them, as `planning_documents` already does. Deleting a project deletes its pages. This cost is stated here so the author can see it in the record. The server does not block the delete.
*   **Tree in the first change set (author decision, 2026-12-04).** Pages can sit under other pages and be moved in the tree. The tree rules are:
    *   A move that would make a page its own ancestor is refused with a named error. Decided here.
    *   The maximum depth is 5 levels (author decision, 2026-12-04). The server refuses a move that would go deeper.
    *   Deleting a page deletes its whole subtree (`CASCADE`, author decision, 2026-12-04). The author accepted that one delete can remove a branch of pages. The portal should show the number of pages that a delete removes before it runs. That confirmation step is added to the portal view in Detailed Implementation.
*   **Version history and comments are reused.** `planning_document_versions` stores each saved version. Comments on pages use `planning_comments` with the document target.

### Decision 2 outcome: consequences of Option 1

*   **The create path stops requiring a source.** `createPlanningItem` no longer checks for an approved PRD, and `planning_draft_item` no longer requires `sourceDocumentId` or `sourceSection`.
*   **Existing clients keep working.** Clients that still send the source fields are accepted during the transition. The server ignores the values for new items. This keeps the rule from the Overview: installed clients keep working first, and the client changes come later.
*   **Existing rows are not changed.** Epics and stories created from a PRD keep their `source_document_id`, `source_version`, and `source_section`. Their staleness value (`sourceOutdated`) returns NULL once a source is deleted. The UI must treat NULL as "no source", not as "current".
*   **The playbook says new items carry no source.** The agent playbooks are updated in the same stage as the server change.


--------------------------------------------------------------------------------

## Alternatives Considered

The options below were weighed and not chosen. The author has not stated a reason for each choice. Where no reason was given, the trade-off is stated in its place, and the author should confirm or replace it.

### Alternative A: Full wiki in a new table, with links, a portal tree, and BRD, PRD, and epic-gate removal in one change

*   **Pros:** one change delivers the full feature, including links and the tree.
*   **Cons:** it bundles four separate changes with different data, client, and rollback risks. It would remove approval code that the deferred spec, design, and contract work still uses. Installed clients would break without a staged order.
*   **Reason for Rejection:** superseded. The author narrowed the scope to the first change set, and the tree and links are deferred. Stated by the review of 2026-12-04.

### Alternative B: New flat table for pages, no tree (Storage Option 1 without `parent_id`)

*   **Pros:** a clean page model, separate from the planning documents. No change to the kind CHECK.
*   **Cons:** a third document store beside `planning_documents`, which keeps two version and comment systems. Adding the tree later needs a second migration.
*   **Reason for Rejection:** Rejected by author: the author chose Option 2 (one store with a `product_context` kind and `parent_id`). The trade-off this option carries is a second version and comment system. The author has not stated why they chose the other option.

### Alternative C: Full-text search or vector search now

*   **Pros:** an agent can find a page by meaning or by keyword, not only by a link.
*   **Cons:** no search code exists in the server. The production image (`postgres:17-alpine`) has no pgvector, so vector search needs a new image and an embedding provider. The Indonesian text-search setup is not verified. No measured miss justifies the cost yet.
*   **Reason for Rejection:** deferred until measurement shows misses. The first change set measures agent reads per tool before any search is built.

### Alternative D: One product-context text field per project, with no pages (Storage Option 3)

*   **Pros:** the smallest change. The field `projects.product_goal` already exists, so no table is needed.
*   **Cons:** the field holds 2,000 characters at most, and it belongs to one project. A workspace holds several projects, so the product text would have to be copied or chosen per project. It cannot hold a tree.
*   **Reason for Rejection:** Rejected by author: the author chose Option 2. The trade-off this option carries is the 2,000-character limit and per-project ownership. The author has not stated why they chose the other option.

### Alternative E: Epic and story provenance as a text snapshot (Provenance Option 2)

*   **Pros:** the link to the reason for an item survives page edits and deletes.
*   **Cons:** the copy goes stale without a warning, and the size must be capped and managed.
*   **Reason for Rejection:** Rejected by author: the author chose Option 1 (no source for new items). The trade-off this option carries is that copied text can go stale. The author has not stated why they chose the other option.

### Alternative F: Epic and story provenance as a live link to one wiki page (Provenance Option 3)

*   **Pros:** one live source for the text, and a clear reference from the item to the page.
*   **Cons:** one item can point to one page only. Deleting a page sets the link to NULL without a record, which repeats the silent loss that `source_document_id` has today.
*   **Reason for Rejection:** Rejected by author: the author chose Option 1. The trade-off this option carries is the silent NULL on delete. The author has not stated why they chose the other option.

--------------------------------------------------------------------------------

## Detailed Implementation

This list covers the stages in this order: Stage 0 (logging and text), Stage 1 (the page feature), Stage 2 (stop new BRD and PRD writes that the server allows from new items), and Stage 3 (retire the BRD and PRD write tools, only after zero write calls are measured). Stage 4 (the epic publish check) is listed last, as a separate change.

Paths come from a search of the repo during drafting. Line numbers from the review are marked "(reported)" and must be checked again when the change is made. New files are named here. Existing files are listed with the change they need. The desktop app and the MCP package are outside this repo and are listed in their own section.

### Stage 0: Measure and fix the text (no schema change)

| File | Change | Why |
| --- | --- | --- |
| `server/src/routes/mcp.ts` (MCP tool dispatch) | Write one log line per MCP tool call with the tool name, key id, workspace id, result code, response size, and request id. Log refusals too. | The request log in `server/src/app.ts` has no tool name, so usage cannot be measured per tool today. |
| `server/src/services/mcp-guides.ts` | Add product-context reads to the builder, ui_ux, and qa playbooks. Fix the backend playbook text that says `documents_list` shows only confirmed BRDs and approved PRDs, which conflicts with the tool itself (reported, around line 306). Bump `GUIDE_VERSION` from `2026-12-01.1`. | The three playbooks do not mention documents today. The backend text has drifted. Agents cache the guide, so the version must change. |
| `server/src/services/mcp-guides.test.ts` | Update the expected guide text and version. | Tests check the guide text. |

### Stage 1: The product-context page (storage: Option 2)

**Server, database**

| File | Change | Why |
| --- | --- | --- |
| `server/migrations/0041_product_context_pages.sql` (new) | Add `product_context` to the kind check on `planning_documents`. Add a `parent_id` column with a self-reference. Add an index on workspace and kind. Keep every existing row. | Storage Option 2. The kind check is currently `brd, prd, spec, design, contract` (`0030_epic_feature_documents.sql` lines 28-29). Widening it is safe for old code. |

**Server, logic and data access**

| File | Change | Why |
| --- | --- | --- |
| `server/src/services/planning.ts` | Add `product_context` to the document kind type (line 44). Accept the kind in create (line 171). Add a status mapping for pages: draft, then published. Keep the BRD and PRD paths unchanged. | The kind type and the status transitions (line 224) are used for every kind. |
| `server/src/repositories/planning-documents.repository.ts` | Exclude `product_context` from the BRD and PRD list queries (lines 24 to 29). Return `parent_id`. Add a read that returns the pages of every project in the workspace, with a size cap and a `truncated` flag. The read joins through the project to the workspace. | Existing lists filter on `epic_id IS NULL`, so pages would appear in them unless excluded. The current list has `LIMIT 100` with no warning when more rows exist. |
| `server/src/services/mcp-access.ts` | Add three agent functions: create a page draft, update a draft, and read a page. The agent cannot publish. Follow the pattern of the existing functions near lines 146 to 157. | Agents write drafts. A PM or Tech Lead publishes them (author decision). |
| `server/src/services/planning-audience.ts` | Add a branch for `product_context`: PM and Tech Lead see drafts, members and agents see published pages only. | Draft visibility follows the status (see Decision 1 outcome). The existing `prd` branch is at lines 60 to 64. |
| `server/src/services/events.ts` | Add event mapping for page actions (create, update, publish). | The event routing map is at lines 38 to 45 (reported). |
| `server/src/models/mcp.ts` | Describe the page tools in the models. | The document text list is here (line 152, reported). |
| `server/src/services/mcp-tool-catalog.ts` | Add catalog entries for the three page tools. | The catalog lists each MCP tool (lines 52 to 61, reported). |
| `server/src/routes/mcp.ts` | Register the three page tools for PM and Tech Lead (write) and for all members (read). The page read is capped and never cuts silently. | MCP tools are registered in this file. Role lists control who can call them. |
| `server/src/routes/planning.ts` | Add portal HTTP routes for pages: create under a parent, update, move in the tree, and publish. The existing document routes (`planning/documents/...`) stay for BRD and PRD until Stage 3. | The portal talks to the server through these routes. |
| `server/src/lib/errors/codes.ts`, `server/src/lib/errors/messages/en.ts`, `server/src/lib/errors/messages/id.ts` | Add named error codes for the page rules: page not found, parent not found, page is not a draft, and size cap reached. Each code has an English and an Indonesian message. | The server rule is that every new error has both languages (reported in `server/AGENTS.md`). |

**Server, tests**

| File | Change | Why |
| --- | --- | --- |
| `server/src/services/planning.test.ts` (new, or add to the existing planning tests) | Test the status mapping, the size cap, and the `truncated` flag. | New non-trivial logic needs a test. |
| `server/src/routes/planning.test.ts` | Add cases for the page routes. | Existing route tests cover documents. |
| `server/src/routes/planning-access.test.ts` | Add cases: members cannot write pages; agents cannot publish; drafts are not visible to members. | These are the author's access rules. |
| `server/src/routes/mcp.test.ts` | Add cases for the three page tools, and for the new log line. | MCP tests cover the tool list. |

**Web (`web-new-2`)**

| File | Change | Why |
| --- | --- | --- |
| `web-new-2/src/features/portal/views/product-context.view.tsx` (new) | A page view with a tree on the left and an editor on the right. PM and Tech Lead see the publish action. Other members see a read-only view. Before a delete, the view shows how many pages the delete removes, including the whole subtree, and asks for confirmation. | The author asked for a web editor for PM and Tech Lead, and read-only access for others. |
| `web-new-2/src/features/portal/hooks/use-product-context.viewmodel.ts` (new) | State and data calls for the view. | Hooks in this folder keep view logic out of the views. |
| `web-new-2/src/features/portal/services/project.service.ts` | Add the calls for the page routes. | Existing services call the server here. |
| `web-new-2/src/features/portal/hooks/portal.keys.ts` | Add query keys for pages. | Keys are kept in this file. |
| `web-new-2/src/shared/i18n/locales/en/portal.json` and `web-new-2/src/shared/i18n/locales/id/portal.json` | Add labels in English and Indonesian. | The portal has both languages. |
| Portal router (`web-new-2/src/app/App.tsx`, the route table) | Add the route for the page view. | The app shell is in this file. |

### Stage 2: Stop BRD and PRD writes, keep the reads

| File | Change | Why |
| --- | --- | --- |
| `server/src/services/planning.ts` | Refuse to create a `brd` or `prd` document with a named error code. Remove the approved-PRD check in `createPlanningItem` (lines 274 to 275). | Stage 2 in the staging. Provenance Option 1. |
| `server/src/services/mcp-access.ts` | Refuse `planning_upload_brd` and `planning_draft_prd` (lines 146 to 157) with the named error. Keep the reads. | Writes stop first. Reads remain for existing rows. |
| `server/src/routes/mcp.ts` | Make `sourceDocumentId` and `sourceSection` optional in `planning_draft_item` (line 215, currently required). Accept the fields from old clients and ignore them for new items. | Provenance Option 1 and the compatibility rule. |
| `server/src/services/mcp-guides.ts` | Tell agents that new items carry no source. Remove the instruction to draft from an approved PRD. Bump `GUIDE_VERSION`. | The playbook must match the server. |
| `server/src/services/issue-import.ts` | Keep the import path working for existing PRD rows. Add no new PRD dependency. (Line 42 requires an approved PRD. It stays until Stage 3.) | Existing import behavior must not break. |

### Stage 3: Retire BRD and PRD writes (only after zero write calls are measured)

This stage runs only after the Stage 0 log shows no calls to the BRD and PRD write tools for the window the author sets. Existing BRD and PRD rows are not deleted and not migrated (author decision, 2026-12-04). Their read path stays.

| File | Change | Why |
| --- | --- | --- |
| `server/src/routes/mcp.ts` | Remove the write tools `planning_upload_brd` and `planning_draft_prd` (around lines 104 and 213, reported). Keep `documents_list`, `documents_read`, and the `planning-document` resource (lines 924 to 937, reported), so existing rows stay readable. Keep `planning_list`. | Writes stop. Reads of the archive remain. |
| `server/src/services/mcp-access.ts` | Remove the write functions that create `brd` and `prd` documents (lines 146 to 157). Keep the read functions. | No new BRD or PRD rows are created. |
| `server/src/services/planning.ts` | Remove the create path for `brd` and `prd` (lines 171 to 190) and the status transitions for `prd` (line 224). Keep the read paths. | Writes stop. Reads stay. |
| `server/src/services/issue-import.ts` | Remove the import of a PRD into issues (line 42). Existing issues keep their values. | No new imports from PRD rows. |
| `server/src/services/planning-audience.ts` | Keep the `prd` branch (lines 60 to 64). | Existing rows keep their read rules. |
| `server/src/models/prd-outline.ts` and `server/src/models/prd-outline.test.ts` | Keep both. | Used to read existing PRD rows. |
| `server/src/services/mcp-tool-catalog.ts` | Remove the catalog entries for the two write tools (around lines 52 to 61, reported). Keep the read entries. | The catalog must match the tool list. |
| `server/src/services/mcp-guides.ts` | Remove the BRD and PRD write instructions from the playbooks (around lines 105 to 125 and 300 to 306, reported). Keep the read instructions. Bump `GUIDE_VERSION`. | The playbook must match the tools. |
| `server/src/routes/planning-document-removal.test.ts` | Update to cover the write refusal and the kept reads. | This test covers document removal behavior. |
| `server/src/services/mcp-guides.test.ts`, `server/src/routes/mcp.test.ts`, `server/src/routes/mcp-keys.test.ts`, `server/src/routes/mcp-standard.test.ts`, `server/src/routes/planning.test.ts`, `server/src/routes/planning-access.test.ts`, `server/src/services/issue-import.test.ts`, `web-new-2/src/features/portal/utils/mcp-catalog.test.ts` | Update each test that expects a removed write tool or the old guide text. | These tests reference the write tools (reported in the review). |

Not in this stage: the kind check on `planning_documents` stays as it is, `legacy-tables-drop.test.ts` and `epic-feature-schema.test.ts` stay, and no migration deletes rows.

### Stage 4: Epic publish check (separate change)

| File | Change | Why |
| --- | --- | --- |
| `server/src/services/planning.ts` (the publish check, lines 396 to 402, reported) | Remove the check that requires an approved PRD source. | Check (b) in the review. New items no longer need an approved PRD (Stage 2), so this check must go. |
| `web-new-2/src/features/portal/utils/epic-workflow.utils.ts` (lines 43 to 117, reported) | Remove the wording for the PRD check. Keep the spec, design, and contract summary. | Check (c). Spec, design, and contract approval stays until the deferred change. |

### Outside this repo

*   **Desktop app and MCP package.** They call the BRD and PRD tools. They must keep working until Stage 3 is complete and telemetry shows zero write calls. Their read calls keep working, because existing rows stay readable. Their release order follows `cloud/AGENTS.md`: server first, then their own release. Their file list is not in this repo.
