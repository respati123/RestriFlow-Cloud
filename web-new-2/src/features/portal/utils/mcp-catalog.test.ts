import { describe, expect, it } from 'vitest'
import { accessOf, type CatalogCategory, type CatalogTool, countsOf, filterTools, groupByCategory, parametersOf } from './mcp-catalog'

const tool = (name: string, category: string, annotations: CatalogTool['annotations'], description = 'Does a thing'): CatalogTool => ({
  app: 'restriflow',
  name,
  title: name.replace(/_/g, ' '),
  description,
  category,
  inputSchema: {
    properties: {
      projectId: { type: 'string', description: 'The project id.' },
      kind: { type: 'string', enum: ['spec', 'prd'] },
    },
    required: ['projectId'],
  },
  annotations,
  roles: ['backend'],
})

const categories: CatalogCategory[] = [
  { id: 'issues', title: 'Issues' },
  { id: 'tickets', title: 'Tickets' },
  { id: 'releases', title: 'Releases' },
]

describe('MCP catalog helpers', () => {
  const read = tool('issue_read', 'issues', { readOnlyHint: true })
  const write = tool('ticket_update', 'tickets', { readOnlyHint: false, destructiveHint: false })
  const destroy = tool('release_delete', 'releases', { readOnlyHint: false, destructiveHint: true }, 'Remove a release for good')

  it('classifies access from the hints', () => {
    expect([read, write, destroy].map(accessOf)).toEqual(['read', 'write', 'destructive'])
  })

  it('lists parameters with type, requirement, and enum values', () => {
    expect(parametersOf(read)).toEqual([
      { name: 'projectId', type: 'string', required: true, description: 'The project id.' },
      { name: 'kind', type: 'string', required: false, values: ['spec', 'prd'] },
    ])
  })

  it('matches a query across name, title, and description, and combines it with access and category', () => {
    expect(filterTools([read, write, destroy], 'REMOVE', 'all')).toEqual([destroy])
    expect(filterTools([read, write, destroy], '  ticket   update ', 'all')).toEqual([write])
    expect(filterTools([read, write, destroy], 'issue', 'read')).toEqual([read])
    expect(filterTools([read, write, destroy], '', 'destructive')).toEqual([destroy])
    expect(filterTools([read, write, destroy], '', 'all', 'tickets')).toEqual([write])
  })

  it('groups tools under their categories, in the category order, and skips empty groups', () => {
    const groups = groupByCategory([destroy, read, write], categories)
    expect(groups.map((group) => group.category.id)).toEqual(['issues', 'tickets', 'releases'])
    expect(groupByCategory([read], categories).map((group) => group.category.id)).toEqual(['issues'])
  })

  it('counts each access kind', () => {
    expect(countsOf([read, write, destroy])).toEqual({ total: 3, read: 1, write: 1, destructive: 1 })
  })
})
