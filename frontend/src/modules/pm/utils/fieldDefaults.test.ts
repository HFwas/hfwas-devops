import { expect, it } from 'vitest'
import { prefill } from './fieldDefaults'

it('prefill', () => {
  const fields = Object.entries({
    title: '预填',
    note: '说明',
    score: '0',
    tags: ['A'],
    hidden: '隐藏',
    owner: '失效',
    status: 'closed',
  }).map(([fieldKey, defaultValue]) => ({
    fieldKey,
    fieldName: fieldKey,
    fieldType: 'TEXT',
    defaultValue,
    showInCreate: fieldKey !== 'hidden',
  }))
  expect(
    prefill(fields, { owner: [], tags: [{ value: 'A', label: '选项' }] }, { title: '手填', note: '' }),
  ).toEqual({ title: '手填', note: '', score: '0', tags: ['A'], hidden: '隐藏' })
})
