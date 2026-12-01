import { useQuery } from '@tanstack/react-query'
import { data, request } from '@/lib/api'
import type { CatalogResponse } from '../utils/mcp-catalog'

// Read only when the page is open and the account is an administrator. The server refuses everyone else.
export function useMcpCatalog(enabled: boolean) {
  return useQuery({
    queryKey: ['portal', 'mcp-catalog'],
    queryFn: async () => data<CatalogResponse>(await request<{ data: CatalogResponse }>('/api/admin/mcp-catalog')),
    enabled,
    staleTime: 60_000,
  })
}
