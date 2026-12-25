import { ChevronsUpDown, LayoutDashboard, Users } from 'lucide-react'
import { useLocation } from 'react-router'
import { useState } from 'react'
import { Dialog, DialogTrigger } from '@/components/ui/dialog'
import { ProductCatalog } from './ProductCatalog'
import { SidebarMenuButton } from '@/components/ui/sidebar'
import { resolveShellScope } from '@/shared/console/navigation'
import { resolveActiveProduct } from '@/shared/console/products'

/**
 * 产品切换器。
 * - `variant="header"`：全局 header 左侧的品牌入口（HFWAS DevOps / 产品选择），当前产品名单独展示。
 * - `variant="sidebar"`：旧版侧栏入口，保留给未迁移的调用方。
 */
export function ProductSwitcher({
  isAdmin,
  variant = 'sidebar',
}: {
  isAdmin: boolean
  variant?: 'sidebar' | 'header'
}) {
  const [open, setOpen] = useState(false)
  const [saved, setSaved] = useState<string[]>([])
  const location = useLocation()
  const product = resolveActiveProduct(location.pathname)
  const scope = resolveShellScope(location.pathname)
  const title = product?.name ?? (scope === 'user' ? '用户中心' : '选择产品')
  const subtitle = product?.description ?? 'HFWAS DevOps'
  const Icon = product?.icon ?? (scope === 'user' ? Users : LayoutDashboard)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {variant === 'header' ? (
          <button
            type="button"
            aria-label="切换产品"
            className="flex shrink-0 items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-accent"
          >
            <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <LayoutDashboard className="size-4" />
            </span>
            <span className="grid leading-tight">
              <span className="text-sm font-semibold">HFWAS DevOps</span>
              <span className="text-[11px] text-muted-foreground">产品选择</span>
            </span>
            <ChevronsUpDown className="size-4 text-muted-foreground" />
          </button>
        ) : (
          <SidebarMenuButton
            size="lg"
            tooltip={title}
            aria-label="切换产品"
            className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
          >
            <span className="flex size-8 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
              <Icon className="size-4" />
            </span>
            <span className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-semibold">{title}</span>
              <span className="truncate text-xs text-muted-foreground">{subtitle}</span>
            </span>
            <ChevronsUpDown className="ml-auto" />
          </SidebarMenuButton>
        )}
      </DialogTrigger>
      {open && (
        <ProductCatalog
          isAdmin={isAdmin}
          current={product?.key}
          saved={saved}
          toggle={(key) => setSaved((keys) => keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key])}
          close={() => setOpen(false)}
        />
      )}
    </Dialog>
  )
}
