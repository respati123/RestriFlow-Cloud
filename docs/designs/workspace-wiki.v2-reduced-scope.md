# Workspace Wiki for Agent Context

*   **Author:** Respati Tri Susetyo
*   **Status:** Proposed (v2, reduced scope, revised 2026-12-06)
*   **Date:** 2026-12-04 (v1), 2026-12-06 (v2)

Version 1 of this document is kept as `workspace-wiki.v1-full-scope.md`. Version 2 replaces its first change set with a smaller one, following the author's choice on 2026-12-06.

--------------------------------------------------------------------------------

## Overview

The cloud app (`cloud/`) stores the work of a team. A workspace is one product, for example one e-commerce app. Inside a workspace, the Projects feature holds epics, stories, tasks, and subtasks. It mirrors the structure of Jira, but it has no integration with Jira.

This change adds one product-context page to each project. AI agents read these pages through MCP at the start of a session, so they know what the product is and what is out of scope. The Product Manager (PM) and the Tech Lead write and publish pages in the web portal. Agents may create drafts through MCP, but they cannot publish. Other members read published pages.

The first change set is small on purpose. It adds the page, logs every MCP tool call by name, and adds playbook text that tells agents to read the page. It does not stop, remove, or migrate any existing BRD or PRD data, and it does not change any approval flow.

## The Problem

Agents now work on the product through MCP. They create and change epics, stories, and tasks without a person checking each step. The rules that define the product's scope live in BRD and PRD documents, which are stored as planning documents. The team does not use them in production.

Nothing tells an agent to read the product scope before it creates or changes work. The agent playbooks for the builder, ui_ux, and qa roles do not name the product-context tools. This is a finding from the review and must be checked again in Stage 0.

## Goals

1.  An agent that works through MCP can read the product-context pages of the workspace, and the playbook tells it to read them at the start of a session. The playbook is advice, not an enforced rule.
2.  Each page has a size cap, and each read reports whether the content was cut. The cap value is set in Stage 0 (see Open Questions).
3.  The PM and the Tech Lead can create, update, and publish pages in the web portal. An agent can only create and update drafts.
4.  Every MCP tool call is logged with its tool name, so the team can see which tools agents use.
5.  Nothing that installed clients use is removed or refused in this change set.

## Non-Goals (first change set)

1.  A page tree, parent pages, and links from epics or stories to pages. The author decided on 2026-12-06 to defer the tree. This reverses the 2026-12-04 decision.
2.  Search of any kind, full-text or vector. The production database image (`postgres:17-alpine`) does not include pgvector, and the server has no search code.
3.  Refusing or removing BRD and PRD writes, tools, or views. These are a later stage (see Later Stages).
4.  Deleting BRD or PRD rows. Existing rows stay in the database and stay readable (author decision, 2026-12-04).
5.  Changing spec, design, or contract data, code, or approval gates. The author deferred them.
6.  Changing the epic approval gate or the epic publish check.
7.  Jira sync or import.
8.  Page version history UI, rich text, attachments, real-time co-editing, public sharing, export, and pages that span more than one workspace.
9.  Summarizing or compressing context before the agent receives it.
10. Publishing a page through MCP. Publishing is portal-only in this change set (see Open Questions).

## Open Questions

Decided on 2026-12-04 and 2026-12-06 and recorded in the Technical Plan: storage (Option 2), provenance (Option 1), owner (project), read scope (every project in the workspace), tree deferred, and existing BRD and PRD rows kept and readable.

Still open:

*   **Size cap value and unit.** Set from a measurement of real reads in Stage 0. The unit is characters.
*   **Published status.** Which existing status value means "published" for a `product_context` page. The author chooses it from the statuses already used by `planning_documents`.
*   **Draft visibility.** The working assumption is that members see published pages only, and that PM and Tech Lead see drafts. The author has not confirmed this.
*   **Publish through MCP.** This document assumes publishing is portal-only. The author has not confirmed this.
*   **Project delete.** Pages belong to a project, so deleting a project deletes its pages. The author has not chosen whether the portal blocks the delete, shows the page count first, or does nothing. The value of this choice is recorded here, not decided.
*   **Epic approval gate.** The author said epics work like Jira. Which check is removed in the later stage is an assumption from the review. The author has not confirmed it.

