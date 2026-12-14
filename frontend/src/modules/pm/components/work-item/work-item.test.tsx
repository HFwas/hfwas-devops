import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { STATUS_DOT_CLASS } from '@/components/console/status'
import {
  WorkItemCard, WorkItemDueDate, WorkItemKey, WorkItemPerson, WorkItemPriority, WorkItemStatus,
  WorkItemTitleLink, WorkItemType,
} from './index'

const render = renderToStaticMarkup
const people = new Map([
  ['9007199254740993', { displayName: '陈思远', username: 'chen' }],
  ['7', { displayName: ' ', username: 'lin' }],
])

describe('工作项展示契约', () => {
  it('PM01 项目类型名和自定义终态优先，未知值按编码展示', () => {
    expect(render(<WorkItemType code="bug" types={[{ code: 'bug', name: '生产故障' }]} />)).toContain('生产故障')
    expect(render(<WorkItemType code="audit" />)).toContain('audit')
    const definition = { statusCode: 'verified', statusName: '已验收', isFinal: 1 }
    const status = render(<WorkItemStatus definition={definition} />)
    expect(status).toContain('已验收')
    expect(status).toContain(STATUS_DOT_CLASS.success)
    const unknown = render(<WorkItemStatus code="legacy" definition={definition} />)
    expect(unknown).toContain('legacy')
    expect(unknown).not.toContain('已验收')
    expect(render(<WorkItemStatus />)).toContain('未设置')
  })

  it('PM02 编号、优先级及时间保留业务语义', () => {
    expect(render(<WorkItemKey />)).toContain('—')
    for (const [value, label] of Object.entries({ critical: '紧急', HIGH: '高', medium: '中', low: '低', p0: 'p0' })) {
      expect(render(<WorkItemPriority value={value} />)).toContain(label)
    }
    expect(render(<WorkItemPriority />)).toBe('—')
    const value = '2026-12-14T18:00:00'
    expect(render(<WorkItemDueDate value={value} />)).toContain('>2026-12-14<')
    expect(render(<WorkItemDueDate value={value} withTime />)).toContain('>2026-12-14 18:00:00<')
    expect(render(<WorkItemDueDate withTime />)).toBe('未设置')
  })

  it('PM03 保留长 ID，区分未分配、未解析和缺少昵称', () => {
    expect(render(<WorkItemPerson people={people} id="9007199254740993" />)).toContain('陈思远')
    expect(render(<WorkItemPerson people={people} id="9007199254740992" />)).toContain('#9007199254740992')
    expect(render(<WorkItemPerson people={people} id={7} />)).toContain('lin')
    expect(render(<WorkItemPerson people={people} />)).toContain('未分配')
  })

  it('PM04 标题和卡片均为单一链接，不丢失 URL 与完整文本', () => {
    const title = '流水线回归'.repeat(30)
    const to = '/pm/projects/10/items/task?detail=9007199254740993'
    const item = { title, itemKey: 'DEV-1', assigneeId: 7, priority: 'critical' }
    for (const view of [
      <WorkItemTitleLink title={title} to={to} />,
      <WorkItemCard item={item} people={people} to={to} />,
    ]) {
      const html = render(<MemoryRouter>{view}</MemoryRouter>)
      expect(html.match(/<a /g)).toHaveLength(1)
      expect(html).toContain(`href="${to}"`)
      expect(html).toContain(`title="${title}"`)
      expect(html).not.toContain('<button')
    }
  })
})
