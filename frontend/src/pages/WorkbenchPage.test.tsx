import { describe, expect, it } from 'vitest'
import { filterProducts, historyKey, recentProducts, recordProduct, summarize } from './workbench'

describe('Workbench', () => {
  it('filters products', () => {
    expect(filterProducts(true, '', '')).toHaveLength(7)
    expect(filterProducts(false, '', '')).toHaveLength(6)
    expect(filterProducts(true, '效率工具', '')).toHaveLength(3)
    expect(filterProducts(true, '', ' PDF ')).toHaveLength(2)
    expect(filterProducts(true, '', '数据库')).toHaveLength(0)
  })

  it('isolates history', () => {
    const key = historyKey('ada', '1')
    for (const product of ['pm', 'pipeline', 'container', 'file-parser', 'docgen', 'image', 'argo', 'image']) {
      recordProduct(key, product)
    }
    expect(recentProducts(key)).toEqual(['image', 'argo', 'docgen', 'file-parser', 'container', 'pipeline'])
    expect(recentProducts(historyKey('ada', '2'))).toEqual([])
    expect(recentProducts(historyKey('bob', '1'))).toEqual([])
    sessionStorage.removeItem(key)
  })

  it('summarizes latest outcomes', () => {
    const rows = Array.from({ length: 10 }, (_, id) => ({
      id,
      name: String(id),
      repoUrl: '',
      gitRef: '',
      lastRunTime: '2026-12-25 10:0' + id + ':00',
      lastRunStatus: id === 9 ? 'RUNNING' : id === 8 ? 'FAILED' : 'SUCCEEDED',
    }))
    const result = summarize([...rows, { ...rows[0], lastRunTime: null }])
    expect(result.latest.map((row) => row.id)).toEqual([9, 8, 7])
    expect(result.outcomes).toHaveLength(7)
    expect(result.succeeded).toBe(6)
    expect(summarize([rows[9]]).outcomes).toEqual([])
  })
})
