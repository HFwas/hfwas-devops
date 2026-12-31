import { act } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SettingsHeading } from '@/modules/pm/pages/SettingsHeading'
import { AppShell } from '@/components/console/AppShell'
import { pmProjectIssueTypeApi } from '@/modules/pm/api'
import { useAuthStore } from '@/stores/auth'

vi.mock('@/modules/pm/api', () => ({
  pmProjectApi: {
    getById: vi.fn(async (id: string) => ({ id, code: 'DEVOPS', name: '云原生交付平台' })),
  },
  pmWorkItemApi: {
    getById: vi.fn(async (id: string) => ({ id, itemKey: `DEVOPS-${id}`, projectId: '12', typeCode: 'task', title: '示例' })),
  },
  pmProjectIssueTypeApi: {
    list: vi.fn(async () => [
      { code: 'requirement', name: '需求', enabled: 1, workItemCount: 4, builtIn: 1 },
      { code: 'task', name: '任务', enabled: 1, workItemCount: 6, builtIn: 1 },
      { code: 'bug', name: '缺陷', enabled: 1, workItemCount: 2, builtIn: 1 },
      { code: 'epic', name: '史诗', enabled: 0 },
    ]),
  },
}))

function mount(path: string) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: <AppShell />,
        children: [
          { path: 'workbench', element: <div>工作台内容</div> },
          { path: 'pm/projects/:projectId/settings/:section/task', element: <SettingsHeading projectId="12" typeCode="task" /> },
          { path: 'pm/projects', element: <div>项目内容</div> },
          { path: 'pm/projects/:projectId/items/:typeCode', element: <div>事项内容</div> },
          { path: 'pm/projects/:projectId/board/:typeCode', element: <div>看板内容</div> },
          { path: 'pipeline/pipelines', element: <div>流水线内容</div> },
          { path: 'container/clusters', element: <div>集群内容</div> },
          { path: 'user/settings', element: <div>账号设置内容</div> },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  act(() => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )
  })
  return { container, root, router }
}

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
}

