# Agent kit

The templates that tell AI agents how to work on one role in one workspace: the persona, the rules, the skills, and the workflows. Admins write the defaults. Workspace owners override them or add their own. Members install a role's bundle into a repository.

## Language

**Kit**:
All templates in the agent kit: the defaults and each workspace's own items.
_Avoid_: Package, template set

**Role**:
One function in the team, such as PM, backend, or QA. A role has one persona, its rules, and its skills and workflows.
_Avoid_: Agent, bot, profile

**Persona**:
The `AGENTS.md` (or `CLAUDE.md`) of a role. It says who the agent is and what it owns.
_Avoid_: System prompt, prompt

**Rule**:
A standing instruction that every session loads. A role's rules file holds its own rules and, under a heading, the rules of the stacks the workspace picked. Common keeps its own file.
_Avoid_: Guideline, policy

**Common**:
The rules every role loads. Common is not a role and has no persona. A role's rules can add to Common but cannot remove it.
_Avoid_: Shared role, global role

**Skill**:
A task instruction the agent loads when the task fits, or when someone calls it by name.
_Avoid_: Tool (an MCP tool is a different thing)

**Workflow**:
A sequence of steps that a person starts by typing `/rf-<role>-<name>`. A workflow uses skills.
_Avoid_: Command, recipe

**Stack**:
A technology choice, such as Go, Bun, or Node.js, with the rules that apply to it. A workspace picks the stacks it uses.
_Avoid_: Framework, language

**Override**:
A workspace's own item that replaces the default item with the same name, as a whole item and never file by file.
_Avoid_: Patch, fork

## Places

**Workspace**:
A team's space in RestriFlow, such as PARI. It holds the tickets, documents, DBDesign, and Design projects, and the kit its agents follow. The owner has every right in the workspace. The word "project" in conversation means the workspace.
_Avoid_: Tenant, org

**Repository**:
A code repository that belongs to one workspace. A workspace can have several. The kit is installed into one repository at a time.
_Avoid_: Project

**Design project**:
A set of screens, components, and tokens made in Stitchkit. It belongs to exactly one workspace, and a workspace can have many. The workspace owner and UI/UX members change and delete it. Deleting the workspace moves its Design projects to the trash.
_Avoid_: Project, design file

## Delivery

**Bundle**:
The files one role installs into one repository: its persona, rules, skills, and workflows, merged with the workspace's overrides and items, the chosen stacks, and Common.
_Avoid_: Package

**Install**:
Writing a bundle into a repository, with the CLI or by hand from a download. An install belongs to one workspace, and the agent in that repository cannot reach another workspace through it.
_Avoid_: Deploy, sync

**Draft**:
The version of an item that an admin or workspace owner is still editing. Agents and downloads never see a draft.
_Avoid_: Work in progress, staging

**Notice**:
A message to a workspace owner that a default role changed under an override. The workspace keeps its own text. The notice clears when the owner publishes.
_Avoid_: Alert, warning

**Publish**:
Making the current drafts live. It raises the Version of each affected role and makes the update available to agents and downloads. An admin publishes the defaults. An owner publishes the workspace's own items alone, with no second approval.
_Avoid_: Release, deploy

**Update**:
Replacing the files of an installed bundle with a newer version of the kit. Only files whose content changed are written.
_Avoid_: Upgrade, sync

**Version**:
A role's number within one workspace, raised when its effective published content changes: persona, rules, skills, or workflows. A workspace's own override counts, and a default that the workspace overrides does not. An installed agent compares its version through MCP at the start of a session and tells the person when a newer one exists. Version history is kept, so an older version can be installed again.
_Avoid_: Revision, release
