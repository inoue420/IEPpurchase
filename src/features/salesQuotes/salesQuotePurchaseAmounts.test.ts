import { describe, expect, it } from 'vitest'
import { buildQuotePreview, getQuotePurchaseCosts, parseQuoteSettings, toFreeePayload, type QuotePrice, type QuoteSettings } from '../../../functions/src/salesQuoteModel'
import type { EcPurchaseCandidate } from '../rfqs/rfqItemRepository'
import { changePurchaseCandidateQuantity, fillSalesQuotePurchaseAmounts, getPurchaseAmountOptions, getPurchaseAmountUpdate } from './salesQuotePurchaseAmounts'

const blankPrice: QuotePrice = { rfqItemId: 'a', purchaseAmount: '', shippingFee: '', margin: '1.2', unitPrice: '', taxRate: 10, reducedTaxRate: false }
const settings: QuoteSettings = {
  partnerId: '1', quotationDate: '2026-11-27', expirationDate: '', subject: 'Quote', quotationNumber: '', partnerTitle: '御中',
  taxEntryMethod: 'out', taxFraction: 'omit', lineAmountFraction: 'omit', note: '', translationsReviewed: false, prices: [blankPrice],
}
const candidate = (price: number, purchasePlanned: boolean): EcPurchaseCandidate =>
  ({ price, purchasePlanned, storeProductName: 'Item', url: 'https://example.test/item' })
const sourceItem = {
  id: 'a', supplierResponseUnitPrice: 4200, ecPurchaseCandidates: [] as EcPurchaseCandidate[], archivedAt: null, status: 'quoted' as const,
}

const confirmedLine = {
  rfqItemId: 'a', lineNo: 6, partNumber: 'F-01356', quantity: 5, unit: '個',
  originalDescription: 'ピンネイル', translatedDescription: 'Pin Nail', outputDescription: 'Pin Nail',
}
const confirmedItems = [{ id: 'a', quantity: confirmedLine.quantity }]

