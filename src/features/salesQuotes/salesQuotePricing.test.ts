import { describe, expect, it } from 'vitest'
import { buildQuotePreview, calculateSalesUnitPrice, freeeQuotationMemo, parseQuoteSettings, toFreeePayload, type ConfirmedLine } from '../../../functions/src/salesQuoteModel'
import { createFreeeQuotation, freeeResult } from '../../../functions/src/freeeQuotationTransport'
import { recalculateSalesQuoteSettings } from './salesQuoteSettingsEqual'

const line: ConfirmedLine = { rfqItemId: 'a', lineNo: 1, manufacturerName: 'ACME', partNumber: 'B-01', quantity: 2, unit: 'pcs', originalDescription: '六角ボルト', translatedDescription: 'Hex bolt', outputDescription: 'Hex bolt\nStainless steel' }
const settings = (change: Record<string, unknown> = {}) => parseQuoteSettings({ partnerId: '123', quotationDate: '2026-09-14', expirationDate: '', subject: 'Quotation', quotationNumber: '', partnerTitle: '御中', taxEntryMethod: 'out', taxFraction: 'omit', lineAmountFraction: 'omit', note: '', translationsReviewed: false, prices: [{ rfqItemId: 'a', unitPrice: '100.125', taxRate: 10, reducedTaxRate: false }], ...change })
const preview = () => buildQuotePreview(settings(), [line])
const payload = () => toFreeePayload(preview(), 456, 'IEPpurchase:rfq:v1')
const response = (change: Record<string, unknown> = {}) => ({ quotation: { id: 1, quotation_number: 'Q-1', company_id: 456, partner_id: 123, total_amount: 220, amount_tax: 20, lines: payload().lines, report_url: 'https://invoice.freee.co.jp/reports/1', ...change } })

it.each([['個', 'EA'], ['EA', 'EA'], ['kg', 'kg']])('uses %s as %s in the freee preview and payload', (unit, expectedUnit) => {
  const quoteSettings = settings({ subject: 'Quotation Response', prices: [{ rfqItemId: line.rfqItemId, unitPrice: '100', taxRate: 0, reducedTaxRate: false }] })
  const source = { ...line, unit }
  const quote = buildQuotePreview(quoteSettings, [source])
  expect(quote.lines[0]).toMatchObject({ unit: expectedUnit, quantity: 2, taxRate: 0 })
  expect(quote).toMatchObject({ subtotal: 200, tax: 0, total: 200 })
  expect(toFreeePayload(quote, 456, 'memo')).toMatchObject({ subject: 'Quotation Response', lines: [{ unit: expectedUnit, quantity: 2, tax_rate: 0 }] })
  expect(source.unit).toBe(unit)
})

describe('delivery location in freee quotations', () => {
  it('snapshots the selected name into POST /iv/quotations and verifies the response', async () => {
    const selected = settings({ deliveryLocationId: 'location', deliveryLocationName: '東京倉庫' })
    const data = toFreeePayload(buildQuotePreview(selected, [line]), 456, 'memo')
    expect(data.delivery_location).toBe('東京倉庫')
    expect(payload()).not.toHaveProperty('delivery_location')
    const fetcher: typeof fetch = async (url, init) => {
      expect(url).toBe('https://api.freee.co.jp/iv/quotations')
      expect(init?.method).toBe('POST')
      expect(JSON.parse(String(init?.body)).delivery_location).toBe('東京倉庫')
      return new Response(JSON.stringify(response({ delivery_location: '東京倉庫' })))
    }
    expect((await createFreeeQuotation(data, 'fake', 220, 20, fetcher)).verification).toBe('matched')
    expect(freeeResult(response({ delivery_location: '大阪倉庫' }), data, 220, 20).verification).toBe('needs_review')
    expect(freeeResult(response(), data, 220, 20).verification).toBe('needs_review')
  })
  it('rejects overlong names, control characters, and unpaired selections', () => {
    for (const change of [{ deliveryLocationName: '倉'.repeat(256), deliveryLocationId: 'x' }, { deliveryLocationName: '倉\n庫', deliveryLocationId: 'x' }, { deliveryLocationName: '倉庫' }, { deliveryLocationId: 'x' }]) expect(() => settings(change)).toThrow()
    expect(settings().deliveryLocationName).toBe('')
  })
})

