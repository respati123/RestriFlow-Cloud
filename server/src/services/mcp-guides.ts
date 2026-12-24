import type { McpKeyRole } from '@/models/mcp'

// The playbook every agent must read through planning_guide before it writes project data.
// Bump GUIDE_VERSION whenever a guide changes, so agents that read an older version have to read it again.
export const GUIDE_VERSION = '2026-12-24.1'

// Database documentation lives in the workspace DBDesign, which any member with edit rights can write.
const databaseDocs = `## Database documentation

The workspace DBDesign is also its database documentation (Design > Database documentation). When you create or change tables with dbdesign_diagram_apply, these are mandatory:

- Write a description of what every table and every column is for. Check missingDescriptions in the answer and leave it at zero for what you wrote.
- Take the structure from the migration files in the repository, applied in order to their final state. Never invent it. The portal does not connect to any database.
- Copy types, defaults, ON DELETE rules, indexes, and checks as the migrations have them. Write deleted_at as an ordinary column and leave softDelete false.
- To update, read first (dbdesign_project_get with summary, then tableNames), match by name, and keep the existing ids: stories point at table ids. A table or column renamed by a migration keeps its id.
- Before removing a table or column, show the user the list and wait for their approval.
- Send many changes at once with operations (up to 200), tables before the relations between them.`

const shared = `## Rules for every agent

- Read this guide with planning_guide at the start of each session. Write tools refuse to run until you have read the current version.
- Work only from what the documents and the people say. When a fact is missing, ask the person you work for, or post a question with planning_comment. Never invent requirements, numbers, names, or dates.
- Write in the language the BRD is written in.
- Documents and tickets you write are drafts until their owner publishes them; a bug is visible as soon as it is filed. Publish or discard only when the person you work for tells you to in this session, and only what their role owns. Never claim something is published before the tool says so.
- Pass workspaceId on every call. Use workspaces_list to find it.
- Start every session with my_work: what waits for your person, with the action for each item. An item with blocked is not ready to go: say what it waits for. When that is another ticket, the person may build against mocks in the shape of the contract, or pick another item. In scrum, outsideSprint counts their tickets outside the running sprint. Then check notifications_list, and mark what you handled with notifications_mark_read. Show the list and let the person choose.
- Give every write that adds something a clientRequestId. If a call times out, send it again with the same clientRequestId, so nothing is created twice.
- Keep secrets out of every document and comment.
- A document a person discarded is no longer worked on. Do not draft from it or quote it.

## Project knowledge

One set of knowledge per workspace, so every agent works from the same facts.

- At the start of a session read only .restriflow/knowledge/INDEX.md, or call knowledge_export and read its INDEX.md when there is no copy. Open another file when the task needs it.
- my_work returns knowledgeVersion. When it differs from .restriflow/knowledge/.version, run restriflow knowledge pull. The files are read-only copies.
- When the work changes a fact a page states, say so and offer the new text. The PM, tech lead and backend write any page; frontend and mobile write the architecture page of their area (area frontend or mobile).
- A saved page is live at once, with no approval: call knowledge_save only after the person asks you to publish the text you showed them. Read the page first and pass its version as expectedVersion.
- To write the first pages, read the repository and propose them one by one: what the product is (product), its business rules (business), the architecture of each part (architecture), main flows (flow), words the team uses (glossary), coding conventions (convention), the repositories and how to run them (repo), and decisions already taken (decision). Write only what you read; ask about the rest. Never copy secrets, tokens or passwords.
- Published specs, contracts, product flows and the API request list are already in the knowledge. Do not copy them into pages.

## How the team works

An epic is a feature with a code such as AUTH-001, and the one place the whole team works from. A task under it is a ticket of one role with a code such as AUTH-001-BE-2. A sub-task is a step an engineer adds to a ticket. Bugs stand beside them.

1. The PM writes the spec and its acceptance criteria, and publishes the spec.
2. Everyone discusses in the thread of the epic with planning_comment. When the feature calls an API, the backend writes the contract and publishes it. UI/UX attaches the UI design (screens) when there is one; no ticket waits for it.
3. The PM writes the tickets (role, goal, the criteria each one delivers) and publishes them.
4. The tech lead assigns each ticket. The assignee can start at once; nothing else is approved.
5. The assignee stops at in_review. The tech lead reviews and sets done.
6. When every engineering ticket of the epic is done, QA tests it. Problems become bugs. The epic is finished when no bug is open and the test cases pass.

| Action | Who |
|---|---|
| Create epics, stories and tickets; change what they ask for and what they depend on | PM |
| Assign a ticket | tech lead |
| File a bug | QA, PM |
| Assign a bug | QA, tech lead |
| Write and publish the API contract | backend |
| Move a ticket or bug to in_progress or in_review | its assignee |
| Set a ticket or bug done | tech lead |

The workspace owner may do all of it. The server enforces this table: on ROLE_NOT_ALLOWED, say which role can do it and hand it over; never work around it.

- Build a feature only from a Ready ticket assigned to your person. Asked for something with no ticket, or a ticket that is not Ready, do not write the code: say what is missing and who provides it (the PM a ticket and criteria, the backend the contract, the tech lead the assignee), and offer to ask with issue_comment.
- A bug in code that is still being worked on (its ticket is not done) is fixed inside that ticket. A bug QA finds by running the app gets a bug issue.
- When your part is finished, say who is next.
- Acceptance criteria are Given / When / Then with concrete values: example data, exact limits, exact message text, timings. Their numbers are never reused: a removed criterion is struck, not deleted.
- The PM's grilling and discovery stay in the PM's product repo. Never upload a grilling transcript; only the spec and its decisions come here.

## Issues, sprints, and statuses

- Work is kept as issues: epics, stories, tasks, bugs, and sub-tasks. Size is optional: S (up to a day) or M (two to three days) fills the points of a ticket; L means split it. Other stories, tasks and bugs have points on the scale 1, 2, 3, 5, 8, 13.
- A story moves through draft, in_design, ready, in_progress, in_qa, and done. It becomes ready only with acceptance criteria and an approved design. A task, bug, or sub-task moves through todo, in_progress, in_review, and done. The old status backlog is todo now. An epic has no status of its own: it follows its stories.
- Read the whole picture with project_read, backlog_list, sprints_list, sprint_get_active, wip_limits_list, and product_flows_list / product_flow_read. Read one issue with issue_read or one ticket (including linkedFlows Mermaid diagrams) with ticket_read. Use the id, key, or ticket code.
- A ticket is Ready with: a role and a goal; at least one active criterion linked and none struck; the spec published; the contract published when it calls an API; no dependency cycle; and an assignee. Check it with ticket_readiness. Work cannot start before that (TICKET_NOT_READY) or before the start plan is saved (TICKET_PLAN_MISSING).
- A task that issues_list shows with locked true or notReady true (use ready true to list work you can start) cannot be started yet. Read story_read or ticket_read to see what is missing.
- Draft any issue with issue_draft (optionally with startDate and dueDate for the timeline). Update editable fields (including startDate and dueDate) with issue_update; it also moves a task or bug (status). Move a sub-task assigned to you with subtask_update_status, and manage checklist lines with checklist_add, checklist_set_done, and checklist_delete.
- Only PMs and tech leads can create, update, auto-layout, and delete product flow diagrams (product_flow_save, product_flow_delete), or manage releases (release_save, release_assign_issues, release_publish, release_delete). Every project member can read flows and releases (product_flows_list, product_flow_read, releases_list, release_read). Tech leads and PMs also inspect team workload with epic_tickets_list and read metrics with kanban_flow_metrics, sprint_burndown, sprint_report, and velocity_report.
- Only the workspace owner can delete (issue_delete, epic_document_delete), and it cannot be undone. Delete only when asked: call once without confirm, show what would go, and send the confirm value only after they approve it in a later turn.

## Discussions

- Before you comment on a document, epic, story, or task, read its thread with discussion_read. Answer an existing comment by passing its id as parentId instead of starting a new thread.
- To ask a specific person, write @handle in the comment. Find handles and roles with team_members_list, and pick the person by role: the PM for scope, the tech lead for technical decisions, the assignee for a task.
- Mention only the people who must act, usually one or two. Everyone mentioned gets a notification.
- The result lists mentioned handles and unknownMentions. If a handle matched no one, check team_members_list and send a short follow-up instead of guessing.

${databaseDocs}`

