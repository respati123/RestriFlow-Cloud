import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AddPlanningCommentInput, CommentTargetKind, Issue, LinkKind } from '../models/portal.model'
import { projectService } from '../services/project.service'
import { portalKeys } from './portal.keys'

// What the open issue shows around its own fields: its discussion, activity, criteria, links, flows, and the documents and
// designs of its epic. Nothing loads until an issue is open.
export function useOpenIssueViewModel(input: {
  workspaceId: string
  projectId: string
  enabled: boolean
  selectedIssueId: string | null
  selectedIssue: Issue | null
  epicList: Issue[]
}) {
  const { workspaceId, projectId, enabled, selectedIssueId, selectedIssue, epicList } = input
  const client = useQueryClient()

  const selectedCommentKind: CommentTargetKind | null = selectedIssue
    ? selectedIssue.type === 'epic'
      ? 'epic'
      : selectedIssue.type === 'story'
        ? 'story'
        : 'task'
    : null

  const selectedIssueActivity = useQuery({
    queryKey: portalKeys.issueActivity(workspaceId, projectId, selectedIssue?.id ?? ''),
    queryFn: () => projectService.issueActivity(workspaceId, projectId, selectedIssue?.id ?? ''),
    enabled: enabled && !!selectedIssue,
    staleTime: 15000,
  })

  const selectedIssueComments = useQuery({
    queryKey: portalKeys.issueComments(workspaceId, selectedCommentKind ?? 'task', selectedIssue?.id ?? ''),
    queryFn: () => projectService.issueComments(workspaceId, selectedCommentKind ?? 'task', selectedIssue?.id ?? ''),
    enabled: enabled && !!selectedIssue && !!selectedCommentKind,
    staleTime: 10000,
  })

  const addIssueComment = useMutation({
    meta: { success: 'toast.commentPosted' },
    mutationFn: ({ targetKind, targetId, input }: { targetKind: CommentTargetKind; targetId: string; input: AddPlanningCommentInput }) =>
      projectService.addIssueComment(workspaceId, targetKind, targetId, input),
    onSuccess: (_data, variables) => {
      return client.invalidateQueries({ queryKey: portalKeys.issueComments(workspaceId, variables.targetKind, variables.targetId) })
    },
  })

  const resolveIssueComment = useMutation({
    meta: { success: 'toast.commentResolved' },
    mutationFn: ({ commentId }: { commentId: string; targetKind: CommentTargetKind; targetId: string }) =>
      projectService.resolveIssueComment(workspaceId, commentId),
    onSuccess: (_data, variables) => {
      return client.invalidateQueries({ queryKey: portalKeys.issueComments(workspaceId, variables.targetKind, variables.targetId) })
    },
  })

  const selectedTicket = useQuery({
    queryKey: portalKeys.ticket(workspaceId, projectId, selectedIssueId ?? ''),
    queryFn: () => projectService.ticket(workspaceId, projectId, selectedIssueId ?? ''),
    enabled: enabled && !!selectedIssueId && selectedIssue?.isTicket === true,
    staleTime: 10000,
  })

  // What the open ticket shows around its own fields.
  const openIssueId = selectedIssue?.id ?? ''
  const parentId = selectedIssue && selectedIssue.type !== 'epic' ? selectedIssue.parentId : null
  const openEpicId = parentId && epicList.some((epic) => epic.id === parentId) ? parentId : ''

  const selectedIssueCriteria = useQuery({
    queryKey: portalKeys.issueCriteria(workspaceId, projectId, openIssueId),
    queryFn: () => projectService.issueCriteria(workspaceId, projectId, openIssueId),
    enabled: enabled && !!openEpicId,
    staleTime: 15000,
  })

  const selectedIssueLinks = useQuery({
    queryKey: portalKeys.issueLinks(workspaceId, projectId, openIssueId),
    queryFn: () => projectService.issueLinks(workspaceId, projectId, openIssueId),
    enabled: enabled && !!selectedIssue && selectedIssue.type !== 'epic',
    staleTime: 10000,
  })

  const selectedIssueAttachments = useQuery({
    queryKey: portalKeys.issueAttachments(workspaceId, projectId, openIssueId),
    queryFn: () => projectService.issueAttachments(workspaceId, projectId, openIssueId),
    enabled: enabled && !!selectedIssue,
    staleTime: 10000,
  })

  const selectedTicketFlows = useQuery({
    queryKey: portalKeys.ticketFlows(workspaceId, projectId, openIssueId),
    queryFn: () => projectService.ticketFlows(workspaceId, projectId, openIssueId),
    enabled: enabled && selectedIssue?.type === 'task',
    staleTime: 15000,
  })

  const parentEpicDocuments = useQuery({
    queryKey: portalKeys.epicDocuments(workspaceId, projectId, openEpicId),
    queryFn: () => projectService.epicDocuments(workspaceId, projectId, openEpicId),
    enabled: enabled && !!openEpicId,
    staleTime: 15000,
  })

  const parentEpicUiDesigns = useQuery({
    queryKey: portalKeys.epicUiDesigns(workspaceId, projectId, openEpicId),
    queryFn: () => projectService.epicUiDesigns(workspaceId, projectId, openEpicId),
    enabled: enabled && !!openEpicId,
    staleTime: 15000,
  })

  const addIssueLink = useMutation({
    mutationFn: ({ ref, toId, kind }: { ref: string; toId: string; kind: LinkKind }) =>
      projectService.addIssueLink(workspaceId, projectId, ref, toId, kind),
    onSuccess: (_data, variables) => client.invalidateQueries({ queryKey: portalKeys.issueLinks(workspaceId, projectId, variables.ref) }),
  })

  const removeIssueLink = useMutation({
    mutationFn: ({ ref, linkId }: { ref: string; linkId: string }) => projectService.removeIssueLink(workspaceId, projectId, ref, linkId),
    onSuccess: (_data, variables) => client.invalidateQueries({ queryKey: portalKeys.issueLinks(workspaceId, projectId, variables.ref) }),
  })

  const uploadAttachment = useMutation({
    mutationFn: async ({ ref, file }: { ref: string; file: File }) => {
      const contentType = file.type || 'application/octet-stream'
      const presigned = await projectService.presignAttachment(workspaceId, projectId, ref, {
        fileName: file.name,
        contentType,
        sizeBytes: file.size,
      })
      try {
        await projectService.uploadAttachmentFile(presigned.uploadUrl, file, presigned.headers)
      } catch (error) {
        await projectService.deleteAttachment(workspaceId, projectId, ref, presigned.attachment.id).catch(() => undefined)
        throw error
      }
      return projectService.completeAttachment(workspaceId, projectId, ref, presigned.attachment.id)
    },
    onSuccess: (_data, variables) =>
      Promise.all([
        client.invalidateQueries({ queryKey: portalKeys.issueAttachments(workspaceId, projectId, variables.ref) }),
        client.invalidateQueries({ queryKey: portalKeys.issueActivity(workspaceId, projectId, variables.ref) }),
      ]),
  })

  const deleteAttachment = useMutation({
    mutationFn: ({ ref, attachmentId }: { ref: string; attachmentId: string }) =>
      projectService.deleteAttachment(workspaceId, projectId, ref, attachmentId),
    onSuccess: (_data, variables) =>
      Promise.all([
        client.invalidateQueries({ queryKey: portalKeys.issueAttachments(workspaceId, projectId, variables.ref) }),
        client.invalidateQueries({ queryKey: portalKeys.issueActivity(workspaceId, projectId, variables.ref) }),
      ]),
  })

  return {
    selectedCommentKind,
    selectedIssueActivity,
    selectedIssueComments,
    addIssueComment,
    resolveIssueComment,
    selectedTicket,
    selectedIssueCriteria,
    selectedIssueLinks,
    selectedIssueAttachments,
    selectedTicketFlows,
    parentEpicDocuments,
    parentEpicUiDesigns,
    addIssueLink,
    removeIssueLink,
    uploadAttachment,
    deleteAttachment,
  }
}
