// Pure model shared by the browser preview and the server. Money is JPY.
import { deliveryLocationName } from './deliveryLocationModel'
export type Fraction = 'omit' | 'round' | 'round_up'
export type PurchaseAmountSource = 'ec' | 'supplier' | 'manual'
export interface QuotePurchaseCandidate {
  storeProductName: string
  url: string
  price: number
  shippingFee?: number
  comment?: string
  purchaseQuantity?: string
}
export interface QuotePrice {
  rfqItemId: string; purchaseAmount: string; shippingFee: string; margin: string
  unitPrice: string; taxRate: 0 | 8 | 10; reducedTaxRate: boolean
  purchaseAmountSource?: PurchaseAmountSource
  purchaseCandidates?: QuotePurchaseCandidate[]
  purchasePricingMethod?: 'weighted'
}
export interface QuoteSettings {
  deliveryLocationId?: string; deliveryLocationName?: string
  partnerId: string; quotationDate: string; expirationDate: string; subject: string
  quotationNumber: string; partnerTitle: '御中' | '様' | '(空白)'
  taxEntryMethod: 'in' | 'out'; taxFraction: Fraction; lineAmountFraction: Fraction
  note: string; translationsReviewed: boolean; prices: QuotePrice[]
}
export interface ConfirmedLine {
  rfqItemId: string; lineNo: number; partNumber: string; quantity: number; unit: string
  manufacturerName?: string; originalDescription: string; translatedDescription: string; outputDescription: string
}
export interface PricedLine extends ConfirmedLine, QuotePrice { description: string; amount: number }
export interface QuotePreview {
  settings: QuoteSettings; lines: PricedLine[]; subtotal: number; tax: number; total: number; warnings: string[]
}
export interface FreeeQuotePayload {
  delivery_location?: string
  company_id: number; partner_id: number; quotation_date: string; expiration_date?: string
  quotation_number?: string; subject: string; partner_title: string
  tax_entry_method: 'in' | 'out'; tax_fraction: Fraction; line_amount_fraction: Fraction
  withholding_tax_entry_method: 'out'; quotation_note: string; memo: string
  lines: { type: 'item'; description: string; quantity: number; unit: string; unit_price: string; tax_rate: number; reduced_tax_rate: boolean; withholding: false }[]
}

export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('入力形式が不正です。')
  return value as Record<string, unknown>
}
function text(value: unknown, label: string, max: number, required = true): string {
  if (typeof value !== 'string' || (required && !value.trim()) || [...value].length > max) throw new Error(`${label}は${required ? '1〜' : ''}${max}文字以内で入力してください。`)
  return value
}
function date(value: unknown, label: string, optional = false): string {
  if (optional && value === '') return ''
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw new Error(`${label}を正しく入力してください。`)
  return value
}
function choice<T extends string | number>(value: unknown, choices: readonly T[], label: string): T {
  if (!choices.includes(value as T)) throw new Error(`${label}が不正です。`)
  return value as T
}
function optionalMoney(value: unknown, label: string): string {
  if (value === undefined || value === '') return ''
  if (typeof value !== 'string' || !/^\d{1,10}$/.test(value) || Number(value) > 1_000_000_000) throw new Error(`${label}は0〜10億円の整数で入力してください。`)
  return value
}
function marginThousandths(margin: string): number {
  const marginValue = Number(margin)
  if (!/^\d+(\.\d{1,3})?$/.test(margin) || marginValue <= 0 || marginValue >= 2) return 0
  return Math.round(marginValue * 1000)
}
export function calculateSalesUnitPrice(purchaseAmount: string, shippingFee: string, margin: string): string {
  if (!purchaseAmount) return ''
  const purchase = Number(purchaseAmount), shipping = shippingFee === '' ? 0 : Number(shippingFee)
  if (!/^\d{1,10}$/.test(purchaseAmount) || purchase > 1_000_000_000) return ''
  if (shippingFee !== '' && (!/^\d{1,10}$/.test(shippingFee) || shipping > 1_000_000_000)) return ''
  // Use integer thousandths so decimal subtraction does not shift rounding ties.
  const multiplier = marginThousandths(margin)
  if (!multiplier) return ''
  const divisor = 2000 - multiplier
  return String(Math.round(((purchase + shipping) * 1000) / (divisor * 100)) * 100)
}

