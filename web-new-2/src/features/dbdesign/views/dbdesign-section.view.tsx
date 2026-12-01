import { routeUrl } from '@/features/portal/utils/portal-route'
import { DbdesignEditor } from './dbdesign-editor.view'
import { DbdesignProjects } from './dbdesign-projects.view'

// Moves to another portal address and tells the portal to re-read it, the same way the portal's own navigation does.
function go(url: string) {
  window.history.pushState({}, '', url)
  window.dispatchEvent(new Event('portal-locationchange'))
}

// The Database · DBDesign section of a workspace: the diagram list, or the editor for one diagram.
export function DbdesignSection({ workspaceId, projectId }: { workspaceId: string; projectId?: string }) {
  const sectionUrl = routeUrl({ page: 'workspace', workspaceId, tab: 'design-database' })
  if (projectId) {
    return <DbdesignEditor projectId={projectId} onBack={() => go(sectionUrl)} />
  }
  return <DbdesignProjects onOpen={(id) => go(`${sectionUrl}/${encodeURIComponent(id)}`)} />
}
