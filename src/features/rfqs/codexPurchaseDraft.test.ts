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

  it('directs Codex to add Rakuten items to the cart and stop before checkout', () => {
    const link = new URL(codexPurchaseDraftHref('https://ieppurchase.example', 'case'))
    const prompt = link.searchParams.get('prompt')

    expect(prompt).toContain('楽天市場は事前許可を得ている前提で、ブラウザーからカート追加と内容確認まで')
    expect(prompt).toContain('数量を入力し「買い物かごに入れる」を押してください')
    expect(prompt).toContain('楽天市場以外で自動操作の許可を確認できないサイト')
    expect(prompt).toContain('注文手続き、既存カート商品の変更、IEPpurchaseの編集は行わない')
  })
})
