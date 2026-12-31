import { useProjectTypes } from '@/modules/pm/pages/useProjectTypes'
import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Bell, CircleHelp, House, Moon, Search, Settings, Sun } from 'lucide-react'
import { Link, Outlet, useLocation, useMatch, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { AppSidebar } from '@/components/console/AppSidebar'
import { ProductSwitcher } from '@/components/console/ProductSwitcher'
import { resolveBreadcrumbs } from '@/components/console/breadcrumbs'
import { ShellActionsProvider } from '@/components/console/shell-actions'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { clusterIdFromPath } from '@/modules/container/nav'
import { pmProjectApi, pmWorkItemApi } from '@/modules/pm/api'
import { useProjectOverview } from '@/modules/pm/api/overview'
import { projectContextFromPath } from '@/modules/pm/nav'
import { resolveActiveProduct } from '@/shared/console/products'
import { shellSearchCopy } from '@/shared/console/shellSearch'
import { getConsoleTheme, subscribeConsoleTheme, toggleConsoleTheme } from '@/shared/console/useConsoleTheme'
import { cn } from '@/lib/utils'
import { historyKey, recordProduct } from '@/pages/workbench'
import { useAuthStore } from '@/stores/auth'

export function AppShell() {
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore((s) => s.user)
  const myTenants = useAuthStore((s) => s.myTenants)
  const activeTenantId = useAuthStore((s) => s.activeTenantId)
  const activeTenantName = useAuthStore((s) => s.activeTenantName)
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn())
  const isAdmin = useAuthStore((s) => s.isAdmin())
  const fetchMe = useAuthStore((s) => s.fetchMe)
  const fetchMyTenants = useAuthStore((s) => s.fetchMyTenants)
  const switchTenant = useAuthStore((s) => s.switchTenant)
  const logout = useAuthStore((s) => s.logout)
  const [keyword, setKeyword] = useState('')
  const [dark, setDark] = useState(getConsoleTheme)
  const [actions, setActions] = useState<ReactNode>(null)
  const pmContext = projectContextFromPath(location.pathname)
  const pmProjectId = pmContext?.projectId
  const onOverview = !!useMatch('/pm/projects/:projectId/overview')
  const overview = useProjectOverview(onOverview ? pmProjectId : undefined)
  const pmDetailId = onOverview ? null : new URLSearchParams(location.search).get('detail')
  const projectNameQuery = useQuery({
    queryKey: ['pm-project', pmProjectId],
    queryFn: () => pmProjectApi.getById(pmProjectId!),
    enabled: Boolean(pmProjectId) && !onOverview,
    staleTime: 60_000,
  })
  const projectName = onOverview ? (overview.isSuccess ? overview.data.name : undefined) : projectNameQuery.data?.name
  const detailItemQuery = useQuery({
    queryKey: ['pm-work-item', pmDetailId],
    queryFn: () => pmWorkItemApi.getById(pmDetailId!),
    enabled: Boolean(pmDetailId) && Boolean(pmProjectId),
    staleTime: 30_000,
  })
  const settings = useMatch('/pm/projects/:projectId/settings/:section/:typeCode')
  const types = useProjectTypes(settings?.params.projectId ?? '')
  const crumbs = resolveBreadcrumbs(location.pathname, {
    typeName: types.data?.find(t => t.code === settings?.params.typeCode)?.name ?? settings?.params.typeCode,
    projectName,
    itemKey: detailItemQuery.data?.itemKey,
  })
  const product = resolveActiveProduct(location.pathname)
  // 面包屑首项若是当前产品名，则上提到 header 单独展示，避免重复。
  const productName = product && crumbs[0]?.label === product.name ? crumbs[0].label : null
  const trail = productName ? crumbs.slice(1) : crumbs
  const workbench = !!useMatch('/workbench')
  const identity = user && historyKey(String(user.id ?? user.username), String(activeTenantId ?? user.tenantId ?? ''))
  useEffect(() => {
    if (identity && product && !product.comingSoon && (!product.adminOnly || isAdmin)) {
      recordProduct(identity, product.key)
    }
  }, [identity, product, isAdmin])
  const [productSearch, setProductSearch] = useState('')
  useEffect(() => setProductSearch(''), [workbench, identity])
  const searchCopy = shellSearchCopy(location.pathname)

  useEffect(() => subscribeConsoleTheme(() => setDark(getConsoleTheme())), [])

  useEffect(() => {
    if (!isLoggedIn) return
    if (!user) {
      void fetchMe()
    } else {
      void fetchMyTenants()
    }
  }, [fetchMe, fetchMyTenants, isLoggedIn, user])

  const avatarText = (user?.displayName || user?.username || '?').slice(0, 1).toUpperCase()

  async function onSwitchTenant(tenantId: string) {
    try {
      await switchTenant(tenantId)
      toast.success('已切换租户')
      await navigate('/workbench')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '切换租户失败')
    }
  }

  function onSearch() {
    const value = keyword.trim()
    if (!value) return
    if (searchCopy.kind === 'pod') {
      const clusterId = clusterIdFromPath(location.pathname)
      if (!clusterId) {
        toast.message('进入集群后再搜索 Pod')
        return
      }
      void navigate({
        pathname: `/container/clusters/${clusterId}/pods`,
        search: `?keyword=${encodeURIComponent(value)}`,
      })
      return
    }
    if (searchCopy.kind === 'pipeline') {
      void navigate({ pathname: '/pipeline/pipelines', search: `?q=${encodeURIComponent(value)}` })
      return
    }
    void navigate({ pathname: '/pm/projects', search: `?keyword=${encodeURIComponent(value)}` })
  }

  return (
    <ShellActionsProvider value={setActions}>
      <SidebarProvider className="h-svh min-h-0 flex-col gap-0">
        <header className={cn('flex h-(--header-height) shrink-0 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur', (workbench || product) && 'max-md:overflow-x-auto')}>
          {!workbench && <SidebarTrigger className="-ml-1" aria-label="切换侧栏" />}
          <ProductSwitcher isAdmin={isAdmin} variant="header" />
          {product && (
            <Button asChild variant="secondary" size="sm" className="gap-1.5 px-2 text-xs hover:text-primary">
              <Link to="/workbench" title="返回工作台" aria-label="工作台">
                <House aria-hidden="true" />
                <span className="max-md:sr-only">工作台</span>
              </Link>
            </Button>
          )}
          <Separator orientation="vertical" className="data-[orientation=vertical]:h-4" />
          {productName ? (
            <>
              <span className="shrink-0 text-sm font-semibold">{productName}</span>
              <Separator orientation="vertical" className="data-[orientation=vertical]:h-4" />
            </>
          ) : null}
          <Breadcrumb className="min-w-0 flex-1">
              <BreadcrumbList className="flex-nowrap overflow-hidden">
                {trail.map((crumb, index) => {
                  const current = index === trail.length - 1
                  const truncateCrumb = onOverview ? !current : current
                  return (
                    <Fragment key={`${crumb.label}-${index}`}>
                      {index > 0 && <BreadcrumbSeparator className="shrink-0" />}
                      <BreadcrumbItem className={truncateCrumb ? 'min-w-0 shrink' : 'shrink-0'}>
                        {current || !crumb.to ? (
                          <BreadcrumbPage className="block max-w-full truncate" title={crumb.label}>
                            {crumb.label}
                          </BreadcrumbPage>
                        ) : (
                          <BreadcrumbLink asChild>
                            <Link to={crumb.to} className="whitespace-nowrap" title={crumb.label}>
                              {crumb.label}
                            </Link>
                          </BreadcrumbLink>
                        )}
                      </BreadcrumbItem>
                    </Fragment>
                  )
                })}
              </BreadcrumbList>
            </Breadcrumb>

            <form
              className={workbench ? 'hidden w-2/5 max-w-xl md:mr-auto md:block' : 'hidden w-full max-w-sm shrink-0 md:block'}
              onSubmit={(event) => {
                event.preventDefault()
                if (!workbench) onSearch()
              }}
            >
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={workbench ? productSearch : keyword}
                  onChange={(event) => (workbench ? setProductSearch : setKeyword)(event.target.value)}
                  placeholder={workbench ? '搜索产品名称或功能' : searchCopy.placeholder}
                  aria-label={workbench ? '搜索产品' : searchCopy.label}
                  className="h-8 pl-8"
                />
              </div>
            </form>

            <div className="flex shrink-0 items-center gap-2">
              {actions}
              <Button variant="ghost" size="icon" aria-label="帮助" onClick={() => toast.info('帮助中心建设中')}>
                <CircleHelp />
              </Button>
              <Button variant="ghost" size="icon" aria-label="通知（有未读）" className="relative" onClick={() => toast.info('暂无新通知')}>
                <Bell />
                <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-destructive" />
              </Button>
              {myTenants.length > 1 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm">
                      {activeTenantName || '租户'}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {myTenants.map((tenant) => (
                      <DropdownMenuItem
                        key={String(tenant.id)}
                        disabled={String(tenant.id) === String(activeTenantId)}
                        onSelect={() => void onSwitchTenant(String(tenant.id))}
                      >
                        {tenant.name}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <Button variant="ghost" size="icon" onClick={toggleConsoleTheme} aria-label="切换主题">
                {dark ? <Sun /> : <Moon />}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className="rounded-full" aria-label="用户菜单">
                    <Avatar>
                      <AvatarFallback>{avatarText}</AvatarFallback>
                    </Avatar>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => void navigate('/user/settings')}>
                    <Settings />
                    账号设置
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => void logout()}>退出登录</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
        </header>
        <div className="flex min-h-0 flex-1">
          {!workbench && <AppSidebar isAdmin={isAdmin} projectName={projectName} hideProject={onOverview && !overview.isSuccess} />}
          <SidebarInset className="min-h-0 min-w-0 overflow-auto">
            {workbench ? <Outlet context={{ productSearch, setProductSearch, identity }} /> : (
              <div className="flex flex-1 flex-col gap-4 px-4 py-4 md:gap-6 lg:px-6 has-[>.pm-list]:min-h-0 has-[>.pm-list]:py-2 has-[>.pm-list]:lg:px-5">
                <Outlet />
              </div>
            )}
          </SidebarInset>
        </div>
      </SidebarProvider>
    </ShellActionsProvider>
  )
}