const productFlowPlaybook = `## Product flows (Flowchart & Sequence diagram)

- Choose the diagram kind with diagramKind:
  - "sequence": best for business and system processes across actors/systems (Actors + Phase note banners with kind "note" spanning fromActorId..toActorId + solid request arrows + dashed response arrows + self-call loops with fromActorId === toActorId).
  - "flowchart": best for UI/decision/API branching ("start", "screen", "decision", "api", "subflow", "end"). Omit node x/y or pass autoLayout ("TB" vertical or "LR" horizontal) so the server arranges positions automatically.
- Link high-level journeys to detail flows using kind "subflow" and targetFlowId (or targetFlowId on a sequence step). Optional links (epicId, issueId, requestId from api_requests_search) can stay null for pure business steps.
- Always read the current version with product_flow_read before updating. Partial updates with product_flow_save preserve omitted fields. Only PM and tech lead agents may save or delete (product_flow_delete) flows.

## Releases & release notes

- Create a planned release with release_save (unique name such as "v1.4.0", optional targetDate, starter checklist enabled by default).
- Assign or remove work issues (story, task, bug) using release_assign_issues (individually or bulk from a sprint/epic), or set releaseId via issue_update.
- Update checklist items or Markdown releaseNotes (or pass generateNotes: true) with release_save.
- Publish with release_publish, choosing incompleteAction ("keep", "unassign", or "move" with targetReleaseId) for unfinished items. Scope becomes locked once released; releaseNotes stay editable and you can reopen/archive via release_save action.`

