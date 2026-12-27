import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, NavLink, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { useProjectTypes } from './useProjectTypes'

export function SettingsHeading({ projectId, typeCode, children }: {
  projectId: string
  typeCode: string
  children?: ReactNode
}) {
  const types = useProjectTypes(projectId)
  const [params] = useSearchParams()
  const q = params.get('q')
  const base = '/pm/projects/' + projectId + '/settings/'
  const back = new URLSearchParams({ type: typeCode })
  if (q) back.set('q', q)
  const suffix = encodeURIComponent(typeCode) + (q ? '?' + new URLSearchParams({ q }) : '')
  return (
    <>
      <div className="flex items-center gap-3">
        <Button asChild variant="secondary" size="icon" className="size-8 shrink-0">
          <Link aria-label="返回事项类型" to={base + 'issue-types?' + back}><ArrowLeft /></Link>
        </Button>
        <h1 className="truncate text-lg font-semibold">{types.data?.find(t => t.code === typeCode)?.name || typeCode}</h1>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b">
        <nav aria-label="事项类型配置" className="flex gap-6 text-sm">
          {[['fields', '字段'], ['workflow', '工作流']].map(([key, label]) => (
            <NavLink key={key} to={base + key + '/' + suffix}
              className="flex h-11 items-center border-b-2 border-transparent text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:font-semibold aria-[current=page]:text-foreground">
              {label}
            </NavLink>
          ))}
        </nav>
        {children}
      </div>
    </>
  )
}
