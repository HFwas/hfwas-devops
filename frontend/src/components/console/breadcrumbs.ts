import { containerBreadcrumbs, type PathCrumb } from '@/modules/container/nav'
import { resolveActiveProduct } from '@/shared/console/products'

export type { PathCrumb }

const SECTION_LABELS: Record<string, string> = {
  projects: '项目',
  pipelines: '流水线',
  credentials: '凭证',
  'task-kinds': '任务市场',
  workflows: '工作流',
  templates: '模板',
  cron: '定时任务',
  overview: '概览',
  settings: '账号设置',
  accounts: '用户管理',
}

export interface BreadcrumbContext {
  /** PM 项目名：进入项目后补在「项目管理」之后。 */
  projectName?: string
  typeName?: string
  /** 详情弹窗中的事项编号：追加为最后一级。 */
  itemKey?: string
}

export function resolveBreadcrumbs(pathname: string, context: BreadcrumbContext = {}): PathCrumb[] {
  if (pathname === '/' || pathname === '/workbench') return [{ label: '工作台' }]

  if (pathname === '/user/settings' || pathname.startsWith('/user/settings/')) {
    return [{ label: '用户中心', to: '/user/settings' }, { label: '账号设置' }]
  }
  if (pathname === '/user/accounts' || pathname.startsWith('/user/accounts/')) {
    return [{ label: '用户中心', to: '/user/accounts' }, { label: '用户管理' }]
  }
  if (pathname === '/user' || pathname.startsWith('/user/')) {
    return [{ label: '用户中心' }]
  }

  if (pathname === '/container' || pathname.startsWith('/container/')) {
    return containerBreadcrumbs(pathname)
  }

  if (pathname === '/pm/global/fields' || pathname === '/pm/global/statuses') {
    return [
      { label: '项目管理', to: '/pm/projects' },
      { label: '全局设置' },
      { label: pathname.endsWith('/fields') ? '字段管理' : '状态管理' },
    ]
  }
  if (/^\/pm\/projects\/\d+\/overview\/?$/.test(pathname)) {
    return [
      { label: '项目管理', to: '/pm/projects' },
      ...(context.projectName ? [{ label: context.projectName }] : []),
      { label: '概览' },
    ]
  }
  if (/^\/pm\/projects\/[^/]+\/board\//.test(pathname)) {
    return [
      { label: '项目管理', to: '/pm/projects' },
      { label: '看板' },
    ]
  }
  const section = pathname.match(/^\/pm\/projects\/[^/]+\/settings\/(issue-types|fields|workflow|members|automation)(?:\/|$)/)?.[1]
  if (section) {
    const labels: Record<string,string> = { 'issue-types': '事项类型', fields: '字段配置', workflow: '工作流', members: '成员与权限', automation: '自动化规则' }
    return [
      { label: '项目管理', to: '/pm/projects' },
      ...(context.projectName ? [{ label: context.projectName }] : []),
      { label: '配置' },
      ...(context.typeName && (section === 'fields' || section === 'workflow')
        ? [{ label: '事项类型' }, { label: context.typeName }]
        : [{ label: labels[section] }]),
    ]
  }
  if (/^\/pm\/projects\/[^/]+\/items\/[^/]+$/.test(pathname)) {
    const crumbs: PathCrumb[] = [{ label: '项目管理', to: '/pm/projects' }]
    if (context.projectName) crumbs.push({ label: context.projectName })
    crumbs.push({ label: '工作项' })
    if (context.itemKey) crumbs.push({ label: context.itemKey })
    return crumbs
  }
  if (/^\/pipeline\/credentials\/[^/]+/.test(pathname)) {
    return [
      { label: '流水线', to: '/pipeline/pipelines' },
      { label: '凭证详情' },
    ]
  }
  if (/^\/pipeline\/task-kinds\/[^/]+/.test(pathname)) {
    return [
      { label: '流水线', to: '/pipeline/pipelines' },
      { label: '任务详情' },
    ]
  }
  if (pathname === '/pipeline/pipelines/new') {
    return [
      { label: '流水线', to: '/pipeline/pipelines' },
      { label: '新建流水线' },
    ]
  }
  if (/^\/pipeline\/pipelines\/[^/]+\/edit\/?$/.test(pathname)) {
    return [
      { label: '流水线', to: '/pipeline/pipelines' },
      { label: '编辑流水线' },
    ]
  }
  if (/^\/pipeline\/pipelines\/[^/]+\/runs\/[^/]+/.test(pathname)) {
    return [
      { label: '流水线', to: '/pipeline/pipelines' },
      { label: '运行详情' },
    ]
  }
  if (/^\/pipeline\/pipelines\/[^/]+\/history\/?$/.test(pathname)) {
    return [
      { label: '流水线', to: '/pipeline/pipelines' },
      { label: '运行历史' },
    ]
  }
  if (/^\/pipeline\/pipelines\/[^/]+$/.test(pathname)) {
    return [
      { label: '流水线', to: '/pipeline/pipelines' },
      { label: '详情' },
    ]
  }

  const product = resolveActiveProduct(pathname)
  if (!product) return [{ label: '页面' }]
  if (pathname === product.path || pathname === `/${product.key}`) return [{ label: product.name }]

  const parts = pathname.split('/').filter(Boolean)
  const last = parts[parts.length - 1] ?? ''
  const leaf = SECTION_LABELS[last] ?? (/^\d+$/.test(last) ? '详情' : decodeURIComponent(last) || '详情')
  return [{ label: product.name, to: product.path }, { label: leaf }]
}