## Technical Plan (Architecture)

### Decision 1: Storage of the product-context page (Option 2, author decision 2026-12-04)

Pages are stored as a new kind, `product_context`, in the existing `planning_documents` table. Versions use `planning_document_versions`, and comments use `planning_comments`.

Consequences:

*   **The `planning_documents` table stays.** It also holds the spec, design, and contract documents, which the author deferred. Only the kind check is widened in this change set.
*   **The kind check gains `product_context`.** Widening the check keeps old code working during a rollback, because old code never writes this kind.
*   **No `parent_id` in this change set.** The tree is deferred. The column is added in the later tree change.
*   **Status mapping.** Draft and published use existing status values. The published value is an open question.
*   **List queries exclude the new kind.** The BRD and PRD list queries filter on `epic_id IS NULL`, so pages would appear in them. Every list and read query must exclude `product_context` unless it asks for it.

### Decision 1 outcome: owner and read scope

*   **Owner: project (author decision, 2026-12-04).** A page is stored with a project. The current insert code (`planning-documents.repository.ts`) assigns new documents to the oldest project in the workspace. Pages of one workspace therefore usually sit on one project. Deleting that project deletes its pages (see Open Questions).
*   **Read scope: every project in the workspace (author decision, 2026-12-04).** The read tool returns the pages of every project of the workspace. The size cap applies to the whole result.

### Decision 2: Provenance for new epics and stories (Option 1, author decision 2026-12-04)

New epics and stories carry no source document. The create path no longer requires one. Existing rows keep their current `source_document_id`, `source_version`, and `source_section` values, and nothing is deleted or rewritten.

Consequences:

*   The create path stops requiring a source. `createPlanningItem` no longer checks for an approved PRD, and `planning_draft_item` no longer requires `sourceDocumentId` or `sourceSection`.
*   Clients that still send the source fields keep working. The server accepts them and ignores them for new items.
*   Existing rows are unchanged. Their `sourceOutdated` value is NULL once the source is deleted. The UI must show NULL as "no source", not as "current".

## Alternatives Considered

The author has not stated a reason for each choice. Where no reason was given, the trade-off is stated in its place.

### Alternative A: Full wiki with a tree, links, and BRD and PRD removal in one change

*   **Pros:** one change delivers the full feature.
*   **Cons:** four separate changes with different data, client, and rollback risks. It would also touch approval code that the deferred work still uses.
*   **Reason for Rejection:** Rejected by author (2026-12-06). The author chose a smaller first change set. The trade-off this option carries is size and risk. The author has not stated the reason in words.

### Alternative B: Page tree in the first change set (Storage Option 1 with `parent_id`)

*   **Pros:** the structure the author asked for is available from the first version.
*   **Cons:** the tree needs rules for cycles, depth, and delete, and each rule needs its own error code and tests. The depth limit has no data behind it yet.
*   **Reason for Rejection:** Rejected by author (2026-12-06). Deferred to a later change. The trade-off this option carries is the number of rules to build and test in the first change set.

### Alternative C: New flat table for pages (Storage Option 1 without `parent_id`)

*   **Pros:** a clean page model, separate from planning documents.
*   **Cons:** a third document store beside `planning_documents`, with a second version and comment system.
*   **Reason for Rejection:** Rejected by author (2026-12-04). The author chose Option 2. The trade-off this option carries is a second version and comment system. The author has not stated why.

### Alternative D: Full-text or vector search now

*   **Pros:** an agent can find a page by meaning or keyword, not only by a link.
*   **Cons:** no search code exists in the server. The production image has no pgvector, so vector search needs a new image and an embedding provider. The Indonesian text-search setup is not verified.
*   **Reason for Rejection:** Deferred until measurement shows misses. The first change set measures agent reads per tool before any search is built.

### Alternative E: One product-context text field per project (Storage Option 3)