describe('AppShell', () => {
  let root: Root | null = null
  let container: HTMLElement | null = null

  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }),
    })
    useAuthStore.setState({
      user: { username: 'ada', displayName: 'Ada', role: 'admin' },
      token: 'token',
      myTenants: [],
      fetchMe: async () => null,
      fetchMyTenants: async () => [],
      logout: async () => {},
      isLoggedIn: () => true,
      isAdmin: () => true,
    })
  })

  afterEach(() => {
    act(() => root?.unmount())
    container?.remove()
    root = null
    container = null
  })

  function click(selector: string) {
    const element = document.querySelector<HTMLButtonElement>(selector)!
    act(() => element.click())
  }

  function openCatalog(admin = true) {
    useAuthStore.setState({ isAdmin: () => admin })
    const mounted = mount('/pipeline/pipelines')
    root = mounted.root
    container = mounted.container
    click('[aria-label="切换产品"]')
    return mounted.router
  }

  const dialog = () => document.querySelector('[role="dialog"]')!

  it('filters products', () => {
    openCatalog()
    expect(dialog().querySelector('[aria-current="page"]')?.textContent).toContain('流水线')
    expect(dialog().querySelectorAll('button:disabled')).toHaveLength(2)
    click('[aria-label="产品分类"] button:nth-child(3)')
    expect(dialog().querySelectorAll('[aria-label^="收藏"]')).toHaveLength(3)
    const input = dialog().querySelector('input')!
    function search(value: string) {
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
        input.dispatchEvent(new Event('input', { bubbles: true }))
      })
    }
    search(' pdf ')
    expect(dialog().querySelectorAll('[aria-label^="收藏"]')).toHaveLength(2)
    search('数据库')
    expect(dialog().textContent).toContain('未找到')
    search('a'.repeat(80))
    expect(dialog().textContent).toContain('未找到')
    search('a'.repeat(81))
    expect(dialog().textContent).toContain('不能超过')
  })

  it('hides restricted entries', () => {
    openCatalog(false)
    expect(dialog().textContent).not.toMatch(/用户中心|工作流|模板/)
  })

  it('keeps session favorites', async () => {
    const router = openCatalog()
    click('[aria-label="收藏项目管理"]')
    click('[role="dialog"] > button')
    click('[aria-label="切换产品"]')
    const favorites = [...dialog().querySelectorAll('button')].find(b => b.textContent === '我的收藏')!
    act(() => favorites.click())
    expect(dialog().querySelectorAll('section')).toHaveLength(1)
    click('[aria-label="收藏项目管理"]')
    expect(dialog().textContent).toContain('还没有收藏')
    click('[aria-live="polite"] button')
    click('[role="dialog"] section button')
    await flush()
    expect(router.state.location.pathname).toBe('/pm/projects')
    expect(dialog()).toBeNull()
  })

  it('keeps the type and search when switching settings', async () => {
    const base = '/pm/projects/12/settings/'
    const mounted = mount(base + 'fields/task?q=tas')
    root = mounted.root
    container = mounted.container
    await flush()
    const nav = container.querySelector('nav[aria-label="事项类型配置"]')!
    expect(nav.querySelector('[aria-current]')?.textContent).toBe('字段')
    const workflow = nav.querySelector<HTMLAnchorElement>('a[href*="/workflow/"]')!
    await act(async () => { workflow.click() })
    expect(mounted.router.state.location.pathname).toBe(base + 'workflow/task')
    expect(mounted.router.state.location.search).toBe('?q=tas')
    expect(nav.querySelector('[aria-current]')?.textContent).toBe('工作流')
    expect(container.querySelector('[aria-label="返回事项类型"]')?.getAttribute('href'))
      .toBe(base + 'issue-types?type=task&q=tas')
  })

  it('keeps one shell and swaps the sidebar to the current product', async () => {
    const mounted = mount('/pm/projects')
    root = mounted.root
    container = mounted.container

    expect(container.querySelector('[data-slot="sidebar-inset"]')).toBeTruthy()
    const header = container.querySelector('header')
    expect(header?.className).toContain('bg-background/95')
    expect(header?.className).toContain('backdrop-blur')
    expect(header?.className).toContain('border-b')
    expect(container.querySelector('[aria-label="切换主题"]')).toBeTruthy()
    expect(container.querySelector('[aria-label="搜索"]')).toBeTruthy()
    expect(container.querySelector('[aria-label="用户菜单"]')).toBeTruthy()
    expect(container.querySelector('[aria-label="切换产品"]')).toBeTruthy()
    expect(container.querySelector('[aria-label="帮助"]')).toBeTruthy()
    expect(container.querySelector('[aria-label="通知（有未读）"]')).toBeTruthy()
    const sidebarContainer = container.querySelector('[data-slot="sidebar-container"]')
    expect(sidebarContainer?.className).toContain('top-(--header-height)')
    expect(sidebarContainer?.className).toContain('h-[calc(100svh-var(--header-height))]!')
    // header 必须在 SidebarInset 之外，且位于侧栏之前（全局 header）。
    expect(container.querySelector('header')?.closest('[data-slot="sidebar-inset"]')).toBeNull()
    const inset = container.querySelector('[data-slot="sidebar-inset"]')
    const sidebarEl = container.querySelector('[data-sidebar="sidebar"]')
    expect(
      header && sidebarEl && inset &&
      (header.compareDocumentPosition(sidebarEl) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 &&
      (header.compareDocumentPosition(inset) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
    ).toBe(true)
    expect(container.querySelector('[data-sidebar="header"]')).toBeNull()

    const shell = container.querySelector('[data-slot="sidebar-inset"]')?.parentElement
    expect(shell?.innerHTML).toContain('px-4')
    expect(shell?.innerHTML).toContain('lg:px-6')

    const sidebar = () => container?.querySelector('[data-sidebar="sidebar"]')?.textContent ?? ''
    // header 全局化：产品名在 header，侧栏只放菜单。
    expect(header?.textContent).toContain('项目管理')
    expect(header?.textContent).toContain('产品选择')
    expect(sidebar()).not.toContain('产品选择')
    expect(sidebar()).toContain('项目')
    expect(sidebar()).not.toContain('项目监控')
    expect(sidebar()).not.toContain('流水线')
    expect(sidebar()).not.toContain('容器管理')
    expect(container.textContent).toContain('项目内容')

    await act(async () => {
      await mounted.router.navigate('/pm/projects/12/items/task')
    })
    await flush()
    expect(sidebar()).toContain('云原生交付平台')
    expect(sidebar()).toContain('全部项目')
    expect(sidebar()).toContain('全部工作项')
    const sidebarLinks = Array.from(container?.querySelectorAll('a') ?? []).map((link) => link.getAttribute('href'))
    expect(sidebarLinks).toContain('/pm/projects/12/items/all')
    expect(sidebarLinks).toContain('/pm/projects/12/overview')
    expect(sidebar()).toContain('12')
    expect(sidebar()).toContain('需求')
    expect(sidebar()).toContain('任务')
    expect(sidebar()).toContain('缺陷')
    expect(sidebar()).not.toContain('看板')
    expect(sidebar()).toContain('事项类型成员与权限自动化规则')
    expect(container.querySelector('a[href="/pm/projects/12/settings/automation"]')).toBeTruthy()
    expect(sidebar()).not.toContain('工作流')
    expect(sidebar()).not.toContain('史诗')
    expect(sidebar()).not.toContain('项目监控')
    expect(container.textContent).toContain('事项内容')
    expect(activeHref(container)).toBe('/pm/projects/12/items/task')
    expect(container.querySelector('a[href="/pm/projects/12/board/task"]')).toBeNull()
    expect(container.querySelector('a[href="/pm/projects/12/settings/issue-types?type=task"]')).toBeTruthy()

    await act(async () => {
      await mounted.router.navigate('/pm/projects/12/board/bug')
    })
    await flush()
    expect(container.textContent).toContain('看板内容')
    expect(sidebar()).not.toContain('看板')
    expect(container.querySelector('a[href="/pm/projects/12/settings/issue-types?type=bug"]')).toBeTruthy()

    for (const section of ['fields', 'workflow']) {
      await act(async () => {
        await mounted.router.navigate(`/pm/projects/12/settings/${section}/task`)
      })
      expect(activeHref(container)).toBe('/pm/projects/12/settings/issue-types?type=task')
      expect(sidebar()).not.toContain('字段配置')
    }

    await act(async () => {
      await mounted.router.navigate('/pipeline/pipelines')
    })
    expect(sidebar()).toContain('流水线')
    expect(sidebar()).toContain('任务市场')
    expect(sidebar()).toContain('凭证')
    expect(sidebar()).not.toContain('项目监控')
    expect(sidebar()).not.toContain('容器管理')
    expect(container.textContent).toContain('流水线内容')

    await act(async () => {
      await mounted.router.navigate('/container/clusters')
    })
    expect(header?.textContent).toContain('容器管理')
    expect(sidebar()).not.toContain('容器管理')
    expect(sidebar()).toContain('集群')
    expect(sidebar()).toContain('工作负载')
    expect(sidebar()).toContain('Helm Release')
    expect(sidebar()).toContain('Chart 目录')
    expect(sidebar()).toContain('上传 Chart')
    expect(sidebar()).not.toContain('Helm Releases')
    expect(sidebar()).not.toContain('应用发布')
    expect(sidebar()).toContain('DaemonSet')
    expect(sidebar()).toContain('集群管理')
    expect(sidebar()).toContain('Pod')
    expect(sidebar()).toContain('镜像仓库')
    expect(container.querySelectorAll('[data-sidebar="group-label"]').length).toBe(9)
    expect(sidebar()).not.toContain('项目管理')
    expect(sidebar()).not.toContain('流水线')
    expect(container.textContent).toContain('集群内容')
    const podSearch = container.querySelector('[aria-label="搜索 Pod"]')
    expect(podSearch?.getAttribute('placeholder')).toBe('搜索 Pod 名称')
    // 产品名已上提到 header，面包屑只保留产品内路径（/container/clusters → 集群）。
    const crumbs = [...(container.querySelectorAll('[data-slot="breadcrumb-item"]') ?? [])]
    expect(crumbs).toHaveLength(1)
    expect(crumbs[0]?.textContent).toContain('集群')
    expect(crumbs[0]?.className).not.toContain('shrink-0')
  })

  it('pipeline search routes to pipeline list', async () => {
    const mounted = mount('/pipeline/pipelines')
    root = mounted.root
    container = mounted.container

    const search = container.querySelector('[aria-label="搜索流水线"]') as HTMLInputElement
    expect(search.getAttribute('placeholder')).toBe('搜索流水线名称')
    await submitSearch(search, '后端')

    expect(mounted.router.state.location.pathname).toBe('/pipeline/pipelines')
    expect(mounted.router.state.location.search).toBe('?q=%E5%90%8E%E7%AB%AF')
  })

  it('project search keeps existing behavior', async () => {
    const mounted = mount('/pm/projects')
    root = mounted.root
    container = mounted.container

    const search = container.querySelector('[aria-label="搜索"]') as HTMLInputElement
    await submitSearch(search, '项目')

    expect(mounted.router.state.location.pathname).toBe('/pm/projects')
    expect(mounted.router.state.location.search).toBe('?keyword=%E9%A1%B9%E7%9B%AE')
  })

  it('empty search does nothing', async () => {
    const mounted = mount('/pipeline/pipelines')
    root = mounted.root
    container = mounted.container

    const search = container.querySelector('[aria-label="搜索流水线"]') as HTMLInputElement
    await submitSearch(search, '   ')

    expect(mounted.router.state.location.pathname).toBe('/pipeline/pipelines')
    expect(mounted.router.state.location.search).toBe('')
  })

  it('全部工作项数量按数值求和', async () => {
    vi.mocked(pmProjectIssueTypeApi.list).mockResolvedValueOnce([
      { code: 'requirement', name: '需求', enabled: 1, workItemCount: '1', builtIn: 1 },
      { code: 'task', name: '任务', enabled: 1, workItemCount: '0', builtIn: 1 },
      { code: 'bug', name: '缺陷', enabled: 1, workItemCount: '0', builtIn: 1 },
    ] as never)
    const mounted = mount('/pm/projects/12/items/all')
    root = mounted.root
    container = mounted.container
    await flush()
    await flush()
    await waitForText(container, '全部工作项')
    const allItems = Array.from(container.querySelectorAll('[data-sidebar="menu-button"]'))
      .find((element) => element.textContent?.includes('全部工作项'))
    expect(allItems?.textContent).toContain('1')
    expect(allItems?.textContent).not.toContain('010000')
  })

  it('PM 工作项面包屑包含项目名与事项编号', async () => {
    const mounted = mount('/pm/projects/12/items/task?detail=9')
    root = mounted.root
    container = mounted.container
    for (let attempt = 0; attempt < 30; attempt += 1) {
      if (container.querySelector('nav[aria-label="breadcrumb"]')?.textContent?.includes('DEVOPS-9')) break
      await flush()
    }
    const breadcrumb = container.querySelector('nav[aria-label="breadcrumb"]')?.textContent ?? ''
    expect(breadcrumb).toContain('云原生交付平台')
    expect(breadcrumb).toContain('工作项')
    expect(breadcrumb).toContain('DEVOPS-9')
  })
})

async function waitForText(container: HTMLElement, text: string) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (container.textContent?.includes(text)) return
    await flush()
  }
  throw new Error(`未找到文本: ${text}`)
}

function activeHref(container: HTMLElement) {
  return container
    .querySelector('[data-sidebar="menu-button"][data-active="true"]')
    ?.getAttribute('href')
}

async function submitSearch(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  act(() => {
    setter?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => {
    input.closest('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await Promise.resolve()
  })
}
