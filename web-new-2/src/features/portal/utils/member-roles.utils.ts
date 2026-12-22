import type { ProjectDiscipline, WorkspaceRole } from '../models/portal.model'
import { workRules } from './work-rules.utils'

// What a member may do in the open project, from their workspace role and project roles. The owner holds every role and a
// viewer none; the server decides the same way.
export function memberRoles({
  workspaceRole,
  userId,
  disciplines,
}: {
  workspaceRole?: WorkspaceRole
  userId?: string
  disciplines: ProjectDiscipline[]
}) {
  const isOwner = workspaceRole === 'owner'
  const isViewer = workspaceRole === 'viewer'
  const isPm = !isViewer && (isOwner || disciplines.includes('pm'))
  const isTechLead = !isViewer && (isOwner || disciplines.includes('tech_lead'))
  const isApprover = isPm || isTechLead
  const isUiUx = !isViewer && (isOwner || disciplines.includes('ui_ux'))
  const isQa = !isViewer && (isOwner || disciplines.includes('qa'))
  const rules = workRules({
    userId: userId ?? null,
    isPm,
    isTechLead,
    isQa,
    isBackend: !isViewer && (isOwner || disciplines.includes('backend')),
    holds: (role) => role !== null && !isViewer && (isOwner || (disciplines as string[]).includes(role)),
  })
  return { isOwner, isViewer, isPm, isTechLead, isApprover, isUiUx, isQa, rules }
}
