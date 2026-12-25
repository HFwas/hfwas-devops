import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { DataTable } from '@/components/console/DataTable'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ResultCode } from '@/shared/errors/resultCode'
import { tenantMemberApi } from '@/modules/user/api'
import { pmFieldApi, pmProjectApi, pmProjectIssueTypeApi } from '../api'
import { FIELD_TYPE_LABELS } from '../types'
import { resolveRouteProjectId } from '../utils/projectRoute'

export function useProjectTypes(projectId: string) {
  return useQuery({
    queryKey: ['pm-issue-types', projectId],
    queryFn: () => pmProjectIssueTypeApi.list(projectId),
    enabled: !!projectId,
    retry: false,
  })
}

export function SettingsHeading({
  title,
  section,
  projectId,
  typeCode,
}: {
  title: string
  section: 'fields' | 'workflow'
  projectId: string
  typeCode: string
}) {
  const types = useProjectTypes(projectId)
  const navigate = useNavigate()
  return (
    <div className="flex items-center gap-3">
      <h1 className="text-lg font-semibold">{title}</h1>
      <Select
        value={typeCode}
        onValueChange={(code) =>
          navigate(`/pm/projects/${projectId}/settings/${section}/${encodeURIComponent(code)}`)
        }
      >
        <SelectTrigger size="sm" aria-label="事项类型" className="max-w-56">
          <SelectValue placeholder={typeCode} />
        </SelectTrigger>
        <SelectContent>
          {types.data
            ?.filter((t) => t.enabled !== 0 || t.code === typeCode)
            .map((t) => (
              <SelectItem key={t.code} value={t.code}>
                {t.name || t.code}
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
    </div>
  )
}

export function isSettingsDenied(error: Error | null) {
  return (
    !!error &&
    'code' in error &&
    [
      ResultCode.PROJECT_ACCESS_DENIED,
      ResultCode.FORBIDDEN,
      ResultCode.TENANT_FORBIDDEN,
      ResultCode.ADMIN_REQUIRED,
      ResultCode.PLATFORM_ADMIN_REQUIRED,
    ].some((code) => code === error.code)
  )
}

export function SettingsMessage({ error, retry }: { error?: Error; retry?: () => void }) {
  const { projectId } = useParams()
  const denied = isSettingsDenied(error ?? null)
  return (
    <div
      role={error ? 'alert' : 'status'}
      className="flex items-center justify-center gap-3 py-12 text-sm text-muted-foreground"
    >
      {!error
        ? '暂无配置'
        : denied
          ? '无权查看该配置'
          : error.message === 'Network Error'
            ? '网络连接失败'
            : error.message || '配置读取失败'}
      {error && !denied ? (
        <Button variant="outline" size="sm" onClick={retry}>
          重试
        </Button>
      ) : (
        <Button asChild variant="outline" size="sm">
          <Link to={`/pm/projects/${projectId}/items/all`}>返回</Link>
        </Button>
      )}
    </div>
  )
}

const names = { 'issue-types': '事项类型', fields: '字段配置', members: '成员与权限' }
export function SettingsPage({ section }: { section: keyof typeof names }) {
  const params = useParams()
  const projectId = resolveRouteProjectId(params.projectId) ?? ''
  const typeCode = params.typeCode ?? 'task'
  return (
    <SettingsContent
      key={projectId + section + typeCode}
      projectId={projectId}
      section={section}
      typeCode={typeCode}
    />
  )
}

function SettingsContent({
  projectId,
  section,
  typeCode,
}: {
  projectId: string
  section: keyof typeof names
  typeCode: string
}) {
  const [search, setSearch] = useState('')
  const [pageNo, setPage] = useState(1)
  const keyword = search.trim().toLowerCase()
  const types = useProjectTypes(projectId)
  const project = useQuery({
    queryKey: ['pm-project', projectId],
    queryFn: () => pmProjectApi.getById(projectId),
    enabled: !!projectId && section === 'members',
    retry: false,
  })
  const tenant = project.data?.tenantId
  const members = useQuery({
    queryKey: ['pm-members', tenant, pageNo, keyword],
    queryFn: () => tenantMemberApi.page(tenant!, { pageNo, pageSize: 30, keyword }),
    enabled: !!tenant && section === 'members' && search.length <= 80,
    retry: false,
  })
  const fields = useQuery({
    queryKey: ['pm-settings-fields', projectId, typeCode],
    queryFn: () => pmFieldApi.list(projectId, typeCode),
    enabled: !!projectId && section === 'fields',
    retry: false,
  })
  if (!projectId) return <p>项目地址无效</p>
  const query = section === 'fields' ? fields : section === 'members' ? (!tenant ? project : members) : types
  const heads = {
    'issue-types': ['类型名称', '编码', '工作项数', '状态', '操作'],
    fields: ['字段名称', '字段编码', '字段类型', '来源'],
    members: ['姓名', '账号', '租户角色', '状态'],
  }[section]
  const base = `/pm/projects/${projectId}/settings`
  type Row = { key: string; cells: ReactNode[] }
  const rows: Row[] =
    section === 'fields'
      ? (fields.data ?? []).map((f) => ({
          key: f.fieldKey,
          cells: [
            f.fieldName,
            f.fieldKey,
            FIELD_TYPE_LABELS[f.fieldType] ?? f.fieldType,
            f.systemFlag === 1 ? '系统' : '自定义',
          ],
        }))
      : section === 'members'
        ? (members.data?.records ?? []).map((m) => ({
            key: String(m.userId ?? m.username),
            cells: [
              m.displayName,
              m.username,
              m.tenantRole === 'tenant_admin'
                ? '租户管理员'
                : m.tenantRole === 'member'
                  ? '普通成员'
                  : m.tenantRole,
              m.status === 0 ? '已停用' : '已启用',
            ],
          }))
        : (types.data ?? []).map((t) => ({
            key: t.code,
            cells: [
              t.name,
              t.code,
              t.workItemCount ?? 0,
              t.enabled === 0 ? '已停用' : '已启用',
              <div className="flex gap-4 text-primary">
                <Link to={base + '/fields/' + encodeURIComponent(t.code)}>字段配置</Link>
                <Link to={base + '/workflow/' + encodeURIComponent(t.code)}>工作流</Link>
              </div>,
            ],
          }))
  return (
    <section className="flex min-w-0 flex-col gap-4">
      {section === 'fields' ? (
        <SettingsHeading title={names[section]} section={section} projectId={projectId} typeCode={typeCode} />
      ) : (
        <h1 className="text-lg font-semibold">{names[section]}</h1>
      )}
      {query.error ? (
        <SettingsMessage error={query.error} retry={() => query.refetch()} />
      ) : query.isLoading && !keyword ? (
        <p className="py-12 text-center text-sm text-muted-foreground">正在加载…</p>
      ) : !rows.length && !search ? (
        <SettingsMessage />
      ) : (
        <>
          {section === 'members' && (
            <p className="rounded-md bg-primary/10 p-3 text-sm text-primary">
              此处展示项目所属租户的成员和角色，项目未单独分配角色。
            </p>
          )}
          <Input
            type="search"
            className="max-w-xs"
            aria-label="搜索配置"
            placeholder="搜索名称或编码"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
          {search.length > 80 ? (
            <p role="alert" className="text-sm text-destructive">
              搜索词不能超过 80 个字符
            </p>
          ) : (
            <>
              <DataTable<Row>
                columns={heads.map((header, i) => ({
                  id: header,
                  header,
                  cell: (r) => (
                    <div
                      className="max-w-sm truncate"
                      title={typeof r.cells[i] === 'string' ? String(r.cells[i]) : undefined}
                    >
                      {r.cells[i]}
                    </div>
                  ),
                }))}
                data={
                  section === 'members'
                    ? rows
                    : rows.filter((r) =>
                        r.cells.slice(0, 2).some((v) => String(v).toLowerCase().includes(keyword)),
                      )
                }
                getRowId={(r) => r.key}
                loading={query.isLoading}
                empty={keyword ? '未找到匹配结果' : '暂无配置'}
              />
              {section === 'members' && Number(members.data?.pages) > 1 && (
                <div className="flex items-center justify-end gap-3 text-sm">
                  <Button variant="outline" size="sm" disabled={pageNo <= 1} onClick={() => setPage(pageNo - 1)}>
                    上一页
                  </Button>
                  {pageNo} / {members.data?.pages}
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pageNo >= Number(members.data?.pages)}
                    onClick={() => setPage(pageNo + 1)}
                  >
                    下一页
                  </Button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}
