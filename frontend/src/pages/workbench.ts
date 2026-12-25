import type { PipelineSummary } from '@/modules/pipeline/types/pipeline'
import { parseInstant } from '@/modules/pipeline/status'
import { CONSOLE_PRODUCTS } from '@/shared/console/products'

export function historyKey(userId: string, tenantId: string) {
  return 'workbench.recent.' + JSON.stringify([userId, tenantId])
}

export function recentProducts(key: string): string[] {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(key) ?? '[]')
    return Array.isArray(stored) ? stored.filter((value) => typeof value === 'string').slice(0, 6) : []
  } catch {
    return []
  }
}

export function recordProduct(key: string, product: string) {
  const recent = [product, ...recentProducts(key).filter((item) => item !== product)].slice(0, 6)
  try {
    sessionStorage.setItem(key, JSON.stringify(recent))
  } catch {
    // 禁用浏览器存储时仍允许进入产品。
  }
}

export function filterProducts(admin: boolean, category: string, search: string) {
  const keyword = search.trim().toLowerCase()
  return CONSOLE_PRODUCTS.filter(
    (item) =>
      !item.comingSoon &&
      (!item.adminOnly || admin) &&
      (!category || category === item.group) &&
      (item.name + item.description).toLowerCase().includes(keyword),
  )
}

export function summarize(rows: PipelineSummary[]) {
  const latest = rows
    .filter((row) => row.lastRunStatus && row.lastRunTime)
    .sort((a, b) => parseInstant(b.lastRunTime!) - parseInstant(a.lastRunTime!))
  const outcomes = latest.filter((row) => ['SUCCEEDED', 'FAILED'].includes(row.lastRunStatus!)).slice(0, 7)
  const succeeded = outcomes.filter((row) => row.lastRunStatus === 'SUCCEEDED').length
  return { latest: latest.slice(0, 3), outcomes, succeeded }
}
