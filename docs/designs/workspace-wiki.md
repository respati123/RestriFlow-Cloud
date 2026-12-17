# Workspace Wiki for Agent Context

*   **Author:** Respati Tri Susetyo
*   **Status:** Proposed (v3, revised 2026-12-06 after review of v2)
*   **Date:** 2026-12-04 (v1), 2026-12-06 (v2 and v3)

Earlier versions are kept beside this file: `workspace-wiki.v1-full-scope.md` and `workspace-wiki.v2-reduced-scope.md`.

--------------------------------------------------------------------------------

## Overview

The cloud app (`cloud/`) stores the work of a team. A workspace is one product, for example one e-commerce app. Inside a workspace, the Projects feature holds epics, stories, tasks, and subtasks. It mirrors the structure of Jira, but it has no integration with Jira.

This change adds one product-context page to each project. AI agents read these pages through MCP, so they know what the product is and what is out of scope. The Product Manager (PM) and the Tech Lead write and publish pages in the web portal. Agents can create and update drafts through MCP, but they cannot publish. Members read published pages.

The change also adds a rule that a new epic or story must belong to a project with a published product-context page. The page is its source. This replaces the rule that required an approved PRD as the source. The rule is what keeps agents inside the product scope.

The change ships in two parts, so installed clients are not broken:
*   **Part A (server first):** the page, its tools, logging, and playbook text. No existing behavior changes.
*   **Part B (after clients are updated):** the new source rule. Old clients that still send a PRD as the source get a named error.

## The Problem

Agents now work on the product through MCP. They create and change epics, stories, and tasks without a person checking each step. The product's scope lives in BRD and PRD documents, which are stored as planning documents. The team does not use them in production, so today the only check on a new epic is that a PRD exists and is approved, and none exists in production.

Nothing tells an agent to read the product scope before it creates or changes work. The playbooks for the builder, ui_ux, and qa roles do not mention the product-context tools. This was found in review and must be checked again in Stage 0.

## Goals

1.  An agent that works through MCP can read the published product-context pages of its workspace with one tool, and the playbook tells it to do so at the start of a session. The playbook is advice. Part B adds an enforced rule for new epics and stories.
2.  Each read has a size cap, and the reply says whether the content was cut. The cap value is set in Stage 0 (see Open Questions).
3.  The PM and the Tech Lead can create, update, and publish pages in the web portal. An agent can create and update drafts only.
4.  A new epic or story must belong to a project with a published page, and the item stores that page as its source.
5.  Every MCP tool call is logged with its tool name.
6.  Installed clients keep working during Part A. No tool is removed or refused in Part A.

## Non-Goals

1.  A page tree, parent pages, and links from one page to another. The author deferred the tree on 2026-12-06.
2.  Search of any kind, full-text or vector. The production database image (`postgres:17-alpine`) does not include pgvector, and the server has no search code.
3.  Deleting BRD or PRD rows. Existing rows stay in the database and stay readable (author decision, 2026-12-04).
4.  Removing or refusing the BRD and PRD tools in this document. A later change does that after telemetry shows zero calls.
5.  Changing spec, design, or contract data, code, or approval steps. The author deferred them.
6.  Changing the epic approval gate for spec, design, and contract. The author deferred it.
7.  Jira sync or import.
8.  Page version history UI, rich text, attachments, real-time co-editing, public sharing, export, and pages that span more than one workspace.
9.  Summarizing or compressing context before the agent receives it.
10. Publishing a page through MCP. Publishing is done in the portal only.

## Decisions Made