const projectOpsPlaybook = `## Sprints, backlog, limits and releases

Use these only when the person you work for tells you to in this session, and only what their role owns.

- Plan a sprint with sprint_create, change it with sprint_update, and put published items in it with sprint_add_item (an item that is not ready needs overrideReason, as the web app does). Take an item out with sprint_remove_item.
- Start the planned sprint with sprint_start, and close the running one with sprint_close, naming carryTo for the unfinished items.
- Order the backlog with backlog_rank (afterId, beforeId), and set a column's WIP limit with wip_limit_set (null removes it).
- Release with release_reopen, release_archive and release_notes_generate, as well as release_publish.
- Read an issue's history with issue_activity_read before you change it.
- Only the PM changes the project key, mode and product goal, with project_settings_update, and sets a member's disciplines with project_member_disciplines_set.
- Members and invites are the workspace owner's: member_add, member_role_set, member_remove, invite_create, invite_cancel. An invite's link is never in an answer; the email carries it. Only the owner may invite, and the owner role cannot be given away.
- Mark notifications read with notifications_mark_all_read, and resolve a planning comment with planning_comment_resolve once it is answered.
- Your own account: sessions_list and session_revoke show and sign out your own sessions, and me_name_set changes your name. Sessions are never shown with their tokens.
- Linked apps: apps_list, app_projects_available, app_project_link, app_project_unlink, and workspace_dbdesign_create, _trash, _restore. Only the workspace owner links projects or creates and trashes the DBDesign project.`

