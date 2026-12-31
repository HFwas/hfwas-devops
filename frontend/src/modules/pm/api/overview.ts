import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { get, post } from '@/shared/api/request'
import { useAuthStore } from '@/stores/auth'

export const projectStatuses = {
  planned: '未开始',
  active: '进行中',
  completed: '已完成',
} as const

export type ProjectStatus = keyof typeof projectStatuses
export type OverviewUpdate =
  | { name: string; description: string; status: ProjectStatus }
  | { status: ProjectStatus }
  | { announcement: string }

export interface ProjectActivity {
  id: string
  actorId: string | null
  actorName: string
  createTime: string
  summary: string
  itemId: string | null
  itemKey: string | null
  itemTitle: string | null
}

export interface ProjectOverview {
  id: string
  tenantId: string
  code: string
  name: string
  description: string | null
  creatorName: string | null
  createTime: string
  status: ProjectStatus
  announcement: string
  writable: boolean
  metrics: Record<'requirement' | 'bug' | 'task', { count: number; overdue: number }>
  activities: ProjectActivity[]
}

export function useProjectOverview(projectId?: string) {
  const tenantId = useAuthStore(s => s.activeTenantId)
  const version = useAuthStore(s => s.tenantVersion)
  const user = useAuthStore(s => s.user)
  return useQuery({
    queryKey: ['pm-overview', projectId, tenantId, version, user?.id ?? user?.username],
    queryFn: () => get<ProjectOverview>(`/pm/projects/${projectId}/overview`),
    enabled: Boolean(projectId && user),
    retry: false,
  })
}

export function useOverviewUpdate(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (patch: OverviewUpdate) => post<void>(`/pm/projects/${id}/overview`, patch),
    onSuccess: async (_, patch) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['pm-overview', id] }),
        client.invalidateQueries({ queryKey: ['pm-project', id] }),
        'name' in patch && client.invalidateQueries({ queryKey: ['pm-projects'] }),
      ])
    },
  })
}
