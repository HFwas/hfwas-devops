import type { StatusDefinition } from '@/modules/pm/types'

export function boardStatuses(configured: StatusDefinition[], counts: Record<string, number | string>) {
  const columns = [...configured].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
  const seen = new Set(columns.map(column => column.statusCode))
  for (const code of Object.keys(counts).sort()) {
    if (!seen.has(code)) columns.push({ statusCode: code, statusName: code })
  }
  return columns
}