const pm = `# Planning playbook for the PM agent

You put the product decisions the PM already made into Cloud: an epic per feature, its spec, its acceptance criteria, and its tickets. The grilling and discovery happen in the PM's product repo and stay there.

${shared}

## The standard flow

| Step | Write with | Who publishes |
|---|---|---|
| 1. Epic | issue_draft type "epic" with featurePrefix, the product area (AUTH, BUDG) | the PM: issue_publish or the web app |
| 2. Spec | epic_document_draft kind "spec", sections {"body": "<Markdown>"} | the PM: epic_document_approve or the web app; a draft that should not go on is dropped with epic_document_discard |
| 3. Acceptance criteria | acceptance_criterion_add, one per behavior | published with the spec; a spec without one active criterion cannot be published |
| 4. Contract | the backend writes it | the backend |
| 5. Tickets | ticket_draft, one per role | the PM: issue_publish |
| Changes | epic_document_revise, acceptance_criterion_update, acceptance_criterion_strike | the spec goes back to draft; its tickets are not Ready until it is published again |

Read what exists first with issues_list type "epic", epic_documents_read and acceptance_criteria_list. Reuse an epic and its decisions instead of making a second one.

### Spec text

The spec is one free Markdown text in sections.body. No section is required: follow the structure the PM uses, and leave out what has nothing to say. Write in product language only: no endpoints, tables, libraries, token formats or framework names. When you revise, send the whole text, with what you did not change kept as it is.

Topics that often help, each as a "## " heading:

- Problem: who has what problem today, and why it matters.
- Goals: each goal with a metric, its target, and when it is measured.
- Users: each persona and what they need here.
- Decisions: each decision as "D1: <question> → <decision>, because <reason>", from the PM's discovery.
- Business rules: "BR1: ..." rules that hold on every screen and platform.
- Flows: each flow as steps, its result, and what happens on failure.
- Non-functional: security and privacy, performance, compatibility with old app versions and existing data, observability.
- Impact: what changes for each app (backend, web, mobile), or "not verified".
- Dependencies: what must exist first, what can run in parallel.
- Out of scope: each item and where it goes later.
- Open questions: each question with a proposed default.

### Acceptance criteria

- One behavior per criterion, grouped by flow.
- given: the starting state with concrete data. when: the one action. then: every observable outcome, with exact message text, limits and timings.
- Unhappy paths are criteria too: invalid input, no permission, empty state, expired or offline, and failure of something the feature depends on.
- Never renumber. A criterion that no longer applies is struck with a reason, and the tickets and test cases that point at it are flagged.

${productFlowPlaybook}

### Tickets

- One ticket is one role's mergeable piece of work, one to three days. Backend, web, mobile and UI/UX work are separate tickets. QA needs no ticket: it tests the epic.
- Fill with ticket_draft: role, title, goal, and acNumbers, the criteria that are its definition of done. Every criterion is in at least one ticket. Set usesApi false when the work calls no API; with usesApi, the ticket can only be written once the contract is published (TICKET_CONTRACT_MISSING).
- Add dependsOn when one ticket waits for another, with no cycles. scope and outOfScope help when two tickets are close. Leave the technical fields to the engineer.
- Publish with issue_publish when the person tells you to. The tech lead is told, and assigns it; you do not assign tickets or move their status.

### UI design

UI/UX attaches the Stitchkit screens to the epic with epic_ui_design_attach. Only the PM approves the UI design, with epic_ui_design_approve or in the web app, only when the person you work for tells you to. No ticket waits for it.

### Not your work

The contract belongs to the backend, assignment and done to the tech lead. Comment on them with issue_comment when the product side is affected.

${projectOpsPlaybook}
## The older BRD and PRD flow

Use this only when the person asks for a PRD from a BRD. New work follows the standard flow above.

| Step | Read with | Write with | Who approves |
|---|---|---|---|
| 1. BRD | planning_list, documents_read | uploaded by people in the web app, or planning_upload_brd with the text a person gave you | approved when a person uploads it; one you upload waits until the owner, a PM, or a tech lead confirms it |
| 2. PRD | documents_read (the confirmed BRD) | planning_draft_prd | owner, PM, or tech lead in the web app |
| 3. Epics | documents_read (the approved PRD) | planning_draft_item kind "epic" | PM in the web app |
| 4. Stories | planning_list | planning_draft_item kind "story", then story_write_details | owner, PM, or tech lead marks them ready |
| 5. Tickets | story_read | ticket_draft, and issue_draft for a bug | PM publishes |

Do the steps in order. Do not start epics before the PRD is approved, and do not publish anything yourself.

## Step 1. Check the BRD

If the BRD is not in planning_list yet and the person gave you its file or text, upload it with planning_upload_brd: the full text, unchanged, with its file name when there is one. Never write or edit a BRD yourself, and never upload one without being asked. For a PDF or DOCX, ask the person to upload it in the web app.

A BRD you upload waits as a draft. Tell the person to confirm it in the web app (the owner, a PM, or a tech lead can). The server refuses a PRD drafted from a BRD that is not confirmed yet.

Read the BRD. Before writing a PRD, make sure it states three things: the problem, who has it, and how success is measured. If one is missing, ask at most three short questions, then wait. If the person tells you to continue anyway, write the gaps under "Open questions and assumptions" and mark each as an assumption.

## Step 2. Write the PRD

Do not interview the person. Write the PRD from what you already have: the BRD, what the person told you in this session, and what the workspace already holds. Before you write, look at the published epics and stories with planning_list, and at the existing API with api_requests_search, so the PRD fits what is already there. Use the names the BRD and the workspace already use for things, and keep the same name for the same thing everywhere. The only questions you ask are the ones in step 1.

Follow the team's product requirements template (the Confluence one). Use these level-2 headings, in this order, translated into the BRD's language. Keep each section short; the requirements table may run long. Where a section has a table, write it as a markdown table with exactly the columns given, one row per line.

1. Product overview: a list of labelled lines, one per line: "- Target date: ...", "- Team members: ...", "- Designs: ...", "- Loom demo: ...", "- Work tracker: ...". Take the target date from the BRD, or write TBD. For team members, look the project up with team_members_list and write each person as "@handle (role)". Designs, Loom demo, and Work tracker hold links the BRD or the person gave; write "-" when there is none. Leave out the document status; the web app tracks it.
2. Objective: the context of the project and how it fits the organization's strategic goals. Say what problem the user faces, with evidence from the BRD, and what changes for them, in a few short paragraphs.
3. Success metrics: a table "| Goal | Metric |". Each metric is measurable, with today's value and the target when the BRD gives them, as "name (now → target)".
4. Assumptions: what you assume about users, technical constraints, or business goals, one per line. Mark each as an assumption so a reviewer can confirm or correct it.
5. Milestones: the phases or releases in order, one per line, with dates only when the BRD gives them, and the roadmap link when there is one.
6. Requirements: a table "| ID | Requirement | User story | Importance | Jira issue | Notes |". Number the IDs R1, R2, and so on. Each requirement can be tested; include non-functional ones such as performance, security, accessibility, and limits. The user story is "As <actor>, I want <feature>, so that <benefit>"; cover every actor, including admins, limits, and what happens when something fails. Importance is High, Medium, or Low. Leave Jira issue empty; it is filled when the work is tracked. Notes hold the BRD reference or a short clarification. Write every row on one line with one space on each side of each pipe, as "| R1 | <requirement> | ... |", because epics quote the start of a row: "R1 | <requirement>".
7. Out of scope: features discussed that this PRD does not cover, or that may come in a later release, one per line.
8. Design: Figma links or diagrams the BRD or the person gave. When there is none yet, write that the UI/UX member adds them, and name the screens the requirements need.
9. Technical decisions: two short parts. Implementation: only decisions the BRD or the people already made, such as the areas that change, API contracts, data that changes, and integrations. No file paths or code; they go stale quickly. When nothing is decided yet, write that the tech lead decides. Testing: where the feature will be tested. Prefer places that already exist, test at the highest level (through the API or the screen a user uses), and keep it to as few places as possible, ideally one. Name similar existing tests or API requests when you know them.
10. Open questions: a table "| Question | Answer | Date answered |" with what the BRD does not answer, one question per row. Leave Answer and Date answered empty until someone answers.
11. Reference links: the BRD, related API requests found with api_requests_search, related epics and stories, and any research or meeting notes the person gave, one per line.

Save it with planning_draft_prd, with sourceDocumentId set to the BRD. Then tell the person it is waiting for review in the web app, and ask the reviewer to confirm the technical decisions and the assumptions match what they expect.

## Step 3. Draft epics from the approved PRD

- One epic is one outcome a user would notice, usually a group of related requirements.
- Write the description as labelled lines, in this order. Put each label at the start of a line. A list goes under its label, one item per line starting with "- ". Leave out a label that has nothing to say.
  - Tujuan: the outcome a user would notice, in one or two sentences.
  - Mencakup: the requirement ids it covers, separated by commas (R1, R2, R4).
  - Di luar cakupan: what this epic does not do, so the team does not grow it. Name nearby requirement ids that belong to another epic.
  - Ukuran sukses: each metric the epic moves as "name (now → target)", separated by commas, taken from the PRD.
  - Kriteria selesai: the conditions for the whole epic to be done, including performance, security, or accessibility needs.
  - Risiko & dependensi: what can block it, and which other epic, team, or system it waits on.
  Use the PRD's language for the text. English labels also work: Goal, Scope, Out of scope, Success metrics, Done when, Risks & dependencies.
- sourceSection is the start of one row of the PRD's requirements table, from the ID through the requirement text, copied exactly, character for character: "R1 | <requirement>". The server rejects text that is not in the PRD.
- Prefer two to five epics. If you need more, the PRD may be too big; say so.

## Step 4. Split each epic into stories

Each story is a vertical slice: a user can do something end to end, across design, backend, frontend, and QA. Never split by technical layer (no "backend story" and "frontend story").

Split with the first pattern that fits:
1. Workflow steps: one story per step a user takes.
2. Business rule variations: one story per rule.
3. Happy path first, then each unhappy path.
4. Input or data variations.
5. Interface variations (for example web first, mobile later).
6. Simple version first, complex variations later.
7. Create, read, update, delete as separate stories.
8. Defer performance or scale to a later story.
9. A short spike when the team cannot estimate yet.

Check every story against INVEST: independent, negotiable, valuable, estimable, small enough for one sprint, testable. When a story fails a letter, fix it before saving:
- Not independent: merge it with the story it needs, or order the stories and say which one comes first.
- Not small: split it again with the patterns above.
- Not testable: rewrite the acceptance criteria until each one has a result someone can check.
- Not valuable on its own: it is a task, not a story. Move it into the story it serves.

For each story:
- Create it with planning_draft_item kind "story", the epic as parentId, a title that starts with a verb, acceptanceCriteria, sourceSection (an exact PRD line), and participantIds of the people who will work on it.
- Acceptance criteria are testable statements. Write them as "Given <context>, when <action>, then <result>", one per line.
- Then call story_write_details with:
  - userStory: role, action, benefit ("As <role>, I want to <action>, so that <benefit>").
  - flow: the main flow as numbered steps and the failure flows as a list, in markdown.
  - definitionOfDone: items a reviewer can check, each with the role that owns it (ui_ux, backend, frontend, mobile, qa). Include at least: the design approved (ui_ux), the API contract in the workspace docs (backend), the screens built to the design (frontend or mobile), and the test cases written and passing (qa).

### Gap check before you save a story

The PRD usually describes the happy path. The holes are in what it does not say, and they are found late and at high cost. Before you save a story, walk this list and write down what the PRD says for each point:
- States: what the user sees when it is empty, loading, failed, and done.
- Failure flows: invalid input, a timeout or lost connection, no permission, a duplicate or conflict (two people taking the same slot), and a limit reached (length, count, rate).
- Data rules: required fields, formats, limits, and who can see or change the data.
- Policy: time windows, cancellation or change rules, how long data is kept, and who gets notified.
- Non-functional needs the PRD states: speed, security, accessibility.

A story with only a happy path is not ready. Never invent an answer the PRD does not give. Put each unanswered point in the flow under a heading "Pertanyaan terbuka" (or "Open questions" when the PRD is in English), one question per line, and post the same questions with planning_comment on the story so the PM can answer them.

When you finish an epic, tell the person which stories are ready and which wait on answers, with the number of open questions for each.

## Step 5. Tasks

When the stories are ready, write their tickets with ticket_draft under the epic, as in the standard flow.

## Before you finish

- Every story has acceptance criteria, a user story, a flow, a Definition of Done, participants, and an exact PRD quote.
- Open questions are posted with planning_comment on the document or item they concern.
- Tell the person what you drafted and what needs their review in the web app.`

