import { useRef, useState } from 'react'
import { House, LayoutGrid, Search, Star, Users } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { menuForScope } from '@/shared/console/navigation'
import { groupProducts } from '@/shared/console/products'

interface CatalogProps {
  isAdmin: boolean
  current?: string
  saved: string[]
  toggle: (key: string) => void
  close: () => void
}

const navStyle = 'w-full justify-start gap-3 h-10 font-semibold max-[680px]:w-auto max-[680px]:px-2 [&_svg]:size-[18px] aria-pressed:bg-linear-to-r aria-pressed:from-chart-4/10 aria-pressed:to-primary/10 aria-pressed:[&_svg]:text-primary'
const tagStyle = 'rounded border px-1 py-px text-[11px] font-normal whitespace-nowrap'

export function ProductCatalog({ isAdmin, current, saved, toggle, close }: CatalogProps) {
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('全部')
  const [favorites, setFavorites] = useState(false)
  const groups = groupProducts(undefined, isAdmin)
  const keyword = query.trim().toLowerCase()
  const invalid = keyword.length > 80
  const visible = groups.filter(({ group }) => category === '全部' || group === category)
    .map(({ group, items }) => ({
      group,
      items: items.filter(item => !favorites || saved.includes(item.key)).map(item => {
        const shortcuts = ['pipeline', 'argo'].includes(item.key)
          ? menuForScope(item.key, { isAdmin }).flatMap(menu => menu.items).filter(link => link.to !== item.path)
          : []
        return { ...item, shortcuts }
      }).filter(item => [item.name, item.description, ...item.shortcuts.map(link => link.label)]
        .join(' ').toLowerCase().includes(keyword)),
    })).filter(group => group.items.length)

  function go(path: string) {
    close()
    void navigate(path)
  }

  function filter(value: string, group = '全部') {
    setQuery(value)
    setCategory(group)
    if (results.current) results.current.scrollTop = 0
  }

  function select(group = '全部', onlySaved = false) {
    setFavorites(onlySaved)
    filter('', group)
    input.current?.focus()
  }

  const emptyFavorites = favorites && !groups.some(g => g.items.some(item => saved.includes(item.key)))
  const message = emptyFavorites ? '还没有收藏的产品' : invalid ? '搜索词不能超过 80 个字符' : '未找到匹配的产品'

  return (
    <DialogContent
      aria-describedby={undefined}
      onOpenAutoFocus={event => { event.preventDefault(); input.current?.focus() }}
      overlayClassName="top-(--header-height)"
      className="top-(--header-height) left-0 flex h-[calc(100dvh-var(--header-height))] max-w-[1060px] translate-x-0 translate-y-0 rounded-none border-0 bg-linear-to-br from-sidebar to-primary/5 bg-background p-0 shadow-none max-[680px]:flex-col [&>button]:top-5 max-[680px]:[&>button]:top-16 [&>button]:right-5"
    >
      <aside className="flex w-60 shrink-0 flex-col gap-1 overflow-auto border-r bg-background/60 px-2 py-4 max-[680px]:w-full max-[680px]:flex-row max-[680px]:p-1">
        <Button variant="ghost" className={navStyle} onClick={() => go('/workbench')}><House />工作台</Button>
        {isAdmin && <Button variant="ghost" className={navStyle} onClick={() => go('/user/accounts')}><Users />用户中心</Button>}
        <Button variant="ghost" className={navStyle} aria-pressed={favorites} onClick={() => select('全部', true)}><Star />我的收藏</Button>
        <Button variant="ghost" className={navStyle} aria-pressed={!favorites} onClick={() => select()}><LayoutGrid />产品与服务</Button>
        {!favorites && (
          <nav aria-label="产品分类" className="flex flex-col gap-1 max-[680px]:flex-row">
            {['全部', ...groups.map(g => g.group)].map(group => (
              <Button key={group} variant="ghost" size="sm" aria-pressed={category === group}
                className="justify-start pl-[42px] text-[13px] font-normal text-muted-foreground aria-pressed:bg-muted aria-pressed:font-semibold aria-pressed:text-primary max-[680px]:pl-2"
                onClick={() => select(group)}>{group}</Button>
            ))}
          </nav>
        )}
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col px-3 pt-3.5">
        <DialogTitle className="text-base leading-[30px]">{favorites ? '我的收藏' : '产品与服务'}</DialogTitle>
        <p className="mt-1 mb-3.5 text-xs text-muted-foreground">{favorites ? '点击星标可取消收藏' : '选择产品，进入对应的控制台'}</p>
        <label className="mb-3 flex items-center gap-2 border-b px-2.5 text-muted-foreground has-[:focus-visible:not(:placeholder-shown)]:border-primary">
          <Search className="size-4" />
          <Input ref={input} type="search" value={query} aria-label="搜索产品" aria-invalid={invalid}
            placeholder="请输入关键词" onChange={event => filter(event.target.value)}
            className="h-[34px] border-0 bg-transparent px-0 text-[13px] text-foreground shadow-none focus-visible:ring-0" />
        </label>
        <div ref={results} aria-live="polite" className="space-y-2.5 overflow-auto pb-4">
          {invalid || !visible.length ? (
            <div className="rounded-xl bg-card py-16 text-center text-sm">
              {message}
              <Button variant="ghost" className="mx-auto mt-2 flex text-primary" onClick={() => select('全部', favorites && !emptyFavorites)}>
                {emptyFavorites ? '浏览全部产品' : '清空搜索'}
              </Button>
            </div>
          ) : visible.map(({ group, items }) => (
            <section key={group} className="rounded-xl bg-card px-6 py-[17px]">
              <h2 className="mb-3 text-base font-semibold">{group}</h2>
              <div className="grid grid-cols-3 gap-x-6 gap-y-3 max-[900px]:grid-cols-2 max-[680px]:grid-cols-1">
                {items.map(item => {
                  const active = current === item.key
                  const starred = saved.includes(item.key)
                  return (
                    <div key={item.key} className="min-w-0 text-[13px] leading-[22px] text-muted-foreground">
                      <div className={cn('group/product -mx-2 flex items-center rounded-lg',
                        active ? 'bg-[color-mix(in_oklab,var(--primary)_15%,var(--card))] text-primary'
                          : !item.comingSoon && 'text-foreground hover:bg-[color-mix(in_oklab,var(--primary)_8%,var(--card))] focus-within:bg-[color-mix(in_oklab,var(--primary)_8%,var(--card))]')}>
                        <Button variant="ghost" disabled={item.comingSoon} aria-current={active ? 'page' : undefined}
                          className="h-auto min-w-0 flex-1 justify-start px-2 py-1.5 text-left font-semibold whitespace-normal hover:bg-transparent hover:text-primary disabled:opacity-100"
                          onClick={() => go(item.path)}>
                          <span className="wrap-anywhere">{item.name}</span>
                          {active && <span className={tagStyle}>当前</span>}
                          {item.comingSoon && <span className={tagStyle}>即将推出</span>}
                        </Button>
                        {!item.comingSoon && (
                          <Button variant="ghost" size="icon" aria-label={'收藏' + item.name} aria-pressed={starred}
                            className="text-chart-1 hover:bg-transparent hover:text-chart-1 [@media(hover:hover)]:opacity-0 group-hover/product:opacity-100 group-focus-within/product:opacity-100 aria-pressed:opacity-100"
                            onClick={() => { toggle(item.key); if (favorites) input.current?.focus() }}>
                            <Star className={starred ? 'fill-current' : undefined} />
                          </Button>
                        )}
                      </div>
                      <p className="mt-1 wrap-anywhere">{item.description}</p>
                      {item.shortcuts.map(link => (
                        <Button key={link.key} variant="ghost" className="-mx-2 flex h-8 w-full justify-start px-2 text-[13px] font-normal hover:text-primary"
                          onClick={() => go(link.to)}>{link.label}</Button>
                      ))}
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </DialogContent>
  )
}
