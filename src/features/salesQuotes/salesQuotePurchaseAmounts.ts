import { calculateQuoteUnitPrice, type PurchaseAmountSource, type QuotePrice, type QuotePurchaseCandidate, type QuoteSettings } from '../../../functions/src/salesQuoteModel'
import type { RfqItem } from '../rfqs/rfqItemRepository'
import { isImportableRfqItem } from './salesQuotePreparation'

type PurchaseAmountSuggestion =
  | { purchaseAmount: string; purchaseCandidates?: never }
  | { purchaseCandidates: QuotePurchaseCandidate[]; purchaseAmount?: never }

type PurchaseAmountRfqItem = Pick<RfqItem, 'id' | 'archivedAt' | 'status' | 'ecPurchaseCandidates' | 'supplierResponseUnitPrice'>

export const purchaseAmountSourceLabels: Record<PurchaseAmountSource, string> = {
  ec: 'EC購入予定',
  supplier: '仕入先回答',
  manual: '手入力',
}

export function getPurchaseAmountOptions(rfqItems: PurchaseAmountRfqItem[]): Map<string, PurchaseAmountSuggestion> {
  const options = new Map<string, PurchaseAmountSuggestion>()
  for (const item of rfqItems) {
    if (!isImportableRfqItem(item)) continue
    const planned = item.ecPurchaseCandidates.flatMap(({ purchasePlanned, ...candidate }) => purchasePlanned ? [candidate] : [])
    if (planned.length) {
      options.set(item.id, { purchaseCandidates: planned })
    } else {
      const amount = item.supplierResponseUnitPrice
      if (amount !== null && Number.isSafeInteger(amount) && amount >= 0 && amount <= 1_000_000_000) {
        options.set(item.id, { purchaseAmount: String(amount) })
      }
    }
  }
  return options
}

export function purchaseCandidatesEqual(a: QuotePurchaseCandidate[], b: QuotePurchaseCandidate[]): boolean {
  return a.length === b.length && a.every((candidate, index) => {
    const other = b[index]
    return candidate.price === other.price && candidate.shippingFee === other.shippingFee && candidate.comment === other.comment
      && candidate.storeProductName === other.storeProductName && candidate.url === other.url
  })
}

function applyPurchaseAmount(price: QuotePrice, suggestion: PurchaseAmountSuggestion, quantity: number): QuotePrice {
  const next: QuotePrice = suggestion.purchaseCandidates
    ? { ...price, purchaseAmount: '', shippingFee: '', purchaseAmountSource: 'ec', purchaseCandidates: suggestion.purchaseCandidates }
    : { ...price, purchaseAmount: suggestion.purchaseAmount, purchaseAmountSource: 'supplier' }
  if (!suggestion.purchaseCandidates) delete next.purchaseCandidates
  return { ...next, unitPrice: calculateQuoteUnitPrice(next, quantity) }
}

export function getPurchaseAmountUpdate(price: QuotePrice, suggestion: PurchaseAmountSuggestion | undefined, quantity: number): QuotePrice | undefined {
  if (!suggestion) return undefined
  if (suggestion.purchaseCandidates && purchaseCandidatesEqual(price.purchaseCandidates ?? [], suggestion.purchaseCandidates)) return undefined
  if (!price.purchaseCandidates && !suggestion.purchaseCandidates && price.purchaseAmount === suggestion.purchaseAmount) return undefined
  return applyPurchaseAmount(price, suggestion, quantity)
}

export function fillSalesQuotePurchaseAmounts(
  settings: QuoteSettings,
  options: ReadonlyMap<string, PurchaseAmountSuggestion>,
  items: readonly { id: string; quantity: number }[],
): QuoteSettings {
  const prices = settings.prices.map(price => {
    const quantity = items.find(item => item.id === price.rfqItemId)?.quantity
    if (quantity === undefined) return price
    if (price.purchaseCandidates) {
      const unitPrice = calculateQuoteUnitPrice(price, quantity)
      return unitPrice === price.unitPrice ? price : { ...price, unitPrice }
    }
    if (price.purchaseAmount || price.unitPrice || price.purchaseAmountSource) return price
    const suggestion = options.get(price.rfqItemId)
    // A pre-entered shipping amount must be confirmed before being replaced by the candidate shipping fees.
    if (!suggestion || (suggestion.purchaseCandidates && price.shippingFee)) return price
    return applyPurchaseAmount(price, suggestion, quantity)
  })
  return prices.some((price, index) => price !== settings.prices[index]) ? { ...settings, prices } : settings
}