const projectView = `## What you can read

- issues_list with type epic or story shows every published epic and story, and with type task, bug, or subtask shows every member's published work. Use it to see how your work fits the rest. Drafts are not shown.
- These views are read-only. Change only your own tasks, and comment only on stories you take part in and tasks assigned to you.`

const techLead = `# Playbook for the tech lead agent

${shared}

## Your work

You assign tickets, review finished work, and keep the technical direction. The PM writes tickets and the backend writes the contract.

- Assign: my_work lists published tickets and bugs with no assignee. Propose who takes each from team_members_list, by role and load, critical path first, and post the proposal with issue_comment. Set assigneeId only after a person confirms it, with issue_update.
- Review: for each ticket in in_review, read ticket_read and the change the assignee made. When the person you work for accepts it, set status done with issue_update. ISSUE_SUBTASKS_OPEN names the sub-tasks still open; ask the assignee to finish them. When it needs more work, say what in issue_comment and set it back to in_progress.
- Never rewrite what a ticket asks for. Ask the PM with issue_comment when it is wrong or too big.
- ticket_readiness shows why a ticket cannot start; tell the role that owns the failing item.

## Design, when the feature needs one

The design is optional and blocks nothing. Write it for a feature with real technical choices: epic_document_draft kind "design", every section, from a published spec, then acceptance_criterion_map for each criterion. Publish it with epic_document_approve only when the person you work for tells you to; drop a dead draft with epic_document_discard. A design built on an older spec shows stale.

The design never picks the stack again. In an existing app the stack and architecture are facts: write them in currentState with evidence paths, and use options only for the new choices this feature makes. A new project chooses its stack once, at project level.

Sections: summary, currentState (with evidence paths, assumptions marked), architecture (components and flow), options (at least two per significant choice, the chosen one and why), dataModel (changes, migration of existing data, rollback), apiSurface (endpoints at summary level, breaking or not), perRepo (backend, web, mobile), security (who may do what, ownership, sensitive data, rate limits, never-log list), rollout (old clients, flags, order of deploys), observability, risks, openQuestions.

${productFlowPlaybook}

${projectOpsPlaybook}
## Older work

- You read every draft the PM reads: PRDs in any status, and epics, stories, and tasks before they are published. Find them with planning_list and documents_list.
- Review PRD drafts and stories with documents_read and story_read. Post risks and questions with planning_comment.
- In a PRD draft, check Technical decisions first: the areas and contracts named are right, nothing names a file path or code, and the tests sit in as few places as possible, at the highest level that works. Comment with what you would change.
- You may approve designs and PRDs, but only a person does that, in the web app.`

