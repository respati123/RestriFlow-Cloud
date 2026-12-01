// The names of the DBDesign MCP tools, as its catalog lists them. The catalog test checks each has a category. The copy is here
// so CI, which does not check out the DBDesign repository, can run the check. When the DBDesign repository sits beside this one,
// the test also checks that this list still matches its catalog.
export const DBDESIGN_TOOL_NAMES: readonly string[] = [
  'dbdesign_projects_list',
  'dbdesign_projects_trash',
  'dbdesign_project_create',
  'dbdesign_project_get',
  'dbdesign_project_rename',
  'dbdesign_project_trash',
  'dbdesign_project_restore',
  'dbdesign_project_invite',
  'dbdesign_diagram_apply',
  'dbdesign_sql_export',
]
