const identifierParents = new Set(['workspaces', 'members', 'invites', 'history', 'restore', 'projects', 'issues', 'sprints', 'checklist', 'links', 'attachments', 'items'])

// Ids are UUIDs, hashes, or issue keys, so a segment with a digit is one. Fixed route words have none.
export function routeLabel(path: string): string {
  const segments = path.replace(/\/+$/, '').split('/')
  return segments
    .map((segment, index) => ((index > 0 && identifierParents.has(segments[index - 1])) || /\d/.test(segment) ? ':id' : segment))
    .join('/')
}