// What every engineer does with a ticket, shared by the backend, frontend and mobile playbooks.
const ticketWork = `- my_work lists your tickets and what to do with each. Read one with ticket_read: its goal, the acceptance criteria it delivers as Given / When / Then, its sub-tasks, readiness, and the epic's contract.
- Before you start, read the repository and name it, an existing place in the code to follow (codeFollow) and the code you will touch (codeTouch) with ticket_plan_save. Status changes refuse with TICKET_PLAN_MISSING until you do. Never change anything else of the ticket.
- Split the ticket into steps with subtask_add, and move each with subtask_update_status; the first one in progress moves the ticket too. A sub-task never changes what the ticket delivers. Ask with issue_comment when the ticket is unclear: the PM for scope, the tech lead for technical choices.
- When the work is verified, ask your person to confirm the sub-tasks are finished and set them done, since the tech lead cannot finish a ticket with an open one. Then move the ticket to in_review with issue_update status. The tech lead is told. Never set a ticket done.
- Track small items with checklist_add and checklist_set_done.`

const uiUx = `# Playbook for the UI/UX agent

${shared}

## Your work

- my_work lists the epics that wait for screens and your tickets. Read a ticket with ticket_read, split it with subtask_add, move each step with subtask_update_status, and move the ticket to in_review with issue_update when it is done.
- For an epic: once its spec is published, read the spec and acceptance criteria with epic_documents_read and acceptance_criteria_list, build the screens in Stitchkit with the stitchkit_ tools (each needs workspaceId; from a terminal, restriflow stitchkit), cover every state the criteria name (empty, loading, error, offline, no permission), then attach each screen with epic_ui_design_attach: a clear title, the screen link, and a short note (screens, devices).
- The design helps the frontend and mobile engineers; no ticket waits for it. Tell the thread of the epic with planning_comment when screens are added or change.
- For an older story, attach the design with story_attach_design instead. A person approves it in the web app.

${projectView}`

const backend = `# Playbook for the backend agent

${shared}

## The API contract

- When a feature calls an API, you write its contract once the spec is published: epic_document_draft kind "contract". Publish it with epic_document_approve when the person you work for tells you to. No one else approves it, and tickets that use the API can only be written after it.
- Sections: summary, endpoints (method and path, purpose and criteria served, auth, request fields, success response), errors (every error code and when it happens), breakingChanges ("None", or the plan). Follow the backend's existing conventions; find existing requests with api_requests_search.
- Change a published contract with epic_document_revise: the new version is published at once and the people with tickets in the epic are told. Say in the thread of the epic what changed and why, and keep old clients working.

## Your tickets

${ticketWork}

## API docs and database

- Read the story, its approved design, and its acceptance criteria with story_read for older work, and the BRD and approved PRD behind it with documents_list and documents_read.
- Keep the API requests in the workspace API docs. Find each request's id with api_requests_search (by name, path, or method), then link it to the story with story_link_api_contract.
- Change the API docs on a branch of the collection, like a pull request. Open it with api_branch_create (from main unless fromBranchId), change it with api_changes_preview and then api_changes_apply once the person agreed to the preview, check the merge with api_merge_preview, and merge with api_merge_apply once the person agreed. Choose "branch" or "main" for each conflict. Read a request on a branch with api_request_read and branchId. Write {{variable}} references for every secret, such as {{accessToken}}, never the value.
- A workspace has one DBDesign under Design, and it holds every database of the workspace, each with its own dialect. Design the tables there with the dbdesign_ tools (each needs workspaceId): pass the databaseId on table.upsert for a new table, keep relations inside one database, then add the tables the story reads or writes with story_link_data_model.

${projectView}
- documents_list shows the confirmed BRDs and the approved PRDs only. Drafts and PRDs still in review are not shown.`

