import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { toast } from '@/components/ui/toast'
import { ApiError } from '@/lib/api'
import i18n from '@/shared/i18n'
import type { ApiNode, AppNotification, WorkspaceSection } from '../models/portal.model'
import { portalService as service } from '../services/portal.service'
import { notificationMessage } from '../utils/notification-message.utils'
import { findRequestById, type PortalRoute, readRoute, routeUrl, type WorkspacePage } from '../utils/portal-route'
import { portalKeys } from './portal.keys'
import { useAdminUsersViewModel } from './use-admin-users.viewmodel'
import { useAdminWorkspacesViewModel } from './use-admin-workspaces.viewmodel'
import { useAutoAcceptInvite } from './use-auto-accept-invite'
import { useMcpKeysViewModel } from './use-mcp-keys.viewmodel'
import { useNotificationsViewModel } from './use-notifications.viewmodel'
import { usePortalRealtime } from './use-portal-realtime'
import { useProjectsViewModel } from './use-projects.viewmodel'
import { useWorkspaceSettingsViewModel } from './use-workspace-settings.viewmodel'
import { useWorkspaceTeamViewModel } from './use-workspace-team.viewmodel'

function subscribeLocation(onStoreChange: () => void) {
  window.addEventListener('popstate', onStoreChange)
  window.addEventListener('portal-locationchange', onStoreChange)
  return () => {
    window.removeEventListener('popstate', onStoreChange)
    window.removeEventListener('portal-locationchange', onStoreChange)
  }
}

function getLocationSnapshot() {
  return `${window.location.pathname}${window.location.search}`
}

// Workspace tabs the user has opened, per workspace id. Session storage keeps them across a reload.
const OPEN_TABS_KEY = 'portal.openTabs'
type OpenTabs = Record<string, WorkspacePage[]>

function readOpenTabs(): OpenTabs {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(OPEN_TABS_KEY) ?? '{}')
    return parsed !== null && typeof parsed === 'object' ? (parsed as OpenTabs) : {}
  } catch {
    return {}
  }
}

// A page opened by URL or reload never goes through navigate, so its tab is recorded here.
function readOpenTabsFor(route: PortalRoute): OpenTabs {
  const tabs = readOpenTabs()
  if (route.page !== 'workspace') return tabs
  const list = tabs[route.workspaceId] ?? []
  if (list.includes(route.tab)) return tabs
  const next = { ...tabs, [route.workspaceId]: [...list, route.tab] }
  writeOpenTabs(next)
  return next
}

function writeOpenTabs(tabs: OpenTabs) {
  try {
    sessionStorage.setItem(OPEN_TABS_KEY, JSON.stringify(tabs))
  } catch {
    // Storage can be full or blocked; the tabs then last only until the next reload.
  }
}