*   **Pros:** the smallest change. The field `projects.product_goal` already exists.
*   **Cons:** the field holds 2,000 characters at most, and it belongs to one project.
*   **Reason for Rejection:** Rejected by author (2026-12-04). The author chose Option 2. The trade-off this option carries is the character limit and per-project ownership. The author has not stated why.

### Alternative F: Provenance as a text snapshot (Provenance Option 2)

*   **Pros:** the link to the reason for an item survives page edits and deletes.
*   **Cons:** the copy goes stale without a warning.
*   **Reason for Rejection:** Rejected by author (2026-12-04). The author chose Option 1. The trade-off this option carries is stale copies. The author has not stated why.

### Alternative G: Provenance as a live link to one wiki page (Provenance Option 3)

*   **Pros:** one live source for the text.
*   **Cons:** one item can point to one page only. Deleting a page sets the link to NULL without a record.
*   **Reason for Rejection:** Rejected by author (2026-12-04). The author chose Option 1. The trade-off this option carries is the silent NULL on delete. The author has not stated why.

## Detailed Implementation

Paths are relative to `cloud/`. Line numbers are from a search of the repo during drafting. Each must be checked again before the edit.

### Stage 0: Measure and fix the text (no schema change)

| File | Change | Why |
| --- | --- | --- |
| `server/src/routes/mcp.ts`, the MCP tool dispatch | Write one log line per MCP tool call with: tool name, key id, workspace id, result code, response size, and request id. Log refused calls too. Format: the same structured fields as the request log in `server/src/app.ts` (`logRequest`), plus `tool`. | The request log has no tool name, so usage cannot be measured per tool. |
| `server/src/services/mcp-guides.ts` | Add product-context reads to the builder, ui_ux, and qa playbooks. Correct the backend playbook text that says `documents_list` shows only confirmed BRDs and approved PRDs. The tool description in `server/src/routes/mcp.ts` (line 205) is the source of truth. Set `GUIDE_VERSION` to `2026-12-06.1`. | The three playbooks do not mention documents. Agents cache the guide, so the version must change. |
| `server/src/services/mcp-guides.test.ts` | Update expected text. Add an assertion for `GUIDE_VERSION`. | The test checks text only today. |
| `server/src/routes/mcp.test.ts` | Add two cases: a successful call writes one log line with the tool name, and a refused call writes one log line with the refusal code. | Logging must be proven before measurement. |

Stage 0 exit check: typecheck, lint, server tests, and the web build pass (`cloud/AGENTS.md`). Measure reads for the window set by the author. Use the result to set the size cap.

### Stage 1: One product-context page per project

**Database**

| File | Change | Why |
| --- | --- | --- |
| `server/migrations/0041_product_context_kind.sql` (new) | Replace the kind check on `planning_documents` so it also allows `product_context`. Keep all existing kinds. No other column or index. | Storage Option 2 needs the new kind. The check is `brd, prd, spec, design, contract` in `0030_epic_feature_documents.sql` (lines 28 to 29). Widening it keeps old code working. |

**Server logic and data access**

| File | Change | Why |
| --- | --- | --- |
| `server/src/services/planning.ts` | Add `product_context` to the kind type (line 44) and to the create validation (line 171). Add page create and update, and a publish step that the portal calls. The published status value is an open question. | The kind type and create validation are shared by every kind. |
| `server/src/repositories/planning-documents.repository.ts` | Exclude `product_context` from the BRD and PRD list queries (lines 24 to 29). Add a read that returns the pages of every project in the workspace, joining through `projects` to `workspace_id`, with a size cap and a `truncated` flag. | Lists would otherwise show pages. The read must report when content is cut. |
| `server/src/services/mcp-access.ts` | Add three agent functions: create a page draft, update a page draft, and read the workspace's pages. Agents cannot publish. Follow the pattern of the functions near lines 146 to 157. | Agents write drafts only (author decision). |
| `server/src/services/planning-audience.ts` | Add a branch for `product_context`. Members see published pages only. PM and Tech Lead see drafts too. The existing document branch is at lines 60 to 64. | Draft visibility (see Open Questions). |
| `server/src/services/events.ts` | Map the page actions (create draft, update draft, publish) to event names. The current map is at lines 38 to 46. | Events record who changed a page. |
| `server/src/models/mcp.ts` | Add the three new tool descriptions to `documentTools` (array starts at line 153). | The tool descriptions live here. |
| `server/src/services/mcp-tool-catalog.ts` | Add catalog entries for the three new tools (entries around lines 52 to 61). | The catalog must list every tool. |
| `server/src/routes/mcp.ts` | Register the three tools. Write tools for PM and Tech Lead only. Read for all members. | Roles control who can call a tool. |
| `server/src/routes/planning.ts` | Add portal HTTP routes: create a page, update a page, and publish a page. Publish is limited to PM and Tech Lead. | The portal talks to the server through these routes. |
| `server/src/lib/errors/codes.ts`, `server/src/lib/errors/messages/en.ts`, `server/src/lib/errors/messages/id.ts` | Add named error codes: page not found, page not a draft, size cap reached. Each code has an English and an Indonesian message. | The server rule is that each error has both languages (`server/AGENTS.md`). |