describe('freee internal quotation memo', () => {
  it('uses exactly two lines with the RFQ page URL and case number, keeping customer-facing notes separate', () => {
    const memo = freeeQuotationMemo('rfq_a-1', 'RFQ-2026-000001', 1)
    expect(memo).toBe('案件リンク：https://ieppurchase.web.app/rfqs/rfq_a-1?freeeExportRevision=1\n案件番号：RFQ-2026-000001')
    const url = new URL(memo.split('\n')[0].slice('案件リンク：'.length))
    expect(url.pathname).toBe('/rfqs/rfq_a-1')
    const data = toFreeePayload(buildQuotePreview(settings({ note: 'Customer note' }), [line]), 456, memo)
    expect(data.memo).toBe(memo)
    expect(data.quotation_note).toBe('Customer note')
    expect(memo).not.toContain('IEPpurchase:')
    expect(memo.length).toBeLessThan(2000)
  })
  it('distinguishes identical revisions for recovery while keeping the same case URL path and number', () => {
    const first = freeeQuotationMemo('rfq', 'RFQ-2026-000001', 1), next = freeeQuotationMemo('rfq', 'RFQ-2026-000001', 2)
    expect(first).not.toBe(next)
    expect(first.split('\n')[1]).toBe(next.split('\n')[1])
    expect(new URL(next.split('\n')[0].slice('案件リンク：'.length)).pathname).toBe('/rfqs/rfq')
  })
  it('rejects missing case numbers, injected lines, invalid IDs and invalid revision numbers', () => {
    for (const number of [undefined, '', ' ', 'RFQ-1\nother', 'RFQ-1\u2028other']) expect(() => freeeQuotationMemo('rfq', number, 1)).toThrow()
    expect(() => freeeQuotationMemo('../other', 'RFQ-1', 1)).toThrow()
    for (const revision of [0, -1, 1.5, NaN]) expect(() => freeeQuotationMemo('rfq', 'RFQ-1', revision)).toThrow()
  })
})
describe('sales quote calculations and immutable translated lines', () => {
  it.each([
    ['1234', '', '1.2', '1500'],
    ['1234', '100', '1.2', '1700'],
    ['1997', '', '1.2', '2500'],
    ['31999', '', '1.2', '40000'],
    ['2588', '', '1.2', '3200'],
    ['1000', '', '1.2', '1300'],
    ['25', '', '1.9', '300'],
    ['1000', '100', '1', '1100'],
    ['1000', '', '0.5', '700'],
    ['1000', '', '1.999', '1000000'],
    ['0', '', '1.2', '0'],
  ])('divides cost %s plus shipping %s by (2 - %s), rounding to %s yen', (purchase, shipping, margin, expected) => {
    expect(calculateSalesUnitPrice(purchase, shipping, margin)).toBe(expected)
  })
  it('rejects margins that produce a zero or negative divisor and other invalid inputs', () => {
    expect(calculateSalesUnitPrice('', '', '1.2')).toBe('')
    for (const margin of ['0', '-1', '2', '2.001', '100', '', 'NaN', '1.0001']) {
      expect(calculateSalesUnitPrice('1000', '', margin)).toBe('')
      expect(() => settings({ prices: [{ rfqItemId: 'a', purchaseAmount: '1000', shippingFee: '', margin, unitPrice: '1300', taxRate: 10, reducedTaxRate: false }] })).toThrow('マージン')
    }
    expect(calculateSalesUnitPrice('1000', '-1', '1.2')).toBe('')
    expect(calculateSalesUnitPrice('1000000001', '', '1.2')).toBe('')
    expect(() => settings({ prices: [{ rfqItemId: 'a', purchaseAmount: '1000000000', shippingFee: '', margin: '1.999', unitPrice: '1000000000000', taxRate: 10, reducedTaxRate: false }] })).toThrow('販売単価')
  })
  it('recalculates a legacy draft for editing without changing its saved prices or manual prices', () => {
    const old = settings({ prices: [{ rfqItemId: 'a', purchaseAmount: '', shippingFee: '', margin: '1.2', unitPrice: '1200', taxRate: 10, reducedTaxRate: false }, { rfqItemId: 'b', unitPrice: '80', taxRate: 8, reducedTaxRate: false }] })
    old.prices[0].purchaseAmount = '1000'
    const snapshot = structuredClone(old)
    const edited = recalculateSalesQuoteSettings(old)
    expect(edited.prices[0].unitPrice).toBe('1300')
    expect(edited.prices[1].unitPrice).toBe('80')
    expect(parseQuoteSettings(edited)).toEqual(edited)
    expect(old).toEqual(snapshot)
  })
  it('keeps cost inputs internal and sends only the calculated unit price to freee', () => {
    const configured = settings({ prices: [{ rfqItemId: 'a', purchaseAmount: '1000', shippingFee: '', margin: '1.2', unitPrice: '1300', taxRate: 10, reducedTaxRate: false }] })
    const calculated = buildQuotePreview(configured, [line])
    expect(calculated).toMatchObject({ subtotal: 2600, tax: 260, total: 2860 })
    const data = toFreeePayload(calculated, 456, 'marker')
    expect(data.lines[0]).toMatchObject({ unit_price: '1300' })
    expect(data.lines[0]).not.toHaveProperty('purchaseAmount')
    expect(data.lines[0]).not.toHaveProperty('shippingFee')
    expect(data.lines[0]).not.toHaveProperty('margin')
    expect(() => settings({ prices: [{ rfqItemId: 'a', purchaseAmount: '1000', shippingFee: '', margin: '1.2', unitPrice: '1200', taxRate: 10, reducedTaxRate: false }] })).toThrow('÷（2−マージン）')
  })
  it('preserves source newlines while sending a single-line description without retranslation', () => {
    const original = structuredClone(line), p = preview(), data = payload()
    expect(line).toEqual(original)
    expect(p).toMatchObject({ subtotal: 200, tax: 20, total: 220 })
    expect(data.lines[0]).toMatchObject({ description: 'ACME B-01 Hex bolt Stainless steel', quantity: 2, unit: 'pcs', unit_price: '100.125', withholding: false })
    expect(data).not.toHaveProperty('expiration_date')
    expect(data).not.toHaveProperty('quotation_number')
    expect(JSON.stringify(data)).not.toContain('六角ボルト')
  })
  it('normalizes CRLF, tabs and line separators and rejects other control characters', () => {
    const source = { ...line, outputDescription: 'Hex\r\nbolt\tSteel\u2028M10\u2029End' }
    const p = buildQuotePreview(settings(), [source])
    expect(p.lines[0].description).toBe('ACME B-01 Hex bolt Steel M10 End')
    expect(p.lines[0].outputDescription).toBe(source.outputDescription)
    expect(toFreeePayload(p, 456, 'marker').lines[0].description).toBe(p.lines[0].description)
    expect(() => buildQuotePreview(settings(), [{ ...line, outputDescription: 'Hex' + String.fromCharCode(0) + 'bolt' }])).toThrow('制御文字')
  })
  it('rounds tax once per rate group, including inclusive prices', () => {
    const two = [line, { ...line, rfqItemId: 'b', lineNo: 2 }]
    const prices = two.map(s => ({ rfqItemId: s.rfqItemId, unitPrice: '3', taxRate: 10, reducedTaxRate: false }))
    expect(buildQuotePreview(settings({ prices }), two)).toMatchObject({ subtotal: 12, tax: 1, total: 13 })
    expect(buildQuotePreview(settings({ taxEntryMethod: 'in', prices }), two)).toMatchObject({ subtotal: 11, tax: 1, total: 12 })
  })
  it('uses exact decimal arithmetic and each selectable rounding mode', () => {
    const source = [{ ...line, quantity: 0.005 }]
    expect(buildQuotePreview(settings(), source).total).toBe(0)
    expect(buildQuotePreview(settings({ lineAmountFraction: 'round', taxFraction: 'round_up' }), source)).toMatchObject({ subtotal: 1, tax: 1, total: 2 })
    const prices = [{ rfqItemId: 'a', unitPrice: '1.999', taxRate: 0, reducedTaxRate: false }]
    expect(buildQuotePreview(settings({ prices }), [{ ...line, quantity: 1000 }]).total).toBe(1999)
  })
  it('keeps reduced and normal 8% tax groups separate and handles mixed rates', () => {
    const source = [line, { ...line, rfqItemId: 'b' }, { ...line, rfqItemId: 'c' }]
    const prices = [
      { rfqItemId: 'a', unitPrice: '4', taxRate: 8, reducedTaxRate: true },
      { rfqItemId: 'b', unitPrice: '4', taxRate: 8, reducedTaxRate: false },
      { rfqItemId: 'c', unitPrice: '50', taxRate: 10, reducedTaxRate: false },
    ]
    expect(buildQuotePreview(settings({ prices }), source)).toMatchObject({ subtotal: 116, tax: 10, total: 126 })
  })
  it('rejects missing or duplicate lines, invalid dates, prices and tax', () => {
    for (const change of [{ partnerId: '1.2' }, { quotationDate: '2026-02-30' }, { expirationDate: '2026-09-13' }, { taxFraction: 'unknown' }, { prices: [] }]) expect(() => settings(change)).toThrow()
    for (const unitPrice of ['', '-1', '1.0001', '1e2', '1000000001']) expect(() => settings({ prices: [{ rfqItemId: 'a', unitPrice, taxRate: 10, reducedTaxRate: false }] })).toThrow()
    expect(() => settings({ prices: [{ rfqItemId: 'a', unitPrice: '1', taxRate: 10, reducedTaxRate: true }] })).toThrow()
    expect(() => buildQuotePreview(settings(), [])).toThrow()
    expect(() => buildQuotePreview(settings(), [{ ...line, rfqItemId: 'missing' }])).toThrow()
  })
  it('accepts a leading-zero numeric freee partner ID and sends its numeric value', () => {
    const p = buildQuotePreview(settings({ partnerId: '00000111111' }), [line])
    expect(toFreeePayload(p, 456, 'marker').partner_id).toBe(111111)
  })
  it('rejects too long descriptions without truncating, accepts exactly 255 code points', () => {
    expect(buildQuotePreview(settings(), [{ ...line, manufacturerName: '', partNumber: '', outputDescription: 'x'.repeat(255) }]).lines[0].description.length).toBe(255)
    expect(() => buildQuotePreview(settings(), [{ ...line, outputDescription: 'x'.repeat(255) }])).toThrow('255')
    expect(() => buildQuotePreview(settings(), [{ ...line, outputDescription: ' ' }])).toThrow()
    expect(() => buildQuotePreview(settings(), [{ ...line, quantity: 0.0001 }])).toThrow('数量')
    expect(() => buildQuotePreview(settings(), [{ ...line, quantity: 100_000_000 }])).toThrow('数量')
  })
  it('requires explicit review for missing English and Japanese output', () => {
    for (const source of [{ ...line, translatedDescription: '' }, { ...line, outputDescription: 'ボルト' }]) {
      expect(() => buildQuotePreview(settings(), [source])).toThrow('翻訳確認')
      expect(buildQuotePreview(settings({ translationsReviewed: true }), [source]).warnings).toHaveLength(1)
    }
  })
})
describe('freee transport uses fake requests only', () => {
  it('maps the successful response and performs exactly one POST', async () => {
    let calls = 0
    const fetcher: typeof fetch = async (url, init) => {
      calls++; expect(url).toBe('https://api.freee.co.jp/iv/quotations'); expect(init?.method).toBe('POST')
      expect(JSON.parse(String(init?.body))).toEqual(payload())
      return new Response(JSON.stringify(response()))
    }
    await expect(createFreeeQuotation(payload(), 'fake', 220, 20, fetcher)).resolves.toMatchObject({ id: 1, verification: 'matched' })
    expect(calls).toBe(1)
  })
  it.each([400, 401, 403, 404, 422, 429])('allows a manual retry after explicit HTTP %i rejection without exposing upstream content', async status => {
    await expect(createFreeeQuotation(payload(), 'SECRET', 220, 20, async () => new Response('SECRET body', { status }))).rejects.toMatchObject({ retryable: true })
    await expect(createFreeeQuotation(payload(), 'SECRET', 220, 20, async () => new Response('SECRET body', { status }))).rejects.not.toThrow('SECRET')
  })
  it.each([408, 500, 502, 503])('treats HTTP %i as uncertain', async status => {
    await expect(createFreeeQuotation(payload(), 'fake', 220, 20, async () => new Response('', { status }))).rejects.toMatchObject({ retryable: false })
  })
  it('does not retry a timeout, lost connection, or malformed success', async () => {
    let calls = 0
    await expect(createFreeeQuotation(payload(), 'fake', 220, 20, async () => { calls++; throw new Error('SECRET') })).rejects.toMatchObject({ retryable: false })
    expect(calls).toBe(1)
    await expect(createFreeeQuotation(payload(), 'fake', 220, 20, async () => new Response('{}'))).rejects.toMatchObject({ retryable: false })
  })
  it('flags amount/text mismatches and refuses untrusted report links', () => {
    expect(freeeResult(response({ total_amount: 999 }), payload(), 220, 20).verification).toBe('needs_review')
    expect(freeeResult(response({ lines: [{ ...payload().lines[0], description: 'changed' }] }), payload(), 220, 20).verification).toBe('needs_review')
    expect(freeeResult(response({ report_url: 'https://freee.co.jp.attacker.test/a' }), payload(), 220, 20).reportUrl).toBe('')
  })
})

