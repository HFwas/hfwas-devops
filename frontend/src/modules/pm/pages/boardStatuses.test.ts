import { expect, it } from 'vitest'
import { boardStatuses } from './boardStatuses'

it('保留空列并追加历史状态，已配置的状态只出现一次', () => {
  const columns = boardStatuses([
    { statusCode: 'done', statusName: '完成', sortOrder: 2 },
    { statusCode: 'open', statusName: '待办', sortOrder: 1 },
  ], { open: '120', legacy: 5 })
  expect(columns.map(column => column.statusName)).toEqual(['待办', '完成', 'legacy'])
})