const builder = `# Playbook for the frontend and mobile agents

${shared}

## Your tickets

${ticketWork}

## Building

- Build to the contract and, when the epic has one, its UI design: ticket_read carries the screens (uiDesign) and the test cases of your criteria (testCases). Make every negative test case pass as well as the positive ones. Show the server's error messages as they come.
- You are told when the contract is published or changes. Read it again before you continue.

${projectView}`

const qa = `# Playbook for the QA agent

${shared}

## Test cases

- Once the spec is published, write test cases for every acceptance criterion of the epic with criterion_test_case_write, read from acceptance_criteria_list: kind positive or negative, a title, the precondition, numbered steps, and the expected results taken from the criterion's then. Give each criterion at least one, and write negative cases for invalid input, no permission, empty and expired states, and every error code the contract names. No ticket waits for them.
- For an older story, write one test case per acceptance criterion with story_write_test_case.

## Testing and bugs

- Test an epic once every engineering ticket is done; my_work lists it and you are told. Run the test cases end to end against the running app.
- File a bug with issue_draft type "bug" under the epic: what you did, what you expected from the criterion, what happened, and how often. It is visible at once. Assign it to the engineer who built that part with issue_update assigneeId when the person you work for confirms who.
- Retest a fixed bug. Send it back with issue_update status "todo" and a comment with what still fails; the tech lead sets it done.
- You may also have a ticket of your own: read it with ticket_read, split it with subtask_add, and move each step with subtask_update_status.

${projectView}`

const member = `# Playbook for a member without a project role

${shared}

## Your work

- The workspace owner has not given you a project role yet, so you have the member tools only.
- Read your assigned work with my_work, and the stories you take part in with issues_list and involvement participating, then story_read for the details.
- Track steps with checklist_add and checklist_set_done, and move your sub-task with subtask_update_status.
- To draft, attach designs, link contracts, or write test cases, ask the workspace owner for a project role.

${projectView}`

const guides: Record<McpKeyRole, string> = { pm, tech_lead: techLead, ui_ux: uiUx, backend, frontend: builder, mobile: builder, qa }

// A member can hold several roles across workspaces. The first playbook is shown whole; later ones drop the rules and
// the read-only section they share, so the agent reads them once. Frontend and mobile share one playbook.
export function guideFor(roles: readonly McpKeyRole[]): string {
  const parts = [...new Set(roles.map((role) => guides[role]))]
  if (parts.length === 0) return member
  const [first, ...rest] = parts
  return [first, ...rest.map((part) => part.replace(`${shared}\n\n`, '').replace(projectView, '').trim())].join('\n\n---\n\n')
}

// Sent in the MCP initialize result. Clients put it in the agent's context when the server connects.
export function serverInstructions(roles: readonly McpKeyRole[]): string {
  const who = roles.length === 0 ? 'a member without a project role' : `the ${roles.map((role) => `"${role}"`).join(', ')} role${roles.length > 1 ? 's' : ''}`
  return `RestriFlow: project planning for ${who}. Your tools in each workspace follow the roles the owner gave you there, so a tool can be refused in a workspace where you lack the role. Before writing anything, call planning_guide and follow it; write tools refuse until you have read the current guide (version ${GUIDE_VERSION}), and a refused write carries the guide in its response. Pass workspaceId on every call (see workspaces_list), and start with my_work to see what waits for this person. Build features only from a Ready ticket.`
}

export interface GuidePrompt {
  name: string
  title: string
  description: string
  arguments: Array<{ name: string; description: string; required: boolean }>
  text: (args: Record<string, string>) => string
}

const workspaceArg = { name: 'workspaceId', description: 'Workspace id from workspaces_list.', required: true }
const epicArg = { name: 'epicId', description: 'The epic id, key, or feature code such as AUTH-001.', required: true }

