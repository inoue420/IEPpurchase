import { describe, expect, it } from 'vitest'
import { codexPurchaseDraftHref } from './codexPurchaseDraft'

describe('codexPurchaseDraftHref', () => {
  it('opens a local draft with one encoded prompt for all planned items in the RFQ', () => {
    const href = codexPurchaseDraftHref('https://ieppurchase.example', 'case?x=1&path=#')
    const link = new URL(href)

    expect(link.protocol).toBe('codex:')
    expect(link.hostname).toBe('new')
    expect([...link.searchParams.keys()]).toEqual(['prompt'])
    expect(link.searchParams.get('prompt')).toContain('https://ieppurchase.example/rfqs/case%3Fx%3D1%26path%3D%23')
    expect(link.searchParams.get('prompt')).toContain('案件内のすべての有効な明細を対象に')
    expect(link.searchParams.get('prompt')).toContain('サイトごとにまとめてカートに入れ')
  })
})
