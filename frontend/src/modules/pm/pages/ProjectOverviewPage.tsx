import { Fragment, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import dayjs from 'dayjs'
import { Bug, FileText, Layers, ListTodo, Pencil, Settings, Star, Users } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { EmptyState } from '@/components/console/EmptyState'
import { ErrorState } from '@/components/console/ErrorState'
import { NoPermissionState } from '@/components/console/NoPermissionState'
import { PageHeader } from '@/components/console/PageHeader'
import { OverviewMetricCards } from '@/components/console/ResourceOverview'
import { StatusIcon } from '@/components/console/StatusIcon'
import { STATUS_TONE_CLASS } from '@/components/console/status'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { tenantMemberApi } from '@/modules/user/api'
import { isApiError } from '@/shared/errors/apiError'
import { isForbiddenCode, ResultCode } from '@/shared/errors/resultCode'
import { useAuthStore } from '@/stores/auth'
import {
  projectStatuses, useOverviewUpdate, useProjectOverview, type ProjectActivity, type ProjectOverview,
} from '../api/overview'
import { ALL_ITEMS_CODE, projectItemsPath } from '../nav'
import { resolveRouteProjectId } from '../utils/projectRoute'
import { AnnouncementDialog, EditOverviewDialog, InviteMemberDialog, ProjectStatusSelect } from './ProjectOverviewDialogs'

const card = 'min-w-0 rounded-lg p-5'
const heading = 'flex min-h-6 flex-wrap items-center justify-between gap-2'
const link = 'text-[13px] font-medium text-primary hover:underline'

function denied(error: Error) {
  return isApiError(error) && (error.code === ResultCode.PROJECT_ACCESS_DENIED || isForbiddenCode(error.code))
}

export function ProjectOverviewPage() {
  const id = resolveRouteProjectId(useParams().projectId)
  const overview = useProjectOverview(id ?? undefined)
  const user = useAuthStore(s => s.user)
  if (overview.isSuccess && user) {
    const identity = JSON.stringify([user.id ?? user.username, overview.data.tenantId, id])
    return <Overview key={identity} project={overview.data} identity={identity} />
  }
  const forbidden = overview.isError && denied(overview.error)
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="概览" />
      {!id || forbidden ? (
        <NoPermissionState title={!id ? '项目地址无效' : '无权查看该项目'}
          action={<Link to="/pm/projects" className={link}>返回项目列表</Link>} />
      ) : overview.isError ? (
        <ErrorState title={overview.error.message === 'Network Error' ? '网络连接失败' : '项目概览加载失败'}
          message={overview.error.message === 'Network Error' ? undefined : overview.error.message}
          onRetry={() => void overview.refetch()} />
      ) : <p role="status" className="py-10 text-center text-sm text-muted-foreground">正在加载项目概览…</p>}
    </div>
  )
}

function Overview({ project, identity }: { project: ProjectOverview; identity: string }) {
  const [editor, setEditor] = useState<'profile' | 'notice' | null>(null)
  const close = () => setEditor(null)
  const editNotice = project.writable && (
    <Button variant="ghost" size="sm" className={cn(link, 'h-auto p-0 hover:bg-transparent')}
      onClick={() => setEditor('notice')}>编辑公告</Button>
  )
  return (
    <div className="flex min-w-0 flex-col gap-4 text-sm">
      <PageHeader title="概览" className="min-h-8 items-center" actions={project.writable && (
        <Button size="sm" variant="outline" onClick={() => setEditor('profile')}><Pencil />编辑概览</Button>
      )} />
      <div className="grid items-start gap-4 min-[1101px]:grid-cols-[minmax(0,2fr)_minmax(360px,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Profile project={project} identity={identity} />
          <ActivityFeed project={project} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Card className={cn(card, 'flex min-h-58 flex-col')}>
            <div className={heading}>
              <h2 className="text-base font-semibold">公告</h2>
              {project.announcement && editNotice}
            </div>
            {project.announcement ? (
              <p className="mt-4 leading-[22px] whitespace-pre-wrap wrap-anywhere">{project.announcement}</p>
            ) : (
              <EmptyState title="暂无公告" icon={<FileText className="size-9 text-muted-foreground" />}
                action={editNotice} className="flex-1 border-0 py-3 text-muted-foreground" />
            )}
          </Card>
          <Statistics project={project} />
          <Members project={project} />
        </div>
      </div>
      {project.writable && editor === 'profile' && <EditOverviewDialog project={project} close={close} />}
      {project.writable && editor === 'notice' && <AnnouncementDialog project={project} close={close} />}
    </div>
  )
}

function Initial({ name, small = false }: { name: string; small?: boolean }) {
  return (
    <Avatar className={small ? 'size-[22px]' : 'size-[30px]'} aria-hidden>
      <AvatarFallback className="bg-primary/10 font-semibold text-primary">{Array.from(name)[0] || '?'}</AvatarFallback>
    </Avatar>
  )
}