*   **Storage (2026-12-04).** Pages are stored as a new kind, `product_context`, in the existing `planning_documents` table. Versions and comments use the existing tables.
*   **Owner and read scope (2026-12-04).** A page belongs to a project. A read returns the published pages of every project in the workspace.
*   **Tree (2026-12-06).** Deferred. This reverses the tree decision of 2026-12-04.
*   **Existing BRD and PRD rows (2026-12-04).** Kept and readable. No row is deleted.
*   **Replacement for the PRD source rule (2026-12-06).** A new epic or story needs a published product-context page in its project. That page is the source.
*   **Published status (2026-12-06).** A published page has status `approved`, which already exists in `planning_documents`.
*   **Old clients (2026-12-06).** A request from an old client that sends a PRD as the source is refused with a named error code until the client is updated.
*   **Read tool (2026-12-06).** Agents read pages through a new tool, `product_context_read`. The existing `documents_list` and `documents_read` do not change.
*   **Provenance (2026-12-06).** A new epic or story stores the id of its published page in the existing `issues.source_document_id` column. This replaces the earlier decision that new items carry no source (Option 1 of 2026-12-04).

## Open Questions

*   **Size cap value.** Set in Stage 0 from measured reads. The unit is characters. Part A cannot ship its read tool until the value is set.
*   **Draft visibility.** The working assumption is that members see published pages only, and that PM and Tech Lead see drafts. The author has not confirmed this.
*   **Editing a published page.** Does an edit send the page back to draft (so new epics are blocked until the PM publishes again), or does the published version stay live while the edit waits? The author has not chosen.
*   **Publish check.** The existing check that requires an approved PRD source on publish is replaced by the same published-page rule in Part B. The author has not confirmed that this is intended.
*   **Project delete.** Deleting a project deletes its pages, its epics, and its stories. The portal can show the count before the delete. The author has not chosen whether to block the delete.
*   **Stage 0 window.** The number of days before the logs are read is set by the author.

## Technical Plan (Architecture)

### Storage

Pages are rows in `planning_documents` with `kind = 'product_context'` and `status` either `draft` or `approved`. Each page has one current version in `planning_document_versions`.

Consequences:
*   **The table stays.** It also holds the spec, design, and contract documents, which are deferred.
*   **The kind check gains `product_context`.** Old code never writes this kind, so a rollback is safe.
*   **No `parent_id`.** The tree is deferred.
*   **List queries exclude the new kind.** The BRD and PRD list queries filter on `epic_id IS NULL`, so they must also exclude `product_context`. Every list and read query must be checked.

### Source of a new epic or story

*   The create path checks that the given page is `approved` and belongs to the same project. Otherwise it returns a named error.
*   The item stores the page id in `issues.source_document_id` and the page's current version in `issues.source_version`. `source_section` is left empty.
*   `sourceOutdated` compares `source_version` with the page's current version. It shows the item was built on an older page version.
*   If the page is deleted, the foreign key sets the column to NULL. The only way a page is deleted is that its project is deleted, which also deletes the item. The UI still treats NULL as "no source".
*   Existing rows keep their current values. They are not rewritten.

### Part A: what ships first

No existing behavior changes. Part A adds:
*   Log lines for every MCP tool call.
*   Playbook text for the builder, ui_ux, and qa roles that tells agents to call `product_context_read`. This text ships in the same release as the tools it names, never before them. The backend playbook text about `documents_list` is fixed in Stage 0.
*   The `product_context` kind, its create and read paths, the `product_context_read` tool, and the `product_context_draft` tool.
*   The portal page editor.

### Part B: what ships after clients are updated

*   The create path and the publish check require a published page in the project, and no longer check for an approved PRD.
*   A request with a PRD as the source is refused with a named error code.
*   The guide text tells agents that new items need a published page.

Part B waits until the desktop app and the MCP package send the page as the source. Their release is outside this repo.

### Roles and permissions

Roles follow the server's existing role names: `pm`, `tech_lead`, `backend`, `ui_ux`, `qa`, `frontend`, and `mobile`. Agents act with the role of the key they use.

| Action | Allowed roles |
| --- | --- |
| Read published pages (`product_context_read`) | all roles |
| Read draft pages (working assumption, see Open Questions) | `pm`, `tech_lead` |
| Create or update a draft (`product_context_draft`) | `pm`, `tech_lead`, and agents acting for them |
| Publish a page (portal only) | `pm`, `tech_lead` |

The read rule is new. Today `documentAccess` in `server/src/services/planning.ts` (lines 117 to 121) returns no access for `ui_ux`, `qa`, `frontend`, and `mobile`. The new rule applies only to `product_context`, and the BRD and PRD rules stay as they are.

