import { useEffect, useState } from 'react'
import { Alert, Box, Button, CircularProgress, Paper, Stack, Typography } from '@mui/material'
import { Link, useParams } from 'react-router-dom'
import { getRfq, type Rfq } from './rfqRepository'
import { rfqError } from './rfqError'
import { getRfqDisplayStatus, rfqDisplayStatusLabels } from './rfqProgress'
import { useRfqProgress } from './useRfqProgress'
import { BulkTranslationSection, RfqItemsSection } from './RfqItemsSection'
import { SupplierQuoteRequestsSection } from '../supplierQuoteRequests/SupplierQuoteRequestsSection'
import { SalesQuoteTranslationSection } from '../salesQuotes/SalesQuoteTranslationSection'
import { RfqDeliveryLocationBox } from '../deliveryLocations/RfqDeliveryLocationBox'
import { RfqPurchasePlanningProvider } from './RfqPurchasePlanningProvider'
import type { FreeeConnectionStatus } from '../freee/useFreeeConnectionStatus'
function RfqProgressStatus({ rfq }: { rfq: Rfq }) {
  const [retry, setRetry] = useState(0)
  const states = useRfqProgress(['completed', 'cancelled'].includes(rfq.status) ? [] : [rfq.id], retry)
  const status = getRfqDisplayStatus(rfq.status, states[rfq.id]?.progress)
  return <Box><Typography variant="caption" color="text.secondary">ステータス</Typography>{status ? <Typography>{rfqDisplayStatusLabels[status]}</Typography> : states[rfq.id]?.error ? <Alert severity="error" action={<Button color="inherit" onClick={() => setRetry(value => value + 1)}>再試行</Button>}>{states[rfq.id].error}</Alert> : <Typography>確認中…</Typography>}</Box>
}
const dateText = (value: Rfq['receivedAt']) => value ? value.toDate().toLocaleDateString('ja-JP') : '—'
export function RfqDetailPage({ freeeStatus }: { freeeStatus: FreeeConnectionStatus }) { const { rfqId } = useParams(); const [rfq, setRfq] = useState<Rfq | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState<string | null>(null); useEffect(() => { if (!rfqId) return; void getRfq(rfqId).then(value => { setRfq(value); if (!value) setError('RFQ案件が見つかりません。'); setLoading(false) }).catch(cause => { setError(rfqError(cause)); setLoading(false) }) }, [rfqId]); if (loading) return <Box sx={{ display: 'grid', minHeight: 220, placeItems: 'center' }}><CircularProgress /></Box>; if (!rfq) return <Stack spacing={2} sx={{ p: 3 }}><Alert severity="error">{error ?? 'RFQ案件が見つかりません。'}</Alert><Button component={Link} to="/rfqs">一覧へ戻る</Button></Stack>; return <Box sx={{ maxWidth: 1280, mx: 'auto', p: { xs: 2, md: 3 } }}><Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}><Box><Typography component="h1" variant="h4">{rfq.rfqNumber}</Typography><Typography color="text.secondary">RFQ案件詳細</Typography></Box><Stack direction="row" spacing={1}><Button component={Link} to="/rfqs">一覧へ戻る</Button><Button component={Link} to={`/rfqs/${rfq.id}/edit`} variant="contained">編集</Button></Stack></Stack><Paper sx={{ p: 3 }}><Stack spacing={2}>{[['顧客', rfq.customerName], ['件名', rfq.subject], ['見積依頼受信日', dateText(rfq.receivedAt)], ['見積期限', dateText(rfq.dueDate)], ['希望納期', dateText(rfq.requestedDeliveryDate)], ['担当者ID', rfq.assignedUserId || '—'], ['備考', rfq.note || '—']].map(([label, value]) => <Box key={label}><Typography variant="caption" color="text.secondary">{label}</Typography><Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{value}</Typography></Box>)}<RfqDeliveryLocationBox rfqId={rfq.id} /><RfqProgressStatus rfq={rfq} /></Stack></Paper><RfqPurchasePlanningProvider key={rfq.id} rfqId={rfq.id} cancelled={rfq.status === 'cancelled'}><RfqItemsSection key={rfq.id} rfqId={rfq.id} /><SupplierQuoteRequestsSection key="supplier-requests" rfqId={rfq.id} /><BulkTranslationSection key="bulk-translation" rfqId={rfq.id} /><SalesQuoteTranslationSection key={`sales-quote-${rfq.id}`} rfqId={rfq.id} freeeStatus={freeeStatus} /></RfqPurchasePlanningProvider></Box> }