function Favorite({ identity }: { identity: string }) {
  const key = 'pm.favorite.' + identity
  const [favorite, setFavorite] = useState(() => {
    try { return localStorage.getItem(key) === '1' } catch { return false }
  })
  function toggle() {
    try {
      if (favorite) localStorage.removeItem(key)
      else localStorage.setItem(key, '1')
      setFavorite(!favorite)
    } catch {
      toast.error('无法在本机保存收藏')
    }
  }
  return (
    <Button variant="secondary" size="icon" className="h-7 text-muted-foreground"
      aria-pressed={favorite} aria-label={favorite ? '取消收藏' : '收藏项目'} onClick={toggle}>
      <Star className={favorite ? cn('fill-current', STATUS_TONE_CLASS.warning) : undefined} />
    </Button>
  )
}

function Profile({ project, identity }: { project: ProjectOverview; identity: string }) {
  const status = useOverviewUpdate(project.id)
  const creator = project.creatorName || '未知用户'
  return (
    <Card className={card}>
      <div className="flex min-w-0 items-start gap-4">
        <div aria-hidden className={cn('grid size-14 shrink-0 place-items-center rounded-lg bg-linear-to-br from-primary to-current text-3xl font-bold sm:size-18', STATUS_TONE_CLASS.paused)}>
          <span className="text-primary-foreground">{Array.from(project.code)[0]?.toUpperCase()}</span>
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-xl font-semibold tracking-tight" title={project.name}>{project.name}</h2>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {project.writable ? (
              <ProjectStatusSelect value={project.status} inline disabled={status.isPending}
                onChange={value => status.mutate({ status: value }, { onError: error => toast.error(error.message) })} />
            ) : (
              <StatusIcon variant="dot" status={project.status} label={projectStatuses[project.status]} />
            )}
            <span className="rounded-md bg-muted px-2 py-1.5 text-xs text-muted-foreground">租户内可见</span>
            <Favorite identity={identity} />
          </div>
        </div>
        {project.writable && (
          <Button asChild variant="ghost" size="icon" className="text-muted-foreground">
            <Link aria-label="项目配置" to={`/pm/projects/${project.id}/settings/issue-types`}><Settings /></Link>
          </Button>
        )}
      </div>
      <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-3 leading-[22px] sm:ml-22 sm:grid-cols-[80px_minmax(0,1fr)]">
        <dt className="text-xs leading-[22px] text-muted-foreground">项目创建人</dt>
        <dd className="flex flex-wrap items-center gap-2 border-l pl-4">
          <Initial name={creator} small />
          <span className="truncate" title={creator}>{creator}</span>
          <span className="text-xs text-muted-foreground">创建于 {dayjs(project.createTime).format('YYYY-MM-DD')}</span>
        </dd>
        <dt className="text-xs leading-[22px] text-muted-foreground">项目描述</dt>
        <dd className="border-l pl-4 whitespace-pre-wrap wrap-anywhere">{project.description?.trim() || '暂无描述'}</dd>
      </dl>
    </Card>
  )
}

