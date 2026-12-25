import { useRef, useState } from 'react'
import { Link, useOutletContext } from 'react-router'
import {
  ArrowUpRight,
  Boxes,
  ChevronRight,
  History,
  KeyRound,
  LayoutGrid,
  Settings,
  Store,
  Zap,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useAuthStore } from '@/stores/auth'
import { filterProducts, recentProducts } from './workbench'
import { Delivery, MyTasks } from './WorkbenchActivity'

const shortcuts = [
  { name: '任务市场', path: '/pipeline/task-kinds', icon: Store },
  { name: '凭证管理', path: '/pipeline/credentials', icon: KeyRound },
  { name: '账号设置', path: '/user/settings', icon: Settings },
]

export function WorkbenchPage() {
  const { productSearch, setProductSearch, identity } = useOutletContext<{
    productSearch: string
    setProductSearch: (value: string) => void
    identity?: string
  }>()
  const user = useAuthStore((s) => s.user)
  const tenant = useAuthStore((s) => s.activeTenantName)
  const admin = useAuthStore((s) => s.isAdmin())
  const name = user?.displayName || user?.username || '已登录'
  const [selection, setSelection] = useState('')
  const category = productSearch ? '' : selection
  const products = filterProducts(admin, '', '')
  const categories = ['', ...new Set(products.map((item) => item.group))]
  const recent = identity
    ? recentProducts(identity).flatMap((key) => products.filter((item) => item.key === key))
    : []
  const invalid = productSearch.trim().length > 80
  const visible = invalid ? [] : filterProducts(admin, category, productSearch)
  const grid = useRef<HTMLDivElement>(null)
  function select(value = '') {
    setProductSearch('')
    setSelection(value)
  }
  function browse() {
    select()
    grid.current?.focus()
  }

  return (
    <div className="flex flex-1 flex-col bg-linear-to-br from-primary/10 via-sidebar to-primary/10 text-sm">
      <h1 className="sr-only">工作台</h1>
      <Input
        className="mx-3 mt-2 w-auto md:hidden"
        placeholder="搜索产品名称或功能"
        aria-label="搜索产品"
        value={productSearch}
        onChange={(event) => setProductSearch(event.target.value)}
      />
      <nav
        aria-label="产品分组"
        className="flex h-[52px] shrink-0 gap-2 overflow-x-auto border-b bg-background px-3 md:gap-7 md:px-6"
      >
        {categories.map((group) => (
          <Button
            key={group}
            variant="ghost"
            aria-pressed={category === group}
            className="h-full rounded-none border-b-2 border-transparent px-2 aria-pressed:border-primary aria-pressed:font-semibold aria-pressed:text-primary"
            onClick={() => select(group)}
          >
            {group || (
              <>
                <LayoutGrid />
                概览
              </>
            )}
          </Button>
        ))}
      </nav>
      <div className="mx-auto grid w-full max-w-[1740px] gap-4 p-3 md:px-5 md:py-4 min-[61.3125rem]:grid-cols-[minmax(0,3fr)_minmax(315px,1fr)] [&_[data-panel]]:min-w-0 [&_[data-panel]]:border-card [&_[data-panel]]:bg-card/85 [&_[data-panel]]:p-5 [&_[data-panel]]:shadow-primary/5 [&_h2]:mb-4 [&_h2]:flex [&_h2]:items-center [&_h2]:gap-2 [&_h2]:text-[17px] [&_h2]:font-semibold [&_h2>svg]:size-[18px] [&_h2>svg]:text-primary">
        <section className="min-w-0 space-y-4">
          <Card data-panel="" className="min-h-[118px]">
            <h2>
              <History />
              最近访问
            </h2>
            {recent.length ? (
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 min-[80.0625rem]:grid-cols-6">
                {recent.map((item) => (
                  <Link
                    key={item.key}
                    to={item.path}
                    className="flex items-center gap-2 rounded-lg p-1.5 text-[13px] before:size-1.5 before:rounded-full before:bg-primary hover:bg-primary/10 hover:text-primary"
                  >
                    {item.name}
                  </Link>
                ))}
              </div>
            ) : (
              <div className="text-center text-muted-foreground">
                暂无访问记录
                <Button variant="ghost" size="sm" className="text-primary" onClick={browse}>
                  浏览产品
                </Button>
              </div>
            )}
          </Card>
          <Card data-panel="" ref={grid} tabIndex={-1}>
            <h2>
              <Boxes />
              产品与服务
              {(category || productSearch) && (
                <Button className="ml-auto text-primary" variant="ghost" size="sm" onClick={browse}>
                  查看全部
                </Button>
              )}
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 min-[80.0625rem]:grid-cols-4">
              {visible.map(({ key, path, icon: Icon, name, description }) => (
                <Link
                  key={key}
                  to={path}
                  className="flex min-h-[83px] flex-col gap-2 rounded-lg border border-transparent bg-primary/4 p-3 hover:border-primary/35 hover:bg-primary/10 hover:text-primary sm:flex-row"
                >
                  <Icon className="mt-0.5 size-[18px] shrink-0 text-primary" />
                  <div>
                    <b className="font-semibold">{name}</b>
                    <p className="mt-1 text-xs leading-[18px] text-balance text-muted-foreground">{description}</p>
                  </div>
                </Link>
              ))}
              {!visible.length && (
                <div role="status" className="col-span-full text-center text-muted-foreground">
                  {invalid ? '搜索词不能超过 80 个字符' : '未找到匹配产品'}
                  <Button variant="ghost" size="sm" className="text-primary" onClick={browse}>
                    清空搜索
                  </Button>
                </div>
              )}
            </div>
          </Card>
          {identity && <MyTasks key={identity} identity={identity} userId={user?.id} />}
        </section>
        <aside className="min-w-0 space-y-4">
          <Card data-panel="" className="flex min-h-[118px] items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-linear-to-br from-primary to-chart-2 text-lg font-semibold text-primary-foreground">
              {name.slice(0, 1)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-semibold">{name}</p>
              <p className="my-1 truncate text-xs text-muted-foreground">{tenant || user?.tenantName}</p>
              <span className="rounded bg-primary/10 px-2 py-1 text-xs text-primary">
                {admin ? '平台管理员' : '普通成员'}
              </span>
            </div>
            <Button asChild size="icon" variant="secondary" className="ml-auto rounded-full">
              <Link to="/user/settings" aria-label="账号设置">
                <ArrowUpRight />
              </Link>
            </Button>
          </Card>
          {identity && <Delivery identity={identity} />}
          <Card data-panel="">
            <h2>
              <Zap />
              快捷入口
            </h2>
            {shortcuts.map(({ name, path, icon: Icon }) => (
              <Link
                key={path}
                to={path}
                className="flex items-center gap-2 rounded-lg p-2 text-[13px] hover:bg-primary/10 hover:text-primary"
              >
                <Icon className="size-[18px]" />
                {name}
                <ChevronRight className="ml-auto size-4 text-muted-foreground" />
              </Link>
            ))}
          </Card>
        </aside>
      </div>
    </div>
  )
}