## Alternatives Considered

Where the author did not give a reason, the entry says so.

### Alternative A: Full wiki with a tree, links, and BRD and PRD removal in one change
*   **Pros:** one change delivers the full feature.
*   **Cons:** four changes with different data, client, and rollback risks.
*   **Reason for Rejection:** Not chosen in review of 2026-12-06 when the scope was reduced. Reason not recorded in words. The trade-off is size and risk.

### Alternative B: Page tree in the first change set
*   **Pros:** the structure the author asked for is available from the first version.
*   **Cons:** rules for cycles, depth, and delete, each with an error code and tests. The depth limit has no data behind it.
*   **Reason for Rejection:** Rejected by author (2026-12-06). Deferred. The trade-off is the number of rules in the first change set.

### Alternative C: New flat table for pages
*   **Pros:** a clean page model, separate from planning documents.
*   **Cons:** a third document store with its own version and comment system.
*   **Reason for Rejection:** Not chosen when storage was decided on 2026-12-04 (planning_documents chosen). Reason not recorded in words. The trade-off is a second version and comment system.

### Alternative D: Full-text or vector search now
*   **Pros:** an agent finds a page by meaning or keyword.
*   **Cons:** no search code exists. The production image has no pgvector. The Indonesian text-search setup is not verified.
*   **Reason for Rejection:** Deferred until measurement shows misses. Reads are measured first.

### Alternative E: One product-context text field per project
*   **Pros:** the smallest change. `projects.product_goal` already exists.
*   **Cons:** 2,000 characters at most, and one project only.
*   **Reason for Rejection:** Not chosen. Reason not recorded in words. The trade-off is the character limit.

### Alternative F: Keep the approved-PRD source rule until a replacement exists
*   **Pros:** the scope check stays enforced.
*   **Cons:** production has no approved PRD, so no new epic or story could be created.
*   **Reason for Rejection:** Not chosen in review of 2026-12-06. Reason not recorded in words. The trade-off is that nothing could be created in production, because no approved PRD exists.

### Alternative G: Accept old PRD sources without checking them
*   **Pros:** old clients keep working during the transition.
*   **Cons:** items would have a source that the rule does not check, so the scope rule has a gap.
*   **Reason for Rejection:** Not chosen in review of 2026-12-06. Reason not recorded in words. The trade-off is the unchecked gap.

### Alternative H: Use the existing guide gate instead of a new read tool
*   **Pros:** the server already refuses writes from keys that have not read the current guide within 12 hours (`server/src/services/mcp-access.ts` lines 42 to 47).
*   **Cons:** that gate proves a guide was read, not that a page was read. It does not check the content.
*   **Reason for Rejection:** Not chosen. Reason not recorded. The gate stays in place and is not replaced.

## Risks and Mitigations

| Risk | Mitigation | Owner |
| --- | --- | --- |
| Old clients fail when Part B ships | Part B waits until clients send the page id. Old PRD sources are refused with a named error. | Release owner |
| No published page exists, so no epic can be created | The PM publishes a page before Part B ships. The error message says that a published page is needed. | PM |
| Agents act without reading the page (playbook is advice only) | Logging per tool shows read rates. Part B adds the enforced rule for new items. | Tech Lead |
| The read is too large for a session | Size cap per page, and `truncated` in the reply. The cap is set in Stage 0. | Tech Lead |
| A draft page is read by a member | Draft visibility rule in the role table. Tested in the portal and MCP. | Tech Lead |
| Deleting a project removes its epics and stories | The portal shows the counts before the delete. Blocking the delete is an open question. | PM |
| Rolling back Part A leaves pages in the database | Pages are an extra kind. Old code ignores them, and list queries exclude them. | Tech Lead |
| Logs contain sensitive data | Log lines hold the tool name, key id, workspace id, result code, size, and request id. They do not hold page content or tokens. | Tech Lead |

## Detailed Implementation