function ActivityFilter({ label, value, onChange, options }: {
  label: string
  value: string
  onChange: (value: string) => void
  options: Map<string, string>
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger size="sm" aria-label={label} className="min-w-26 max-w-40 text-[13px]"><SelectValue /></SelectTrigger>
      <SelectContent>
        {Array.from(options, ([id, text]) => <SelectItem key={id} value={id}>{text}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

const scopes = new Map([['all', '全部动态'], ['project', '项目'], ['item', '工作项']])
const actorKey = (event: ProjectActivity) => event.actorId ?? 'name:' + event.actorName

function ActivityFeed({ project }: { project: ProjectOverview }) {
  const [actor, setActor] = useState('all')
  const [scope, setScope] = useState('all')
  const [limit, setLimit] = useState(10)
  const actors = new Map([['all', '全部成员']])
  for (const event of project.activities) actors.set(actorKey(event), event.actorName)
  const currentActor = actors.has(actor) ? actor : 'all'
  const events = project.activities.filter(event =>
    (currentActor === 'all' || currentActor === actorKey(event))
    && (scope === 'all' || scope === (event.itemId ? 'item' : 'project')),
  )
  const items = projectItemsPath(project.id, ALL_ITEMS_CODE)
  return (
    <Card className={card}>
      <div className={heading}>
        <h2 className="text-base font-semibold">动态</h2>
        <div className="flex flex-wrap gap-2">
          <ActivityFilter label="动态成员" value={currentActor} options={actors}
            onChange={value => { setActor(value); setLimit(10) }} />
          <ActivityFilter label="动态范围" value={scope} options={scopes}
            onChange={value => { setScope(value); setLimit(10) }} />
        </div>
      </div>
      {events.slice(0, limit).map((event, i) => {
        const time = dayjs(event.createTime)
        const start = i === 0 || !time.isSame(events[i - 1].createTime, 'day')
        const continued = i + 1 < limit && i + 1 < events.length && time.isSame(events[i + 1].createTime, 'day')
        const title = [event.itemKey, event.itemTitle].filter(Boolean).join(' ')
        return (
          <Fragment key={event.id}>
            {start && <div className="mt-3 mb-1.5 w-fit rounded-md bg-muted px-2.5 py-1.5 text-xs text-muted-foreground tabular-nums">
              {time.format('YYYY-MM-DD')} 星期{'日一二三四五六'[time.day()]}
            </div>}
            <div className={cn('relative flex min-h-14 items-center gap-3',
              continued && 'before:absolute before:top-[43px] before:left-[15px] before:h-[26px] before:border-l before:border-border')}>
              <Initial name={event.actorName} />
              <span className="w-14 shrink-0 truncate font-medium sm:w-[78px]" title={event.actorName}>{event.actorName}</span>
              <time dateTime={event.createTime} className="text-xs text-muted-foreground tabular-nums sm:mr-2">{time.format('HH:mm')}</time>
              <span className="truncate" title={event.summary + ' ' + title}>
                {event.summary}{' '}
                {event.itemId && <Link className="text-primary hover:underline" to={items + '?detail=' + event.itemId}>{title}</Link>}
              </span>
            </div>
          </Fragment>
        )
      })}
      {events.length > limit && (
        <Button variant="ghost" size="sm" className={link} onClick={() => setLimit(limit + 10)}>加载更多</Button>
      )}
      {!events.length && (project.activities.length ? (
        <EmptyState variant="no-result" title="没有匹配的动态" className="border-0" action={
          <Button variant="outline" size="sm" onClick={() => { setActor('all'); setScope('all'); setLimit(10) }}>重置筛选</Button>
        } />
      ) : <EmptyState title="暂无动态" className="border-0" action={<Link className={link} to={items}>查看工作项</Link>} />)}
    </Card>
  )
}

const indicators = [
  ['requirement', '进行中需求', Layers, 'success'],
  ['bug', '活动缺陷', Bug, 'failed'],
  ['task', '未完成任务', ListTodo, 'paused'],
] as const

function Statistics({ project }: { project: ProjectOverview }) {
  return (
    <Card className={card}>
      <div className={cn(heading, 'mb-4.5')}>
        <h2 className="text-base font-semibold">统计</h2>
        <Link className={link} to={projectItemsPath(project.id, ALL_ITEMS_CODE)}>查看更多</Link>
      </div>
      <OverviewMetricCards columns={3} compact items={indicators.map(([type, label, Icon, tone]) => ({
        label,
        icon: <Icon className={cn('size-3.5', STATUS_TONE_CLASS[tone])} />,
        emphasis: true,
        value: (
          <Link className="wrap-anywhere hover:text-primary after:absolute after:inset-0 focus-visible:underline"
            aria-label={label + ' ' + project.metrics[type].count + '，查看全部' + label.slice(-2)}
            to={projectItemsPath(project.id, type)}>{project.metrics[type].count}</Link>
        ),
        hint: '逾期 ' + project.metrics[type].overdue,
      }))} />
    </Card>
  )
}

function Members({ project }: { project: ProjectOverview }) {
  const isAdmin = useAuthStore(s => s.isAdmin())
  const [invite, setInvite] = useState(false)
  const members = useQuery({
    queryKey: ['pm-members', project.tenantId, 'preview'],
    queryFn: () => tenantMemberApi.page(project.tenantId, { pageNo: 1, pageSize: 5 }),
    enabled: isAdmin,
    retry: false,
  })
  const allowed = isAdmin && !(members.isError && denied(members.error))
  return (
    <Card className={card}>
      <div className={heading}>
        <h2 className="text-base font-semibold">成员</h2>
        {allowed && <Link className={link} to={`/pm/projects/${project.id}/settings/members`}>查看全部</Link>}
      </div>
      {!allowed ? <p className="py-8 text-center text-muted-foreground">无权查看租户成员</p> : (
        <>
          <div className="mt-4 flex items-center gap-2.5 rounded-md bg-muted p-3">
            <Users className="size-6 shrink-0 text-primary" />
            <div className="min-w-0">
              <p className="font-semibold">邀请租户成员</p>
              <p className="text-xs text-muted-foreground">加入后可访问租户内项目</p>
            </div>
            <Button size="sm" className="ml-auto" onClick={() => setInvite(true)}>邀请</Button>
          </div>
          {members.isPending ? <p role="status" className="pt-4">正在加载成员…</p> : members.isError ? (
            <ErrorState title="成员加载失败" className="mt-4 py-3" onRetry={() => void members.refetch()} />
          ) : !members.data.records.length ? (
            <p className="py-8 text-center text-muted-foreground">暂无成员</p>
          ) : members.data.records.slice(0, 5).map(member => (
            <div key={member.userId ?? member.username} className="mt-4 flex items-center gap-2">
              <Initial name={member.displayName || member.username} />
              <span className="truncate">{member.displayName || member.username}</span>
              <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                {member.status === 0 ? '已停用' : member.tenantRole === 'tenant_admin' ? '租户管理员' : '普通成员'}
              </span>
            </div>
          ))}
          {invite && <InviteMemberDialog project={project} close={() => setInvite(false)} />}
        </>
      )}
    </Card>
  )
}
