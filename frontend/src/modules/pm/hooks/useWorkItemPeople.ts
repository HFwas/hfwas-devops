import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { userAuthApi } from '@/modules/user/api'
import { asId } from '@/modules/pm/utils/id'

/** One directory per project, shared by list, detail and all board columns. */
export function useWorkItemPeople(projectId?: string | null, enabled = true) {
  const { data, isLoading } = useQuery({
    queryKey: ['pm-list-users', projectId],
    queryFn: () => userAuthApi.userOptions(),
    enabled: Boolean(projectId) && enabled,
  })
  return useMemo(() => {
    const users = data ?? []
    return { users, isLoading, usersById: new Map(users.map(user => [asId(user.id), user])) }
  }, [data, isLoading])
}
