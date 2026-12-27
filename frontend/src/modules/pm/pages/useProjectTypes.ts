import { useQuery } from '@tanstack/react-query'
import { pmProjectIssueTypeApi } from '../api'

export function useProjectTypes(projectId: string) {
  return useQuery({
    queryKey: ['pm-issue-types', projectId],
    queryFn: () => pmProjectIssueTypeApi.list(projectId),
    enabled: !!projectId,
    retry: false,
    staleTime: 60_000,
  })
}