describe('販売見積の購入金額', () => {
  it('仕入先回答単価を空欄に取り込み、数量を掛ける前の販売単価を計算する', () => {
    const result = fillSalesQuotePurchaseAmounts(settings, getPurchaseAmountOptions([sourceItem]), confirmedItems)
    expect(result.prices[0]).toMatchObject({ purchaseAmount: '4200', purchaseAmountSource: 'supplier', unitPrice: '5300' })
    expect(settings.prices[0]).toEqual(blankPrice)
    const preview = buildQuotePreview(parseQuoteSettings(result), [{
      rfqItemId: 'a', lineNo: 6, partNumber: 'F-01356', quantity: 5, unit: '個',
      originalDescription: 'ピンネイル', translatedDescription: 'Pin Nail', outputDescription: 'Pin Nail',
    }])
    expect(preview.settings.prices[0].purchaseAmountSource).toBe('supplier')
    expect(preview.lines[0].amount).toBe(26500)
    const payload = toFreeePayload(preview, 1, 'Quote')
    expect(payload.lines[0]).toMatchObject({ quantity: 5, unit_price: '5300' })
    expect(payload.lines[0]).not.toHaveProperty('purchaseAmountSource')
  })

  it('購入予定のEC候補が1件なら単価と単位あたりの送料にマージンを掛ける', () => {
    const planned = { ...candidate(2000, true), shippingFee: 300, comment: '翌日発送' }
    const options = getPurchaseAmountOptions([{ ...sourceItem, ecPurchaseCandidates: [planned, candidate(500, false)] }])
    const result = fillSalesQuotePurchaseAmounts(settings, options, confirmedItems)
    expect(result.prices[0]).toMatchObject({ purchaseAmountSource: 'ec', purchasePricingMethod: 'weighted', unitPrice: '2800', purchaseCandidates: [
      { price: 2000, shippingFee: 300, comment: '翌日発送', purchaseQuantity: '5' },
    ] })
  })

  it('複数候補の初期数量は空欄で、入力した数量と送料で販売単価を算出する', () => {
    const first = { ...candidate(1000, true), shippingFee: 350, comment: 'A店' }
    const second = { ...candidate(2000, true), shippingFee: 200, url: 'https://other.example.test/item', comment: 'B店' }
    const options = getPurchaseAmountOptions([{ ...sourceItem, ecPurchaseCandidates: [first, second, candidate(500, false)] }])
    const result = fillSalesQuotePurchaseAmounts(settings, options, confirmedItems)
    const initial = result.prices[0]
    expect(initial).toMatchObject({ unitPrice: '', purchaseCandidates: [{ purchaseQuantity: '' }, { purchaseQuantity: '' }] })
    const partial = changePurchaseCandidateQuantity(initial, 0, '2', 5)
    expect(partial.unitPrice).toBe('')
    expect(changePurchaseCandidateQuantity(partial, 1, '4', 5).unitPrice).toBe('')
    const allocated = changePurchaseCandidateQuantity(partial, 1, '3', 5)
    const preview = buildQuotePreview(parseQuoteSettings({ ...result, prices: [allocated] }), [confirmedLine])
    // [(1000 + 350) × 2 + (2000 + 200) × 3] × 1.2 ÷ 5 = 2232, rounded to 2200.
    const costs = getQuotePurchaseCosts(allocated, 5)!
    expect(costs.shippingMillis / costs.quantityMillis).toBe(260n)
    expect(preview.settings.prices[0]).toMatchObject({ purchaseAmountSource: 'ec', purchasePricingMethod: 'weighted', unitPrice: '2200', purchaseCandidates: [
      { price: 1000, shippingFee: 350, comment: 'A店', purchaseQuantity: '2' },
      { price: 2000, shippingFee: 200, comment: 'B店', purchaseQuantity: '3' },
    ] })
    expect(preview.lines[0].amount).toBe(11000)
    expect(toFreeePayload(preview, 1, 'Quote').lines[0]).not.toHaveProperty('purchaseCandidates')
    expect(() => buildQuotePreview(parseQuoteSettings({ ...result, prices: [{ ...allocated, unitPrice: '2100' }] }), [confirmedLine]))
      .toThrow('購入予定候補の原価')
    const reordered = getPurchaseAmountOptions([{ ...sourceItem, ecPurchaseCandidates: [second, { ...first, shippingFee: 0 }] }])
    expect(getPurchaseAmountUpdate(allocated, reordered.get('a'), 5)?.purchaseCandidates).toMatchObject([
      { url: second.url, purchaseQuantity: '3' }, { url: first.url, shippingFee: 0, purchaseQuantity: '2' },
    ])
  })

  it('小数数量を正確に合計し、購入しない候補の送料を除く', () => {
    const first = { ...candidate(0, true), shippingFee: 125 }
    const second = { ...first, shippingFee: 80, url: 'https://other.example.test/item' }
    const options = getPurchaseAmountOptions([{ ...sourceItem, ecPurchaseCandidates: [first, second] }])
    const [initial] = fillSalesQuotePurchaseAmounts(settings, options, [{ id: 'a', quantity: 0.5 }]).prices
    const allocated = changePurchaseCandidateQuantity(initial, 0, '0.500', 0.5)
    expect(allocated.unitPrice).toBe('200')
    expect(getQuotePurchaseCosts(allocated, 0.5)).toMatchObject({
      matchesQuote: true, quantityMillis: 500n, shippingMillis: 62_500n,
    })
    for (const invalid of ['-1', '0.0001', '0.2.1']) {
      expect(changePurchaseCandidateQuantity(allocated, 1, invalid, 0.5).unitPrice).toBe('')
    }
    const one = changePurchaseCandidateQuantity(initial, 0, '0.1', 0.3)
    expect(changePurchaseCandidateQuantity(one, 1, '0.2', 0.3).unitPrice).toBe('100')
  })

  it('旧保存版は平均原価を維持し、数量を入力した時点で配分方式に切り替える', () => {
    const purchaseCandidates = [
      { storeProductName: 'A店', url: 'https://example.test/a', price: 1000, shippingFee: 200 },
      { storeProductName: 'B店', url: 'https://example.test/b', price: 2000 },
    ]
    const oldPrice: QuotePrice = { ...blankPrice, purchaseAmountSource: 'ec', purchaseCandidates, unitPrice: '1900' }
    const oldSettings = { ...settings, prices: [oldPrice] }
    const preview = buildQuotePreview(parseQuoteSettings(oldSettings), [confirmedLine])
    expect(preview.lines[0].unitPrice).toBe('1900')
    expect(fillSalesQuotePurchaseAmounts(oldSettings, new Map(), confirmedItems)).toBe(oldSettings)
    const allocated = changePurchaseCandidateQuantity(oldPrice, 1, '5', 5)
    expect(allocated.unitPrice).toBe('2400')
    expect(allocated.purchaseCandidates?.map(candidate => candidate.purchaseQuantity)).toEqual(['', '5'])
    expect(oldPrice.purchaseCandidates?.[0]).not.toHaveProperty('purchaseQuantity')
  })

  it('旧方式の数量付き保存版を読み、編集時に同じ配分を加重平均で再計算する', () => {
    const price: QuotePrice = {
      ...blankPrice, purchaseAmountSource: 'ec', unitPrice: '2100', purchaseCandidates: [
        { storeProductName: 'A店', url: 'https://example.test/a', price: 1000, shippingFee: 200, purchaseQuantity: '2' },
        { storeProductName: 'B店', url: 'https://example.test/b', price: 2000, purchaseQuantity: '3' },
      ],
    }
    const saved = { ...settings, prices: [price] }
    expect(buildQuotePreview(parseQuoteSettings(saved), [confirmedLine]).lines[0].unitPrice).toBe('2100')
    const edited = fillSalesQuotePurchaseAmounts(saved, new Map(), confirmedItems)
    expect(edited.prices[0]).toMatchObject({ purchasePricingMethod: 'weighted', purchaseCandidates: price.purchaseCandidates, unitPrice: '2000' })
    expect(saved.prices[0]).not.toHaveProperty('purchasePricingMethod')
  })

  it('送料やコメントだけの変更も検出し、既存の候補は反映操作まで保持する', () => {
    const original = { ...candidate(1000, true), shippingFee: 200 }
    const saved = fillSalesQuotePurchaseAmounts(settings, getPurchaseAmountOptions([{ ...sourceItem, ecPurchaseCandidates: [original] }]), confirmedItems)
    const options = getPurchaseAmountOptions([{ ...sourceItem, ecPurchaseCandidates: [{ ...original, shippingFee: 0, comment: '送料無料' }] }])
    expect(fillSalesQuotePurchaseAmounts(saved, options, confirmedItems)).toBe(saved)
    expect(getPurchaseAmountUpdate(saved.prices[0], options.get('a'), 5)?.purchaseCandidates?.[0]).toMatchObject({ shippingFee: 0, comment: '送料無料', purchaseQuantity: '5' })
  })

  it('0円を価格として扱い、回答なしやキャンセル品目は空欄を維持する', () => {
    const options = getPurchaseAmountOptions([
      { ...sourceItem, supplierResponseUnitPrice: 0, ecPurchaseCandidates: [candidate(100, false)] },
      { ...sourceItem, id: 'unquoted', supplierResponseUnitPrice: null },
      { ...sourceItem, id: 'cancelled', status: 'cancelled' },
    ])
    expect(options.get('a')).toEqual({ purchaseAmount: '0' })
    expect(options.size).toBe(1)
    expect(fillSalesQuotePurchaseAmounts(settings, options, confirmedItems).prices[0].unitPrice).toBe('0')
    expect(fillSalesQuotePurchaseAmounts(settings, new Map(), confirmedItems)).toBe(settings)
  })

  it('仕入先回答やEC購入予定の更新で、入力済みの金額を自動で上書きしない', () => {
    const nonemptyPrices: QuotePrice[] = [
      { ...blankPrice, purchaseAmount: '4000', unitPrice: '5000' },
      { ...blankPrice, purchaseAmount: '4000', unitPrice: '5000', purchaseAmountSource: 'manual' },
      { ...blankPrice, purchaseAmount: '4000', unitPrice: '5000', purchaseAmountSource: 'supplier' },
      { ...blankPrice, purchaseAmount: '3000', unitPrice: '3800', purchaseAmountSource: 'ec' },
      { ...blankPrice, unitPrice: '5000' },
      { ...blankPrice, purchaseAmountSource: 'manual' },
    ]
    const supplier = getPurchaseAmountOptions([sourceItem])
    const ec = getPurchaseAmountOptions([{ ...sourceItem, ecPurchaseCandidates: [candidate(5000, true)] }])
    const multiple = getPurchaseAmountOptions([{ ...sourceItem, ecPurchaseCandidates: [candidate(1000, true), candidate(2000, true)] }])
    for (const price of nonemptyPrices) {
      const existing = { ...settings, prices: [price] }
      expect(fillSalesQuotePurchaseAmounts(existing, supplier, confirmedItems)).toBe(existing)
      expect(fillSalesQuotePurchaseAmounts(existing, ec, confirmedItems)).toBe(existing)
      expect(fillSalesQuotePurchaseAmounts(existing, multiple, confirmedItems)).toBe(existing)
      expect(fillSalesQuotePurchaseAmounts(existing, new Map(), confirmedItems)).toBe(existing)
    }
  })

  it('変更の確認では現在の価格を保ち、送料とマージンを含めた反映後の単価を提示する', () => {
    const price: QuotePrice = { ...blankPrice, purchaseAmount: '4000', purchaseAmountSource: 'manual', shippingFee: '200', margin: '1.5', unitPrice: '8400', taxRate: 8 }
    const suggestion = getPurchaseAmountOptions([sourceItem]).get('a')
    expect(getPurchaseAmountUpdate(price, suggestion, 5)).toEqual({ ...price, purchaseAmount: '4200', purchaseAmountSource: 'supplier', unitPrice: '8800' })
    expect(price).toMatchObject({ purchaseAmount: '4000', purchaseAmountSource: 'manual', unitPrice: '8400' })
    expect(getPurchaseAmountUpdate({ ...price, purchaseAmount: '4200' }, suggestion, 5)).toBeUndefined()
  })

  it('出所の記録がない既存版を読み込み、不正な出所は拒否する', () => {
    const price = { ...blankPrice, purchaseAmount: '4000', unitPrice: '5000' }
    expect(parseQuoteSettings({ ...settings, prices: [price] }).prices[0]).toEqual(price)
    expect(() => parseQuoteSettings({ ...settings, prices: [{ ...price, purchaseAmountSource: 'unknown' }] }))
      .toThrow('購入金額の出所が不正です。')
  })
})