function quoteQuantityIsValid(quantity: number): boolean {
  return quantity > 0 && quantity <= 99_999_999.999 && /^\d+(\.\d{1,3})?$/.test(String(quantity))
}

export function purchaseQuantityMillis(value: string): bigint | undefined {
  if (value === '') return 0n
  return /^\d{1,8}(\.\d{0,3})?$/.test(value) ? millis(value) : undefined
}

export function getQuotePurchaseCosts(price: Pick<QuotePrice, 'purchaseCandidates' | 'purchasePricingMethod'>, quantity: number) {
  const candidates = price.purchaseCandidates
  if (!candidates?.length || !quoteQuantityIsValid(quantity)) return undefined
  const weighted = price.purchasePricingMethod === 'weighted'
  const allocated = candidates.some(candidate => candidate.purchaseQuantity !== undefined)
  const quoteMillis = millis(String(quantity))
  let quantityMillis = 0n, merchandiseMillis = 0n, shippingMillis = 0n
  for (const candidate of candidates) {
    const candidateMillis = allocated ? purchaseQuantityMillis(candidate.purchaseQuantity ?? '') : quoteMillis
    if (candidateMillis === undefined) return undefined
    quantityMillis += candidateMillis
    merchandiseMillis += BigInt(candidate.price) * candidateMillis
    if (candidateMillis > 0n) shippingMillis += BigInt(candidate.shippingFee ?? 0) * (weighted ? candidateMillis : 1000n)
  }
  return {
    allocated, weighted, quantityMillis, merchandiseMillis, shippingMillis,
    matchesQuote: !allocated || quantityMillis === quoteMillis,
  }
}

export function calculateQuoteUnitPrice(price: QuotePrice, quantity: number): string {
  if (!price.purchaseCandidates?.length) return calculateSalesUnitPrice(price.purchaseAmount, price.shippingFee, price.margin)
  const margin = marginThousandths(price.margin)
  const costs = getQuotePurchaseCosts(price, quantity)
  if (!margin || !costs?.matchesQuote) return ''
  const totalMillis = costs.merchandiseMillis + costs.shippingMillis
  if (costs.weighted) {
    return String(divide(totalMillis * BigInt(margin), costs.quantityMillis * 1000n * 100n, 'round') * 100n)
  }
  // Keep the original per-order shipping and margin formula for older revisions.
  const denominator = costs.quantityMillis * BigInt(2000 - margin) * 100n
  return String(divide(totalMillis * 1000n, denominator, 'round') * 100n)
}

function candidateMoney(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 1_000_000_000) throw new Error(`${label}は0〜10億円の整数で入力してください。`)
  return value
}