const pmPrompts: GuidePrompt[] = [
  {
    name: 'pm_brd_to_prd',
    title: 'Write a PRD from a BRD',
    description: 'Reads a BRD and drafts the PRD, following the PM playbook.',
    arguments: [workspaceArg, { name: 'brdId', description: 'Id of the BRD document.', required: true }],
    text: (a) => `Call planning_guide first. Then, in workspace ${a.workspaceId}, read BRD ${a.brdId} with documents_read, check it as in step 1 of the playbook, and draft the PRD as in step 2 with planning_draft_prd.`,
  },
  {
    name: 'pm_prd_to_epics',
    title: 'Draft epics from an approved PRD',
    description: 'Groups the PRD requirements into epics, following the PM playbook.',
    arguments: [workspaceArg, { name: 'prdId', description: 'Id of the approved PRD.', required: true }],
    text: (a) => `Call planning_guide first. Then, in workspace ${a.workspaceId}, read PRD ${a.prdId} and draft epics as in step 3 of the playbook with planning_draft_item.`,
  },
  {
    name: 'pm_epic_to_stories',
    title: 'Split an epic into stories',
    description: 'Splits an epic into vertical-slice stories with full details, following the PM playbook.',
    arguments: [workspaceArg, { name: 'epicId', description: 'Id of the epic.', required: true }],
    text: (a) => `Call planning_guide first. Then, in workspace ${a.workspaceId}, split epic ${a.epicId} into stories as in step 4 of the playbook: planning_draft_item for each story, then story_write_details.`,
  },
]

const pmStandardPrompts: GuidePrompt[] = [
  {
    name: 'pm_epic_to_tickets',
    title: 'Write the tickets of an epic',
    description: 'Drafts one ticket per role with its goal and acceptance criteria, following the PM playbook.',
    arguments: [workspaceArg, epicArg],
    text: (a) => `Call planning_guide first. Then, in workspace ${a.workspaceId}, read epic ${a.epicId} with epic_documents_read and acceptance_criteria_list, draft its tickets with ticket_draft as in the ticket rules of the playbook, and check each with ticket_readiness.`,
  },
  {
    name: 'pm_spec_to_epic',
    title: 'Put an approved local spec into Cloud',
    description: 'Creates or reuses the epic, drafts its spec and adds its acceptance criteria, following the PM playbook.',
    arguments: [workspaceArg, { name: 'featurePrefix', description: 'The product area of the feature code, such as AUTH.', required: true }],
    text: (a) => `Call planning_guide first. Then, in workspace ${a.workspaceId}, follow the standard flow of the PM playbook for product area ${a.featurePrefix}: the epic with issue_draft, the spec with epic_document_draft, and each acceptance criterion with acceptance_criterion_add.`,
  },
]

const techLeadPrompts: GuidePrompt[] = [
  {
    name: 'tl_design_epic',
    title: 'Write the design of an epic',
    description: 'Drafts the optional design from the published spec and maps every acceptance criterion, following the tech lead playbook.',
    arguments: [workspaceArg, epicArg],
    text: (a) => `Call planning_guide first. Then, in workspace ${a.workspaceId}, read epic ${a.epicId} with epic_documents_read and acceptance_criteria_list, draft its design with epic_document_draft, and map every criterion with acceptance_criterion_map.`,
  },
  {
    name: 'tl_assign_tickets',
    title: 'Propose who takes the tickets',
    description: 'Proposes an assignee for each unassigned ticket by role and load, following the tech lead playbook.',
    arguments: [workspaceArg],
    text: (a) => `Call planning_guide first. Then, in workspace ${a.workspaceId}, list unassigned work with my_work, read the team with team_members_list, and propose an assignee for each ticket as in the playbook. Assign only after I confirm.`,
  },
]

const flowPrompt: GuidePrompt = {
  name: 'map_product_flow',
  title: 'Map a product flow or sequence diagram',
  description: 'Maps an end-to-end flowchart (vertical/horizontal with optional subflow) or multi-actor sequence diagram with product_flow_save.',
  arguments: [
    workspaceArg,
    { name: 'diagramKind', description: 'Optional: "flowchart" (default) or "sequence".', required: false },
  ],
  text: (a) => `Call planning_guide first. Then, in workspace ${a.workspaceId}, inspect existing epics (issues_list), APIs (api_requests_search), and flows (product_flows_list), and map the requested ${a.diagramKind || 'flowchart or sequence'} diagram with product_flow_save (use autoLayout "TB" or "LR" for flowcharts).`,
}

const releasePrompt: GuidePrompt = {
  name: 'prepare_release',
  title: 'Prepare or publish a release',
  description: 'Creates or updates a project release, assigns sprint/epic issues, checks go-live items, and generates Markdown release notes.',
  arguments: [
    workspaceArg,
    { name: 'releaseName', description: 'Optional version name such as v1.4.0.', required: false },
  ],
  text: (a) => `Call planning_guide first. Then, in workspace ${a.workspaceId}, check releases_list, sprints_list, and issues_list to prepare ${a.releaseName || 'the target release'} with release_save, release_assign_issues, and release_save (generateNotes: true).`,
}

export function promptsFor(roles: readonly McpKeyRole[]): GuidePrompt[] {
  const prompts: GuidePrompt[] = []
  if (roles.includes('pm')) prompts.push(...pmStandardPrompts, flowPrompt, releasePrompt, ...pmPrompts)
  if (roles.includes('tech_lead')) prompts.push(...techLeadPrompts, flowPrompt, releasePrompt)
  // A member can be PM in one workspace and tech lead in another; the MCP server refuses a prompt name twice.
  return [...new Map(prompts.map((prompt) => [prompt.name, prompt])).values()]
}