Paths are relative to `cloud/`. Each line number comes from a search of the repo during drafting. Check it again before the edit.

### Part A, Stage 0: logging and text

| File | Change | Why |
| --- | --- | --- |
| `server/src/routes/mcp.ts`, the MCP tool dispatch | Write one log line per MCP tool call. Fields: `tool`, `keyId`, `workspaceId`, `resultCode`, `responseBytes`, `requestId`. Log refused calls too. Use the same logger call as `logRequest` in `server/src/app.ts`. | The request log has no tool name, so usage cannot be measured per tool. |
| `server/src/services/mcp-guides.ts` | Fix the backend playbook text that says `documents_list` shows only confirmed BRDs and approved PRDs. The tool description at `server/src/routes/mcp.ts` line 205 is the source of truth. Do not name the page tools here, because they do not exist yet. | Agents must not be told to call tools that are not registered. |
| `server/src/services/mcp-guides.test.ts` | Update the expected backend text. | The test checks the guide text. |
| `server/src/routes/mcp.test.ts` | Add two cases: a successful call writes one log line with the tool name, and a refused call writes one log line with the refusal code. | Logging must be proven before measurement. |

Exit check for Stage 0: typecheck, lint, server tests, and the web build pass, as `cloud/AGENTS.md` requires. Pages do not exist yet, so the size cap cannot be measured from them in Stage 0. Use the logged response sizes of the existing `documents_read` calls for BRD and PRD documents as the proxy, for the window the author sets. The cap is set from that proxy before the Stage 1 read tool ships. This is a choice made in v3, not an author decision.

### Part A, Stage 1: the page and its tools

**Database**

| File | Change | Why |
| --- | --- | --- |
| `server/migrations/0041_product_context_kind.sql` (new) | Replace the kind check on `planning_documents` so it also allows `product_context`. Keep all existing kinds. Make no other change. | The current check (`0030_epic_feature_documents.sql` lines 28 to 29) lists `brd, prd, spec, design, contract`. |

**Server**

| File | Change | Why |
| --- | --- | --- |
| `server/src/services/planning.ts` | Add `product_context` to the kind type (line 44). Add create and update for a draft page, and publish (draft to `approved`) for PM and Tech Lead. | Pages reuse the existing status values. |
| `server/src/repositories/planning-documents.repository.ts` | Exclude `product_context` from the BRD and PRD list queries (lines 24 to 29). Add a read for published pages of every project in the workspace. The read joins through `projects` to `workspace_id`, applies the size cap, and sets `truncated` when content is cut. | Lists must not show pages. The read must report cuts. |
| `server/src/services/mcp-access.ts` | Add two agent functions: one that reads published pages, one that creates or updates a draft. Follow the pattern of the functions near lines 146 to 157. | The agent tools call these. |
| `server/src/services/planning-audience.ts` | Add a `product_context` branch with the role rule above. The existing document branch is at lines 60 to 64. | Draft visibility. |
| `server/src/services/events.ts`, `planningScopeOf` (line 38) | Map the page routes (`planning/documents/...`) to a scope. The existing `documents` branch already covers them, so confirm and add a test rather than a new branch. | Events record who changed a page. |
| `server/src/models/mcp.ts` | Add the two tool descriptions to `documentTools`, which starts at line 153. | Tool descriptions live here. |
| `server/src/services/mcp-tool-catalog.ts` | Add the catalog entries for `product_context_read` and `product_context_draft`. | The catalog lists every tool. |
| `server/src/routes/mcp.ts` | Register `product_context_read` (all roles) and `product_context_draft` (`pm` and `tech_lead`, plus agents acting for them). | Roles are enforced here. |
| `server/src/routes/planning.ts` | Add portal routes: create a page, update a draft, publish a page (`pm` and `tech_lead` only), and read a page. | The portal calls these. |
| `server/src/lib/errors/codes.ts`, `server/src/lib/errors/messages/en.ts`, `server/src/lib/errors/messages/id.ts` | Add named error codes for page not found, page not a draft, and size cap reached. Each has an English and an Indonesian message. | Each server error has both languages (`server/AGENTS.md`). |

