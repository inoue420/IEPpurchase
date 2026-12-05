import { collection, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore'
import { firestore } from '../../firebase/firebase'
import type { QuotePreview } from '../../../functions/src/salesQuoteModel'
import type { SalesQuoteExportState } from '../salesQuotes/salesQuoteTranslationRepository'
import type { EcPurchaseCandidate } from './rfqItemRepository'
import { ecPurchaseCandidateSchema } from './rfqItemSchema'

export type PurchasePlanCandidate = Omit<EcPurchaseCandidate, 'purchasePlanned'>
export interface RfqPurchasePlan {
  additionalCandidates: PurchasePlanCandidate[]
  selectedCandidates: PurchasePlanCandidate[]
}

export const MAX_ADDITIONAL_PURCHASE_CANDIDATES = 10
export const purchasePlanCandidateSchema = ecPurchaseCandidateSchema.omit({ purchasePlanned: true })
  .refine(candidate => /^https?:\/\//i.test(candidate.url), { path: ['url'], message: 'URLはhttpまたはhttpsで入力してください。' })

type SavedPricing = { preview?: Pick<QuotePreview, 'settings'> }
type ExportState = Pick<SalesQuoteExportState, 'status' | 'revision' | 'lastSentRevision'>
const planRef = (rfqId: string, itemId: string) => doc(firestore, 'rfqs', rfqId, 'purchasePlans', itemId)
const exportRef = (rfqId: string) => doc(firestore, 'salesQuotes', rfqId, 'freeeExports', 'current')
const revisionRef = (rfqId: string, revision: number) => doc(exportRef(rfqId), 'revisions', String(revision))

export function lastTransferredQuoteRevision(value?: ExportState | null): number {
  const revision = value?.status === 'sent' ? value.revision : value?.lastSentRevision
  return typeof revision === 'number' && Number.isSafeInteger(revision) && revision > 0 ? revision : 0
}

function readCandidates(value: unknown): PurchasePlanCandidate[] {
  if (!Array.isArray(value)) return []
  return value.flatMap(candidate => {
    const parsed = purchasePlanCandidateSchema.safeParse(candidate)
    return parsed.success ? [parsed.data] : []
  })
}

function readPlan(data?: Record<string, unknown>): RfqPurchasePlan {
  const selected = purchasePlanCandidateSchema.safeParse(data?.selectedCandidate)
  return {
    additionalCandidates: readCandidates(data?.additionalCandidates),
    selectedCandidates: Array.isArray(data?.selectedCandidates)
      ? readCandidates(data.selectedCandidates)
      : selected.success ? [selected.data] : [],
  }
}

export function purchasePlanCandidateKey(candidate: PurchasePlanCandidate): string {
  return JSON.stringify([candidate.storeProductName, candidate.url, candidate.price, candidate.shippingFee, candidate.comment])
}

export function currentPurchasePlanOptions(current: EcPurchaseCandidate[], saved: PurchasePlanCandidate[]) {
  const savedKeys = new Set(saved.map(purchasePlanCandidateKey))
  const savedUrls = new Set(saved.map(candidate => candidate.url))
  return new Map(readCandidates(current).map(candidate => {
    const key = purchasePlanCandidateKey(candidate)
    const quoteMatch = savedKeys.has(key) ? 'included' : savedUrls.has(candidate.url) ? 'same-url' : 'none'
    return [key, { candidate, quoteMatch }] as const
  }))
}

export function purchasePlanOptions(saved: PurchasePlanCandidate[], current: EcPurchaseCandidate[], added: PurchasePlanCandidate[]) {
  const candidates = new Map<string, { candidate: PurchasePlanCandidate; source: string }>()
  function include(values: PurchasePlanCandidate[], source: string) {
    for (const candidate of values) {
      const key = purchasePlanCandidateKey(candidate)
      if (!candidates.has(key)) candidates.set(key, { candidate, source })
    }
  }
  include(saved, '見積時')
  include(added, '転記後に追加')
  include(readCandidates(current), '品目の候補')
  return candidates
}

function savedQuoteCandidates(data: SavedPricing | undefined): Map<string, PurchasePlanCandidate[]> {
  return new Map(data?.preview?.settings?.prices?.map(price => [price.rfqItemId, readCandidates(price.purchaseCandidates)]))
}

export function subscribeTransferredQuoteCandidates(rfqId: string, revision: number, onChange: (candidates: Map<string, PurchasePlanCandidate[]>) => void, onError: (error: Error) => void) {
  return onSnapshot(revisionRef(rfqId, revision), snapshot => {
    if (!snapshot.exists()) { onError(new Error('転記済みの見積保存版を読み込めません。')); return }
    onChange(savedQuoteCandidates(snapshot.data()))
  }, onError)
}

export function subscribeRfqPurchasePlans(rfqId: string, onChange: (plans: Map<string, RfqPurchasePlan>) => void, onError: (error: Error) => void) {
  return onSnapshot(collection(firestore, 'rfqs', rfqId, 'purchasePlans'),
    snapshot => onChange(new Map(snapshot.docs.map(plan => [plan.id, readPlan(plan.data())]))), onError)
}

type PlanChange = { action: 'append'; candidate: PurchasePlanCandidate } | {
  action: 'select'; candidate: PurchasePlanCandidate; checked: boolean
}

export async function changeRfqPurchasePlan(rfqId: string, itemId: string, change: PlanChange): Promise<void> {
  const candidate = purchasePlanCandidateSchema.parse(change.candidate)
  const ref = planRef(rfqId, itemId)
  await runTransaction(firestore, async transaction => {
    const [item, exported, plan] = await Promise.all([
      transaction.get(doc(firestore, 'rfqs', rfqId, 'items', itemId)),
      transaction.get(exportRef(rfqId)),
      transaction.get(ref),
    ])
    if (!item.exists() || item.get('archivedAt') != null || item.get('status') === 'cancelled') throw new Error('品目が変更または削除されています。再読込してください。')
    const revision = lastTransferredQuoteRevision(exported.data() as ExportState | undefined)
    if (!revision) throw new Error('freeeへの見積転記後に購入計画を保存できます。')
    const current = readPlan(plan.data())
    const key = purchasePlanCandidateKey(candidate)
    if (change.action === 'append') {
      if (current.additionalCandidates.some(value => purchasePlanCandidateKey(value) === key)) return
      if (current.additionalCandidates.length >= MAX_ADDITIONAL_PURCHASE_CANDIDATES) throw new Error('転記後の購入候補は10件まで追加できます。')
      const update = { additionalCandidates: [...current.additionalCandidates, candidate], updatedAt: serverTimestamp() }
      if (plan.exists()) transaction.update(ref, update)
      else transaction.set(ref, { ...update, selectedCandidate: null })
      return
    }

    const selected = current.selectedCandidates
    const alreadySelected = selected.some(value => purchasePlanCandidateKey(value) === key)
    if (change.checked === alreadySelected) return
    if (change.checked) {
      const saved = await transaction.get(revisionRef(rfqId, revision))
      const candidates = [
        ...(savedQuoteCandidates(saved.data()).get(itemId) ?? []),
        ...readCandidates(item.get('ecPurchaseCandidates')),
        ...current.additionalCandidates,
      ]
      if (!candidates.some(value => purchasePlanCandidateKey(value) === key)) throw new Error('候補が変更されています。購入先を選び直してください。')
    }
    const selectedCandidates = change.checked
      ? [...selected, candidate]
      : selected.filter(value => purchasePlanCandidateKey(value) !== key)
    transaction.set(ref, {
      additionalCandidates: current.additionalCandidates,
      selectedCandidates,
      // Older clients can still display the first purchase destination.
      selectedCandidate: selectedCandidates[0] ?? null,
      updatedAt: serverTimestamp(),
    })
  })
}
