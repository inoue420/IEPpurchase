import { useEffect, useState, type ReactNode } from 'react'
import { subscribeSalesQuoteExportState } from '../salesQuotes/salesQuoteTranslationRepository'
import { RfqPurchasePlanningContext } from './rfqPurchasePlanningContext'
import { lastTransferredQuoteRevision, subscribeRfqPurchasePlans, subscribeTransferredQuoteCandidates, type PurchasePlanCandidate, type RfqPurchasePlan } from './rfqPurchasePlanRepository'
import { rfqError } from './rfqError'

export function RfqPurchasePlanningProvider({ rfqId, children, cancelled }: { rfqId: string; children: ReactNode; cancelled: boolean }) {
  const [exportState, setExportState] = useState({ revision: 0, error: '' })
  const [quote, setQuote] = useState<{ revision: number; candidates?: Map<string, PurchasePlanCandidate[]>; error?: string }>()
  const [planState, setPlanState] = useState<{ plans?: Map<string, RfqPurchasePlan>; error?: string }>()
  useEffect(() => {
    if (cancelled) return
    return subscribeSalesQuoteExportState(rfqId,
      value => setExportState({ revision: lastTransferredQuoteRevision(value), error: '' }),
      cause => setExportState(previous => ({ ...previous, error: rfqError(cause) })))
  }, [rfqId, cancelled])
  const revision = exportState.revision
  const enabled = revision > 0 && !cancelled
  useEffect(() => {
    if (!enabled) return
    return subscribeRfqPurchasePlans(rfqId, plans => setPlanState({ plans }), cause => setPlanState({ error: rfqError(cause) }))
  }, [rfqId, enabled])
  useEffect(() => {
    if (!enabled) return
    return subscribeTransferredQuoteCandidates(rfqId, revision,
      candidates => setQuote({ revision, candidates }),
      cause => setQuote({ revision, error: rfqError(cause) }))
  }, [rfqId, revision, enabled])
  const currentQuote = quote?.revision === revision ? quote : undefined
  const error = exportState.error || planState?.error || currentQuote?.error || ''
  const planning = {
    enabled, ready: enabled && !!currentQuote?.candidates && !!planState?.plans && !error, error,
    savedCandidates: currentQuote?.candidates ?? new Map(), plans: planState?.plans ?? new Map(),
  }
  return <RfqPurchasePlanningContext.Provider value={planning}>{children}</RfqPurchasePlanningContext.Provider>
}
