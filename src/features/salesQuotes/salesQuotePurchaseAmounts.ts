import { calculateSalesUnitPrice, type PurchaseAmountSource, type QuotePrice, type QuoteSettings } from '../../../functions/src/salesQuoteModel'
import type { EcPurchaseCandidate, RfqItem } from '../rfqs/rfqItemRepository'
import { isImportableRfqItem } from './salesQuotePreparation'

interface PurchaseAmountSuggestion {
  purchaseAmount: string
  purchaseAmountSource: Exclude<PurchaseAmountSource, 'manual'>
}

type PurchaseAmountOptions =
  | { kind: 'single'; suggestion: PurchaseAmountSuggestion }
  | { kind: 'multiple'; candidates: EcPurchaseCandidate[] }

type PurchaseAmountRfqItem = Pick<RfqItem, 'id' | 'archivedAt' | 'status' | 'ecPurchaseCandidates' | 'supplierResponseUnitPrice'>

export const purchaseAmountSourceLabels: Record<PurchaseAmountSource, string> = {
  ec: 'EC購入予定',
  supplier: '仕入先回答',
  manual: '手入力',
}

function validPurchaseAmount(amount: number | null): amount is number {
  return amount !== null && Number.isSafeInteger(amount) && amount >= 0 && amount <= 1_000_000_000
}

export function getPurchaseAmountOptions(rfqItems: PurchaseAmountRfqItem[]): Map<string, PurchaseAmountOptions> {
  const options = new Map<string, PurchaseAmountOptions>()
  for (const item of rfqItems) {
    if (!isImportableRfqItem(item)) continue
    const planned = item.ecPurchaseCandidates.filter(candidate => candidate.purchasePlanned)
    if (planned.length > 1) {
      options.set(item.id, { kind: 'multiple', candidates: planned.filter(candidate => validPurchaseAmount(candidate.price)) })
      continue
    }
    const [candidate] = planned
    const amount = candidate ? candidate.price : item.supplierResponseUnitPrice
    if (!validPurchaseAmount(amount)) continue
    options.set(item.id, {
      kind: 'single',
      suggestion: { purchaseAmount: String(amount), purchaseAmountSource: candidate ? 'ec' : 'supplier' },
    })
  }
  return options
}

export function applyPurchaseAmount(price: QuotePrice, suggestion: PurchaseAmountSuggestion): QuotePrice {
  const shippingFee = price.shippingFee ?? ''
  const margin = price.margin ?? '1.2'
  return {
    ...price,
    ...suggestion,
    shippingFee,
    margin,
    unitPrice: calculateSalesUnitPrice(suggestion.purchaseAmount, shippingFee, margin),
  }
}

export function getPurchaseAmountUpdate(price: QuotePrice, suggestion: PurchaseAmountSuggestion | undefined): QuotePrice | undefined {
  if (!suggestion || price.purchaseAmount === suggestion.purchaseAmount) return undefined
  return applyPurchaseAmount(price, suggestion)
}

export function fillSalesQuotePurchaseAmounts(settings: QuoteSettings, options: ReadonlyMap<string, PurchaseAmountOptions>): QuoteSettings {
  const prices = settings.prices.map(price => {
    if (price.purchaseAmount || price.unitPrice || price.purchaseAmountSource) return price
    const option = options.get(price.rfqItemId)
    return option?.kind === 'single' ? applyPurchaseAmount(price, option.suggestion) : price
  })
  return prices.some((price, index) => price !== settings.prices[index]) ? { ...settings, prices } : settings
}
