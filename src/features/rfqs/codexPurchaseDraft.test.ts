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

  it('directs Codex to use the same cart workflow for all stores and stop before checkout', () => {
    const link = new URL(codexPurchaseDraftHref('https://ieppurchase.example', 'case'))
    const prompt = link.searchParams.get('prompt')

    expect(prompt).toContain('保存済みURLから対象の商品ページを開いてください。\n型番・規格・販売単位を照合し')
    expect(prompt).toContain('一括追加に対応している場合はその機能を使ってください。結果が不明な追加は再試行しないでください。')
    expect(prompt).toContain('カート画面で商品と数量を確認し、追加済み・手動追加が必要・確認待ちの商品を報告してください。')
    expect(prompt).toContain('注文手続き、既存カート商品の変更、IEPpurchaseの編集は行わない')
  })
})