**Tests**

| File | Cases | Why |
| --- | --- | --- |
| `server/src/routes/planning.test.ts` | A PM creates a page draft. A PM publishes a draft. A Tech Lead publishes a draft. An agent cannot publish. A member cannot write. | Role rules are the author's rules. |
| `server/src/routes/planning-access.test.ts` | A member does not see a draft. A member sees a published page. | Draft visibility (see Open Questions). |
| `server/src/routes/mcp.test.ts` | Each of the three tools is listed for the right roles. A write call by a member is refused with the named code. | Tool roles are enforced in this file. |
| `server/src/repositories/planning-documents.repository.test.ts` (new) | A page never appears in BRD or PRD list responses. A read over the cap returns `truncated: true` and never cuts silently. | These two rules protect existing lists and the agent context. |

**Web (`web-new-2`)**

| File | Change | Why |
| --- | --- | --- |
| `web-new-2/src/features/portal/views/product-context.view.tsx` (new) | One page editor per project. PM and Tech Lead can edit and publish. Other members see a read-only view. The editor is plain text. | The author asked for a web editor for PM and Tech Lead and read-only access for others. Rich text is a non-goal. |
| `web-new-2/src/features/portal/hooks/use-product-context.viewmodel.ts` (new) | Loads the page and runs save and publish. | Views stay free of data logic, as in the rest of the folder. |
| `web-new-2/src/features/portal/services/project.service.ts` | Add calls for the three page routes. | Existing services call the server here. |
| `web-new-2/src/features/portal/hooks/portal.keys.ts` | Add query keys for pages. | Keys live in this file. |
| `web-new-2/src/shared/i18n/locales/en/portal.json` and `web-new-2/src/shared/i18n/locales/id/portal.json` | Add labels in English and Indonesian. | The portal has both languages. |
| `web-new-2/src/features/portal/utils/portal-route.ts` | Add the route key for the page view. `PortalRoute` is at line 21, `readRoute` at line 31, and `routeUrl` at line 43. | This file holds the route table (not `App.tsx`). |

Stage 1 exit check: typecheck, lint, server tests with `TEST_DATABASE_URL`, and the web build all pass. The migration runs before the server code that uses it.

## Later Stages (not in this change set)

These stages are named here only. Each needs its own design before work starts.

*   **Stage 2. Stop BRD and PRD writes.** Refuse new BRD and PRD writes with named error codes, once installed clients have moved off those tools. Remove the approved-PRD check in `createPlanningItem` and make the source fields optional for clients.
*   **Stage 3. Retire BRD and PRD write tools.** Remove the write tools only, after the log shows zero write calls for the window the author sets. Existing rows stay readable. The kind check stays.
*   **Stage 4. Epic publish check.** Remove the check that requires an approved PRD source, and its portal wording. The spec, design, and contract approval chain stays until the deferred work.
*   **Later, if measured.** Page tree (with `parent_id`, move, and delete rules), links from epics and stories to pages, and full-text search.

## Outside This Repo

*   **Desktop app and MCP package.** No tool is removed in this change set, so these clients keep working without a release. Their own changes are needed only for the later stages.
