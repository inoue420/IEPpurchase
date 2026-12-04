import { createContext } from 'react'
import type { PurchasePlanCandidate, RfqPurchasePlan } from './rfqPurchasePlanRepository'

export interface RfqPurchasePlanning {
  enabled: boolean
  ready: boolean
  error: string
  savedCandidates: Map<string, PurchasePlanCandidate[]>
  plans: Map<string, RfqPurchasePlan>
}

export const RfqPurchasePlanningContext = createContext<RfqPurchasePlanning | null>(null)