export function usePortalViewModel() {
  const client = useQueryClient()
  const params = new URLSearchParams(location.search)
  const [pendingInviteToken, setPendingInviteToken] = useState(location.pathname === '/invite' ? (params.get('token') ?? '') : '')
  const [mode, setMode] = useState(
    location.pathname === '/join' ? 'register' : location.pathname.includes('reset-password') ? 'reset' : 'login',
  )
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  // The URL is the source of truth for the section, the workspace, the selected request, and the history branch.
  const currentLocation = useSyncExternalStore(subscribeLocation, getLocationSnapshot, () => '/')
  const route = useMemo<PortalRoute>(() => {
    const queryIdx = currentLocation.indexOf('?')
    const pathname = queryIdx >= 0 ? currentLocation.slice(0, queryIdx) : currentLocation
    const searchStr = queryIdx >= 0 ? currentLocation.slice(queryIdx) : ''
    return readRoute(pathname, searchStr)
  }, [currentLocation])
  // Sample data is not in the workspace, so its selection stays in memory.
  const [sampleSelected, setSampleSelected] = useState<ApiNode | null>(null)
  const [search, setSearch] = useState('')
  const [name, setName] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [tabsByWorkspace, setTabsByWorkspace] = useState<OpenTabs>(() => readOpenTabsFor(route))
  // A commit is picked on one URL. Any move away, browser Back and Forward included, drops the pick.
  const [commitPick, setCommitPick] = useState<{ at: string; id: string } | null>(null)
  const selectedCommitId = commitPick?.at === currentLocation ? commitPick.id : null
  const setSelectedCommitId = (id: string | null) => setCommitPick(id ? { at: currentLocation, id } : null)
  const workspaceId = route.page === 'workspace' ? route.workspaceId : ''
  const designProjectId = route.page === 'workspace' ? route.designProjectId : undefined
  const docsTableId = route.page === 'workspace' ? route.tableId : undefined
  // The current tab always shows, even when the stored list has not seen it yet (a link or Back).
  const currentTab = route.page === 'workspace' ? route.tab : null
  const storedTabs = workspaceId ? (tabsByWorkspace[workspaceId] ?? []) : []
  const workspaceTabs = currentTab && !storedTabs.includes(currentTab) ? [...storedTabs, currentTab] : storedTabs
  const designScreenId = route.page === 'workspace' ? route.screenId : undefined
  // Opening a project pushes history; following the selected screen only replaces the URL, so Back leaves the editor.
  const openDesign = (designProjectId: string | undefined, screenId?: string, replace = false) => {
    if (route.page === 'workspace')
      navigate({ page: 'workspace', workspaceId: route.workspaceId, tab: 'design-ui', designProjectId, screenId }, replace)
  }
  const setDocsTable = (tableId: string | undefined) => {
    if (route.page === 'workspace') navigate({ ...route, tableId })
  }
  const tab: WorkspaceSection = route.page === 'workspace' ? route.tab : route.page === 'account' ? route.section : 'overview'

  const me = useQuery({ queryKey: portalKeys.me, queryFn: service.me, staleTime: 300000, retry: false })
  const authenticated = me.isSuccess
  // A notification that arrives while the app is open pops up as a toast; clicking it opens what it is about.
  // Opens the page a notification names, with the project and issue in its link. Every notification opens through here.
  const openNotification = (notification: AppNotification) => {
    // Notifications made before links named the issue keep its id in their data, so they open the issue too.
    const issueId = typeof notification.data?.issueId === 'string' ? notification.data.issueId : ''
    const named = notification.link.includes('issue=') || !issueId
    const link = named
      ? notification.link
      : `${notification.link}${notification.link.includes('?') ? '&' : '?'}issue=${encodeURIComponent(issueId)}`
    const [path, query] = link.split('?')
    const search = query ? `?${query}` : ''
    navigate(readRoute(path, search), false, search)
  }
  const realtime = usePortalRealtime(authenticated, me.data?.id, (notification) =>
    toast.notify(notificationMessage(i18n.t, notification), {
      onOpen: () => {
        openNotification(notification)
        notifications.markRead.mutate(notification.id)
      },
    }),
  )
  const auth = useMutation({
    meta: { silent: true },
    mutationFn: () => service.authenticate(mode, formEmail, password, params.get('token') ?? ''),
    onSuccess: async () => {
      setPassword('')
      await client.invalidateQueries({ queryKey: portalKeys.me })
    },
  })
  // An invite link fixes the address: it is the one the invitation was sent to, so the form shows it and does not take another.
  const inviteToken = mode === 'register' ? (params.get('token') ?? '') : ''
  const invite = useQuery({
    queryKey: portalKeys.authInvite(inviteToken),
    queryFn: () => service.inviteEmail(inviteToken),
    enabled: !!inviteToken,
    retry: false,
    staleTime: Infinity,
  })
  const formEmail = invite.data ?? email
  const workspaces = useInfiniteQuery({
    queryKey: portalKeys.workspaces,
    queryFn: ({ pageParam }) => service.workspaces(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled: authenticated,
    staleTime: 30000,
  })
  const items = workspaces.data?.pages.flatMap((page) => page.items) ?? []
  const snapshot = useQuery({
    queryKey: portalKeys.detail(workspaceId, 'snapshot'),
    queryFn: () => service.snapshot(workspaceId),
    enabled: authenticated && !!workspaceId,
    staleTime: 30000,
  })
  // Keeps the tab being left and the tab being opened, so each one stays in the tab bar.
  const rememberTabs = (id: string, tabs: WorkspacePage[]) =>
    setTabsByWorkspace((prev) => {
      const list = prev[id] ?? []
      const added = tabs.filter((tab) => !list.includes(tab))
      if (added.length === 0) return prev
      const next = { ...prev, [id]: [...list, ...added] }
      writeOpenTabs(next)
      return next
    })
  // Moves to a route and writes its URL. Browser back/forward updates route via useSyncExternalStore.
  // search keeps the query of a link the route alone cannot rebuild, such as the project and issue of a notification.
  const navigate = (next: PortalRoute, replace = false, search = '') => {
    const url = `${routeUrl(next)}${search}`
    if (replace) window.history.replaceState({}, '', url)
    else window.history.pushState({}, '', url)
    window.dispatchEvent(new Event('portal-locationchange'))
    if (next.page === 'workspace') {
      const leaving = route.page === 'workspace' && route.workspaceId === next.workspaceId ? [route.tab] : []
      rememberTabs(next.workspaceId, [...leaving, next.tab])
    }
    setSampleSelected(null)
    if (next.page !== 'account' || next.section !== 'mcp-key') mcpKeys.keys.clearSecret()
  }
  const leaveWorkspace = () => {
    navigate({ page: 'directory' })
    setSearch('')
  }
  const openWorkspace = (id: string) => {
    setSelectedCommitId(null)
    navigate(id ? { page: 'workspace', workspaceId: id, tab: 'overview' } : { page: 'directory' })
    setSearch('')
  }
  // Closing the open tab moves to its left neighbour. The stored list is set last, so the navigation above cannot re-add the closed tab.
  const closeTab = (tab: WorkspacePage) => {
    if (!workspaceId || workspaceTabs.length < 2) return
    const left = workspaceTabs.filter((item) => item !== tab)
    if (tab === currentTab) {
      const index = workspaceTabs.indexOf(tab)
      navigate({ page: 'workspace', workspaceId, tab: left[Math.max(0, index - 1)] })
    }
    setTabsByWorkspace((prev) => {
      const next = { ...prev, [workspaceId]: left }
      writeOpenTabs(next)
      return next
    })
  }
  const setTab = (section: WorkspaceSection) => {
    setSelectedCommitId(null)
    if (
      section === 'mcp-key' ||
      section === 'mcp-catalog' ||
      section === 'admin-mcp-keys' ||
      section === 'admin-users' ||
      section === 'admin-workspaces' ||
      section === 'admin-skills'
    ) {
      navigate({ page: 'account', section })
      return
    }
    if (!workspaceId) return
    navigate({ page: 'workspace', workspaceId, tab: section })
  }
  // The collection tree shows main by default. Picking a branch shows that branch's tree, read only.
  const [treeBranchId, setTreeBranchIdState] = useState('')
  const branchTree = useQuery({
    queryKey: portalKeys.branchTree(workspaceId, treeBranchId),
    queryFn: () => service.branchTree(workspaceId, treeBranchId),
    enabled: authenticated && !!workspaceId && !!treeBranchId && snapshot.data?.usesBranches === true,
    staleTime: 30000,
  })
  const collectionQuery = treeBranchId ? branchTree : snapshot
  const collectionTree = treeBranchId ? (branchTree.data?.tree ?? []) : (snapshot.data?.tree ?? [])
  const selected: ApiNode | null =
    sampleSelected ?? findRequestById(collectionTree, route.page === 'workspace' ? route.requestId : undefined)
  const setSelected = (node: ApiNode | null) => {
    if (route.page !== 'workspace') return
    if (node?.id.startsWith('sample-')) {
      navigate({ page: 'workspace', workspaceId: route.workspaceId, tab: route.tab })
      setSampleSelected(node)
      return
    }
    navigate({ ...route, requestId: node?.id })
  }
  const setBranchId = (value: string) => {
    setSelectedCommitId(null)
    if (route.page === 'workspace') navigate({ ...route, branchId: value }, true)
  }
  const setTreeBranchId = (value: string) => {
    setTreeBranchIdState(value)
    if (route.page === 'workspace') navigate({ ...route, requestId: undefined }, true)
  }
  const openBranchChanges = () => {
    if (route.page !== 'workspace' || !treeBranchId) return
    setSelectedCommitId(null)
    navigate({ page: 'workspace', workspaceId: route.workspaceId, tab: 'history', branchId: treeBranchId })
  }
  const openProjectLink = (search: string) => {
    setSelectedCommitId(null)
    if (workspaceId) navigate({ page: 'workspace', workspaceId, tab: 'projects' }, false, search)
  }
  const workspace = snapshot.data ?? items.find((item) => item.id === workspaceId)
  const team = useWorkspaceTeamViewModel({
    workspaceId,
    authenticated,
    canManage: workspace?.role === 'owner',
    currentUserId: me.data?.id,
    onLeave: leaveWorkspace,
  })
  const history = useInfiniteQuery({
    queryKey: portalKeys.detail(workspaceId, 'history'),
    queryFn: ({ pageParam }) => service.history(workspaceId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled: authenticated && !!workspaceId && snapshot.isSuccess && snapshot.data?.usesBranches !== true,
    staleTime: 30000,
  })
  const requestedBranchId = route.page === 'workspace' ? (route.branchId ?? '') : ''
  const branches = snapshot.data?.branches ?? []
  const branchId = branches.length ? (branches.some((branch) => branch.id === requestedBranchId) ? requestedBranchId : branches[0].id) : ''
  const branchHistory = useInfiniteQuery({
    queryKey: portalKeys.branchHistory(workspaceId, branchId),
    queryFn: ({ pageParam }) => service.branchHistory(workspaceId, branchId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled: authenticated && !!workspaceId && !!branchId && snapshot.data?.usesBranches === true,
    staleTime: 30000,
  })
  const branchDiff = useQuery({
    queryKey: portalKeys.branchDiff(workspaceId, branchId),
    queryFn: () => service.branchDiff(workspaceId, branchId),
    enabled: authenticated && !!workspaceId && !!branchId && snapshot.data?.usesBranches === true,
    staleTime: 30000,
  })
  const selectedCommitDetail = useQuery({
    queryKey: portalKeys.commitDetail(workspaceId, selectedCommitId ?? ''),
    queryFn: () => service.commitDetail(workspaceId, selectedCommitId ?? ''),
    enabled: authenticated && !!workspaceId && !!selectedCommitId,
    staleTime: 300000,
  })
  const parentCommitId = selectedCommitDetail.data?.parentIds?.[0] ?? ''
  const selectedCommitParent = useQuery({
    queryKey: portalKeys.commitDetail(workspaceId, parentCommitId),
    queryFn: () => service.commitDetail(workspaceId, parentCommitId),
    enabled: authenticated && !!workspaceId && !!parentCommitId,
    staleTime: 300000,
  })
  const settings = useWorkspaceSettingsViewModel(workspaceId, leaveWorkspace)
  const mcpKeys = useMcpKeysViewModel({
    authenticated,
    isAdmin: me.data?.isAdmin === true,
    active: tab === 'mcp-key' || tab === 'admin-mcp-keys',
    onKeyPage: route.page === 'account' && route.section === 'mcp-key',
  })
  const notifications = useNotificationsViewModel(authenticated)
  const adminUsers = useAdminUsersViewModel({
    authenticated,
    isAdmin: me.data?.isAdmin === true,
    active: tab === 'admin-users',
    currentUserId: me.data?.id,
  })
  const adminWorkspaces = useAdminWorkspacesViewModel({
    authenticated,
    isAdmin: me.data?.isAdmin === true,
    active: tab === 'admin-workspaces',
    openWorkspace: (id) => openWorkspace(id),
  })
  const projects = useProjectsViewModel({
    workspaceId,
    workspaceRole: workspace?.role,
    currentUserId: me.data?.id,
    authenticated,
    active: tab === 'projects',
    canEdit: workspace?.role === 'owner' || workspace?.role === 'editor',
    location: currentLocation,
  })
  const acceptWorkspaceInvite = useMutation({
    meta: { success: 'toast.inviteAccepted' },
    mutationFn: (token: string) => service.acceptInvite(token),
    onSuccess: async (workspaceResult) => {
      setPendingInviteToken('')
      openWorkspace(workspaceResult.id)
      await client.invalidateQueries({ queryKey: portalKeys.workspaces })
    },
  })
  useAutoAcceptInvite(authenticated, pendingInviteToken, acceptWorkspaceInvite.mutate)
  const create = useMutation({
    meta: { success: 'toast.workspaceCreated' },
    mutationFn: () => service.create(name.trim()),
    onSuccess: async (workspaceResult) => {
      setCreateOpen(false)
      setName('')
      openWorkspace(workspaceResult.id)
      await client.invalidateQueries({ queryKey: portalKeys.workspaces })
    },
  })
  const logout = useMutation({
    mutationFn: service.logout,
    onSuccess: () => {
      acceptWorkspaceInvite.reset()
      client.clear()
      navigate({ page: 'directory' }, true)
      mcpKeys.keys.clearSecret()
    },
  })
  const anonymous = me.error instanceof ApiError && me.error.status === 401
  const changeMode = (value: string) => {
    setMode(value)
    auth.reset()
    setPassword('')
  }
  const retryWorkspaceInvite = () => {
    if (pendingInviteToken) acceptWorkspaceInvite.mutate(pendingInviteToken)
  }
  const dismissWorkspaceInvite = () => {
    setPendingInviteToken('')
    window.history.replaceState({}, '', '/')
    window.dispatchEvent(new Event('portal-locationchange'))
  }

  return {
    me,
    anonymous,
    authenticated,
    mode,
    designProjectId,
    designScreenId,
    openDesign,
    docsTableId,
    setDocsTable,
    changeMode,
    email: formEmail,
    emailLocked: !!invite.data,
    inviteError: invite.error,
    setEmail,
    password,
    setPassword,
    auth,
    workspaces,
    items,
    workspaceId,
    openWorkspace,
    openProjectLink,
    openNotification,
    tab,
    setTab,
    workspaceTabs,
    closeTab,
    search,
    setSearch,
    name,
    setName,
    createOpen,
    setCreateOpen,
    create,
    logout,
    snapshot,
    settings,
    mcpKeys,
    notifications,
    realtime,
    adminUsers,
    adminWorkspaces,
    projects,
    members: team.members,
    team,
    history,
    branches,
    branchId,
    setBranchId,
    treeBranchId,
    setTreeBranchId,
    openBranchChanges,
    collectionQuery,
    collectionTree,
    branchHistory,
    branchDiff,
    selectedCommitId,
    setSelectedCommitId,
    selectedCommitDetail,
    selectedCommitParent,
    pendingInviteToken,
    acceptWorkspaceInvite,
    retryWorkspaceInvite,
    dismissWorkspaceInvite,
    selected,
    setSelected,
  }
}

export type PortalViewModel = ReturnType<typeof usePortalViewModel>