function parsePurchaseCandidates(value: unknown): QuotePurchaseCandidate[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 10) throw new Error('購入予定候補は1〜10件で指定してください。')
  const candidates = value.map(entry => {
    const candidate = record(entry)
    const quantity = candidate.purchaseQuantity
    if (quantity !== undefined && (typeof quantity !== 'string' || purchaseQuantityMillis(quantity) === undefined)) {
      throw new Error('購入数量は0以上、小数3桁以内で入力してください。')
    }
    return {
      storeProductName: text(candidate.storeProductName, 'ストア掲載商品名', 500),
      url: text(candidate.url, '商品URL', 2000),
      price: candidateMoney(candidate.price, '候補単価'),
      ...(candidate.shippingFee === undefined ? {} : { shippingFee: candidateMoney(candidate.shippingFee, '候補送料') }),
      ...(candidate.comment === undefined ? {} : { comment: text(candidate.comment, 'コメント', 500, false) }),
      ...(quantity === undefined ? {} : { purchaseQuantity: String(Number(quantity)) }),
    }
  })
  if (candidates.some(candidate => candidate.purchaseQuantity !== undefined) && candidates.some(candidate => candidate.purchaseQuantity === undefined)) {
    throw new Error('すべての候補に購入数量を指定してください。')
  }
  return candidates
}
export function parseQuoteSettings(value: unknown): QuoteSettings {
  const d = record(value)
  const locationName = deliveryLocationName(d.deliveryLocationName ?? '')
  const locationId = text(d.deliveryLocationId ?? '', '納品場所ID', 128, false)
  if ((locationId && !/^[A-Za-z0-9_-]+$/.test(locationId)) || Boolean(locationId) !== Boolean(locationName)) throw new Error('納品場所の選択が不正です。RFQで保存し直してください。')
  const partnerId = text(d.partnerId, 'freee取引先ID', 16)
  // freee receives this as a numeric ID. Preserve a user-entered leading-zero form
  // in the draft, while accepting it when its numeric value is a positive safe integer.
  if (!/^\d+$/.test(partnerId) || !Number.isSafeInteger(Number(partnerId)) || Number(partnerId) <= 0) throw new Error('freee取引先IDは正の整数を入力してください。')
  const quotationDate = date(d.quotationDate, '見積日'), expirationDate = date(d.expirationDate, '有効期限', true)
  if (expirationDate && expirationDate < quotationDate) throw new Error('有効期限は見積日以降にしてください。')
  if (!Array.isArray(d.prices) || !d.prices.length || d.prices.length > 100) throw new Error('明細は1〜100行で指定してください。')
  const prices = d.prices.map(value => {
    const p = record(value)
    const purchaseAmount = optionalMoney(p.purchaseAmount, '購入金額')
    const purchaseAmountSource = p.purchaseAmountSource === undefined ? undefined : choice(p.purchaseAmountSource, ['ec', 'supplier', 'manual'] as const, '購入金額の出所')
    const shippingFee = optionalMoney(p.shippingFee, '送料')
    const purchaseCandidates = p.purchaseCandidates === undefined ? undefined : parsePurchaseCandidates(p.purchaseCandidates)
    const purchasePricingMethod = p.purchasePricingMethod === undefined ? undefined : choice(p.purchasePricingMethod, ['weighted'] as const, '購入価格の計算方式')
    if (purchaseCandidates && (purchaseAmountSource !== 'ec' || purchaseAmount || shippingFee)) throw new Error('購入予定候補を反映した明細の価格は、候補の単価と送料から計算してください。')
    if (purchasePricingMethod && !purchaseCandidates?.every(candidate => candidate.purchaseQuantity !== undefined)) throw new Error('加重平均で計算する候補には購入数量を指定してください。')
    const margin = p.margin === undefined ? '1.2' : text(p.margin, 'マージン', 8)
    if (!marginThousandths(margin)) throw new Error('マージンは0より大きく2未満、小数3桁以内で入力してください。')
    const unitPrice = text(p.unitPrice, '販売単価', 14)
    if (!/^\d{1,10}(\.\d{1,3})?$/.test(unitPrice) || Number(unitPrice) > 1_000_000_000) throw new Error('販売単価は0〜10億円、小数3桁以内で入力してください。')
    if (purchaseAmount && calculateSalesUnitPrice(purchaseAmount, shippingFee, margin) !== unitPrice) throw new Error('販売単価は（購入金額＋送料）÷（2−マージン）を100円単位に丸めた金額と一致させてください。')
    const taxRate = choice(p.taxRate, [0, 8, 10] as const, '税率')
    if (typeof p.reducedTaxRate !== 'boolean' || (p.reducedTaxRate && taxRate !== 8)) throw new Error('軽減税率は8%のみ指定できます。')
    return { rfqItemId: text(p.rfqItemId, '品目ID', 128), purchaseAmount, shippingFee, margin, unitPrice, taxRate, reducedTaxRate: p.reducedTaxRate,
      ...((purchaseAmount || purchaseCandidates) && purchaseAmountSource ? { purchaseAmountSource } : {}),
      ...(purchaseCandidates ? { purchaseCandidates } : {}),
      ...(purchasePricingMethod ? { purchasePricingMethod } : {}),
    }
  })
  if (new Set(prices.map(p => p.rfqItemId)).size !== prices.length) throw new Error('明細が重複しています。')
  if (typeof d.translationsReviewed !== 'boolean') throw new Error('翻訳確認の指定が不正です。')
  return {
    deliveryLocationId: locationId, deliveryLocationName: locationName,
    partnerId, quotationDate, expirationDate, prices, translationsReviewed: d.translationsReviewed,
    subject: text(d.subject, '件名', 255), quotationNumber: text(d.quotationNumber, '見積書番号', 255, false),
    partnerTitle: choice(d.partnerTitle, ['御中', '様', '(空白)'] as const, '敬称'),
    taxEntryMethod: choice(d.taxEntryMethod, ['in', 'out'] as const, '税区分'),
    taxFraction: choice(d.taxFraction, ['omit', 'round', 'round_up'] as const, '消費税端数処理'),
    lineAmountFraction: choice(d.lineAmountFraction, ['omit', 'round', 'round_up'] as const, '明細端数処理'),
    note: text(d.note, '備考', 4000, false),
  }
}
function millis(value: string): bigint {
  const [whole, fraction = ''] = value.split('.')
  return BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, '0'))
}
function divide(amount: bigint, divisor: bigint, method: Fraction): bigint {
  return (amount + (method === 'round_up' ? divisor - 1n : method === 'round' ? divisor / 2n : 0n)) / divisor
}
export function hasUnsupportedFreeeDescription(value: string): boolean {
  return /[\p{Cc}\p{Zl}\p{Zp}]/u.test(value)
}
export function freeeDescription(manufacturerName: string, partNumber: string, outputDescription: string): string {
  // Keep source text intact; only the external display description is single-line.
  return [manufacturerName.trim(), partNumber.trim(), outputDescription].filter(Boolean).join(' ')
    .replace(/\r\n|[\r\n\t\p{Zl}\p{Zp}]/gu, ' ')
}
export function buildQuotePreview(settings: QuoteSettings, source: ConfirmedLine[]): QuotePreview {
  if (!source.length || source.length > 100 || source.length !== settings.prices.length || new Set(source.map(s => s.rfqItemId)).size !== source.length) throw new Error('確定明細と販売単価の行数が一致しません。')
  const warnings: string[] = []
  const groups = new Map<string, { amount: bigint; rate: number }>()
  const lines = [...source].sort((a, b) => a.lineNo - b.lineNo).map(s => {
    const settingsPrice = settings.prices.find(p => p.rfqItemId === s.rfqItemId)
    if (!settingsPrice) throw new Error('確定明細に対応する販売単価がありません。')
    const { purchaseCandidates, ...price } = settingsPrice
    text(s.outputDescription, `明細${s.lineNo}の確定出力文`, 5000)
    text(s.manufacturerName ?? '', 'メーカー名', 500, false); text(s.partNumber, '品番', 200, false); text(s.unit, '単位', 255)
    const description = freeeDescription(s.manufacturerName ?? '', s.partNumber, s.outputDescription)
    if (hasUnsupportedFreeeDescription(description)) throw new Error(`明細${s.lineNo}：摘要に送信できない制御文字があります。品番・確定出力文を確認してください。`)
    if ([...description].length > 255) throw new Error(`明細${s.lineNo}：品番・区切りスペースを含めるとfreeeの摘要上限255文字を超えます（${[...description].length}文字）。翻訳明細の新しい版が必要です。`)
    if (!s.translatedDescription.trim() || /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(s.outputDescription)) warnings.push(`明細${s.lineNo}：登録英訳が未入力、または出力文に日本語が含まれています。`)
    if (!quoteQuantityIsValid(s.quantity)) throw new Error(`明細${s.lineNo}：freeeへ送信できる数量は小数3桁以内、99999999.999以下です。`)
    if (purchaseCandidates) {
      const costs = getQuotePurchaseCosts(settingsPrice, s.quantity)
      if (!costs?.matchesQuote) throw new Error(`明細${s.lineNo}：購入数量の合計を見積数量（${s.quantity} ${s.unit}）に合わせてください。`)
      if (calculateQuoteUnitPrice(settingsPrice, s.quantity) !== price.unitPrice) throw new Error(`明細${s.lineNo}：販売単価を購入予定候補の原価から計算してください。`)
    }
    const amount = divide(millis(String(s.quantity)) * millis(price.unitPrice), 1_000_000n, settings.lineAmountFraction)
    const key = `${price.taxRate}:${price.reducedTaxRate}`
    const group = groups.get(key) ?? { amount: 0n, rate: price.taxRate }
    group.amount += amount; groups.set(key, group)
    // Use the customer-facing unit for the freee preview and payload.
    const unit = s.unit.trim() === '個' ? 'EA' : s.unit
    return { ...s, ...price, unit, description, amount: Number(amount) }
  })
  if (warnings.length && !settings.translationsReviewed) throw new Error(`${warnings.join('\n')} プレビューで確認し、翻訳確認にチェックしてください。`)
  let sum = 0n, tax = 0n
  for (const group of groups.values()) {
    sum += group.amount
    tax += divide(group.amount * BigInt(group.rate), BigInt(settings.taxEntryMethod === 'in' ? 100 + group.rate : 100), settings.taxFraction)
  }
  const total = settings.taxEntryMethod === 'in' ? sum : sum + tax
  if (total > 1_000_000_000_000n) throw new Error('見積合計は1兆円以下にしてください。')
  return { settings, lines, subtotal: Number(settings.taxEntryMethod === 'in' ? sum - tax : sum), tax: Number(tax), total: Number(total), warnings }
}
export function freeeQuotationMemo(rfqId: string, rfqNumber: unknown, revision: number): string {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(rfqId) || !Number.isSafeInteger(revision) || revision <= 0) throw new Error('案件リンクを生成できません。')
  const number = text(rfqNumber, '案件番号', 255).trim()
  if (hasUnsupportedFreeeDescription(number)) throw new Error('案件番号に改行・制御文字が含まれています。')
  // Keep the memo unique per saved revision, even when its amounts and lines are identical.
  const url = `https://ieppurchase.web.app/rfqs/${rfqId}?freeeExportRevision=${revision}`
  return `案件リンク：${url}\n案件番号：${number}`
}
export function toFreeePayload(preview: QuotePreview, companyId: number, memo: string): FreeeQuotePayload {
  const s = preview.settings
  return {
    company_id: companyId, partner_id: Number(s.partnerId), quotation_date: s.quotationDate,
    ...(s.expirationDate ? { expiration_date: s.expirationDate } : {}),
    ...(s.quotationNumber ? { quotation_number: s.quotationNumber } : {}),
    ...(s.deliveryLocationName ? { delivery_location: s.deliveryLocationName } : {}),
    subject: s.subject, partner_title: s.partnerTitle, tax_entry_method: s.taxEntryMethod,
    tax_fraction: s.taxFraction, line_amount_fraction: s.lineAmountFraction,
    withholding_tax_entry_method: 'out', quotation_note: s.note, memo,
    lines: preview.lines.map(line => ({ type: 'item', description: line.description, quantity: line.quantity, unit: line.unit, unit_price: line.unitPrice, tax_rate: line.taxRate, reduced_tax_rate: line.reducedTaxRate, withholding: false })),
  }
}