describe('freee rejection diagnostics', () => {
  it('returns documented validation reasons with a single request and redacts credentials', async () => {
    let calls = 0
    const fetcher: typeof fetch = async () => {
      calls++
      return new Response(JSON.stringify({ errors: [{ type: 'validation', messages: ['見積書番号を入力してください', 'credential SECRET', 'Bearer OTHER-TOKEN'] }], rawPayload: 'PRIVATE' }), { status: 400 })
    }
    let message = ''
    try { await createFreeeQuotation(payload(), 'SECRET', 220, 20, fetcher) } catch (error) { message = (error as Error).message }
    expect(calls).toBe(1)
    expect(message).toContain('見積書番号を入力してください')
    expect(message).not.toContain('SECRET')
    expect(message).not.toContain('OTHER-TOKEN')
    expect(message).not.toContain('PRIVATE')
    expect(message).not.toContain('再認可')
  })
  it('keeps definite rejection retryable even for malformed or excessive error bodies', async () => {
    for (const body of ['<html>PRIVATE</html>', '{}', JSON.stringify({ errors: [null, { messages: [null, {}] }] }), 'x'.repeat(32769)]) {
      await expect(createFreeeQuotation(payload(), 'fake', 220, 20, async () => new Response(body, { status: 400 }))).rejects.toMatchObject({ retryable: true })
    }
  })
  it('bounds error details and never converts uncertain server failures into retries', async () => {
    const body = JSON.stringify({ errors: [{ messages: Array.from({ length: 20 }, (_, i) => String(i) + 'x'.repeat(1000)) }] })
    let message = ''
    try { await createFreeeQuotation(payload(), 'fake', 220, 20, async () => new Response(body, { status: 422 })) } catch (error) { message = (error as Error).message }
    expect(message.length).toBeLessThan(1800)
    await expect(createFreeeQuotation(payload(), 'fake', 220, 20, async () => new Response(body, { status: 500 }))).rejects.toMatchObject({ retryable: false })
  })
})