**Web (`web-new-2`)**

| File | Change | Why |
| --- | --- | --- |
| `web-new-2/src/features/portal/views/product-context.view.tsx` (new) | A plain-text editor for one page per project. PM and Tech Lead can edit and publish. Other members see a read-only view. | Rich text is a non-goal. |
| `web-new-2/src/features/portal/hooks/use-product-context.viewmodel.ts` (new) | Loads the page and runs save and publish. | The folder keeps data logic out of views. |
| `web-new-2/src/features/portal/services/project.service.ts` | Add the calls for the page routes. | Existing services live here. |
| `web-new-2/src/features/portal/hooks/portal.keys.ts` | Add query keys for pages. | Keys live here. |
| `web-new-2/src/shared/i18n/locales/en/portal.json` and `web-new-2/src/shared/i18n/locales/id/portal.json` | Add labels in both languages. | The portal has both. |
| `web-new-2/src/features/portal/utils/portal-route.ts` | Add the route key for the page view. `PortalRoute` is at line 21, `readRoute` at line 31, and `routeUrl` at line 43. | The route table is here, not in `App.tsx`. |

**Tests**

| File | Cases |
| --- | --- |
| `server/src/routes/planning.test.ts` | A PM creates a draft. A PM publishes it. A Tech Lead publishes it. A member cannot create a draft. Publish by an agent is refused. |
| `server/src/routes/planning-access.test.ts` | A `ui_ux` user reads a published page. A `ui_ux` user does not see a draft. A PM sees a draft. |
| `server/src/routes/mcp.test.ts` | Both tools are listed for the right roles. A member write is refused with the named code. |
| `server/src/repositories/planning-documents.repository.test.ts` (new) | A page never appears in BRD or PRD lists. A read over the cap returns `truncated: true` and no silent cut. |

Exit check for Part A: typecheck, lint, server tests with `TEST_DATABASE_URL`, and the web build pass. The migration runs before the server code that uses it.

### Part B: the source rule (after clients are updated)

| File | Change | Why |
| --- | --- | --- |
| `server/src/services/planning.ts`, `createPlanningItem` (about line 275) | Replace the approved-PRD check with a check that the given page is `approved` and in the same project. Refuse with a named code otherwise. | The published-page rule replaces the PRD rule. |
| `server/src/services/planning.ts`, publish check (about lines 396 to 402) | Apply the same published-page rule. | Publish must not accept an item with no valid source. |
| `server/src/services/mcp-access.ts`, `draftMcpItem` (about line 162) | Require `sourceDocumentId` to be a published page of the project. Refuse a PRD id with a named code. Remove the `sourceSection` requirement. | Old clients get a named error, not silent acceptance. |
| `server/src/routes/mcp.ts`, `planning_draft_item` (required list at line 219) | Change the required fields to `kind`, `title`, and `sourceDocumentId` (the page). | The tool schema must match the rule. |
| `server/src/services/mcp-guides.ts` | Tell agents that new items need a published page, and remove the text about approved PRDs and `sourceSection`. Bump `GUIDE_VERSION`. | The guide must match the rule. |
| `web-new-2/src/features/portal/utils/epic-workflow.utils.ts` | Change the publish summary to say that a published page is needed. Keep the spec, design, and contract summary. | The summary must match the rule. |

Exit check for Part B: the create and publish tests show that a page from another project is refused, a draft page is refused, and a PRD id is refused with the named code.

## Later Stages (not in this document)

*   **Stop BRD and PRD writes.** Refuse new BRD and PRD writes with named codes, after clients have moved off those tools.
*   **Retire BRD and PRD write tools.** Remove the write tools only, after the log shows zero write calls for the window set by the author. Existing rows stay readable.
*   **Tree.** Page `parent_id`, move, and delete rules, if measurement shows a need.
*   **Search.** Full-text search, if measured misses justify it.

## Outside This Repo

*   **Desktop app and MCP package.** They must send the page as the source before Part B ships. Their release order follows `cloud/AGENTS.md`: server first, then the clients.
