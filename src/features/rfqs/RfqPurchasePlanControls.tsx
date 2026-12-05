import { useContext, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { RfqPurchasePlanningContext } from './rfqPurchasePlanningContext'
import { EcPurchaseCandidateFields, type EcPurchaseCandidateFieldsValue } from './EcPurchaseCandidateFields'
import { changeRfqPurchasePlan, currentPurchasePlanOptions, MAX_ADDITIONAL_PURCHASE_CANDIDATES, purchasePlanCandidateKey, purchasePlanCandidateSchema, purchasePlanOptions, type PurchasePlanCandidate } from './rfqPurchasePlanRepository'
import type { RfqItem } from './rfqItemRepository'
import { rfqError } from './rfqError'
import { PurchaseCandidateCard, PurchaseCandidateGrid, type CandidateSelection } from './PurchaseCandidateCard'

const emptyCandidate: EcPurchaseCandidateFieldsValue = { storeProductName: '', url: '', price: '', shippingFee: '', comment: '' }
const yen = (amount: number) => `${amount.toLocaleString('ja-JP')}円`
const candidateCost = (candidate: PurchasePlanCandidate) =>
  `単価 ${yen(candidate.price)} ／ 送料 ${candidate.shippingFee === undefined ? '未入力' : yen(candidate.shippingFee)}`
const quoteMatchLabels = { included: '見積に使用済み', 'same-url': '見積と同じURL・内容違い', none: '' }

export function RfqPurchasePlanControls({ rfqId, item, showAdditional = false, disabled = false, renderQuoteCandidates }: {
  rfqId: string; item: RfqItem; showAdditional?: boolean; disabled?: boolean
  renderQuoteCandidates?: (selection?: CandidateSelection) => ReactNode
}) {
  const planning = useContext(RfqPurchasePlanningContext)
  const [dialog, setDialog] = useState<'append' | 'select' | null>(null)
  const [draft, setDraft] = useState(emptyCandidate)
  const [sourceKey, setSourceKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submitting = useRef(false)
  const titleId = useId()
  if (!planning?.enabled || item.archivedAt || item.status === 'cancelled') return renderQuoteCandidates?.()

  const plan = planning.plans.get(item.id)
  const added = plan?.additionalCandidates ?? []
  const selected = plan?.selectedCandidates ?? []
  const selectedKeys = new Set(selected.map(purchasePlanCandidateKey))
  const savedCandidates = planning.savedCandidates.get(item.id) ?? []
  const options = purchasePlanOptions(savedCandidates, item.ecPurchaseCandidates, added)
  const itemOptions = dialog === 'append' ? currentPurchasePlanOptions(item.ecPurchaseCandidates, savedCandidates) : null
  // A previously selected RFQ candidate may have been edited or removed since selection.
  for (const candidate of selected) {
    const key = purchasePlanCandidateKey(candidate)
    if (!options.has(key)) options.set(key, { candidate, source: '選択中' })
  }
  const ready = planning.ready && !disabled
  const canAdd = added.length < MAX_ADDITIONAL_PURCHASE_CANDIDATES
  const itemLabel = [`明細No. ${item.lineNo}`, item.partNumber].filter(Boolean).join(' ／ ')

  function open(action: 'append' | 'select') {
    setError('')
    setDraft(emptyCandidate)
    setSourceKey('')
    setDialog(action)
  }

  function closeDialog() {
    setDialog(null)
    setError('')
  }

  function copyItemCandidate(key: string) {
    const candidate = itemOptions?.get(key)?.candidate
    setSourceKey(key)
    setError('')
    setDraft(candidate ? {
      storeProductName: candidate.storeProductName,
      url: candidate.url,
      price: String(candidate.price),
      shippingFee: String(candidate.shippingFee ?? ''),
      comment: candidate.comment ?? '',
    } : emptyCandidate)
  }

  async function persist(change: Parameters<typeof changeRfqPurchasePlan>[2]) {
    if (!ready || submitting.current) return
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      await changeRfqPurchasePlan(rfqId, item.id, change)
      if (change.action === 'append') closeDialog()
    } catch (cause) {
      setError(cause instanceof Error && cause.name === 'Error' ? cause.message : rfqError(cause))
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (dialog !== 'append' || !ready || submitting.current) return
    const { shippingFee, comment, ...required } = draft
    const parsed = purchasePlanCandidateSchema.safeParse({
      ...required,
      ...(shippingFee !== '' ? { shippingFee } : {}),
      ...(comment.trim() ? { comment } : {}),
    })
    if (!parsed.success) { setError(parsed.error.issues[0].message); return }
    void persist({ action: 'append', candidate: parsed.data })
  }

  const cardSelection: CandidateSelection = candidate => {
    const key = purchasePlanCandidateKey(candidate)
    return {
      checked: selectedKeys.has(key),
      disabled: !ready || busy || !options.has(key),
      onChange: checked => void persist({ action: 'select', candidate, checked }),
    }
  }

  return <Stack spacing={1}>
    {renderQuoteCandidates?.(cardSelection)}
    {showAdditional && added.length > 0 && <Stack spacing={1}>
      <Typography variant="subtitle2">転記後に追加した候補</Typography>
      <PurchaseCandidateGrid>{added.map(candidate =>
        <PurchaseCandidateCard key={purchasePlanCandidateKey(candidate)} candidate={candidate} selection={cardSelection}>
          <Typography variant="body2">送料 {candidate.shippingFee === undefined ? '未入力' : yen(candidate.shippingFee)}</Typography>
        </PurchaseCandidateCard>)}</PurchaseCandidateGrid>
    </Stack>}
    {!dialog && error && <Alert severity="error">{error}</Alert>}
    <Typography variant="body2">購入先 {selected.length === 0 ? '未選択' : `${selected.length}件`}</Typography>
    {selected.map(candidate => <Box key={purchasePlanCandidateKey(candidate)} sx={{ overflowWrap: 'anywhere' }}>
      <Typography variant="body2">{candidate.storeProductName}</Typography>
      {showAdditional && <Typography variant="body2">{candidateCost(candidate)}</Typography>}
    </Box>)}
    <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
      {(showAdditional || options.size === 0) && <Button size="small" disabled={!ready || busy || !canAdd} onClick={() => open('append')}>購入予定候補を追加</Button>}
      <Button size="small" disabled={!ready || busy || options.size === 0} onClick={() => open('select')}>購入先を選択</Button>
    </Stack>
    {showAdditional && !canAdd && <Typography variant="caption">転記後の追加は1品目につき10件までです。</Typography>}
    {dialog && <Dialog open fullWidth maxWidth="sm" onClose={busy ? undefined : closeDialog} aria-labelledby={titleId}>
      <Box component="form" noValidate onSubmit={save}>
        <DialogTitle id={titleId}>{dialog === 'append' ? '購入予定候補を追加' : '購入先を選択'}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ pt: 1 }}>
            <Typography variant="body2">{itemLabel}</Typography>
            {error && <Alert severity="error">{error}</Alert>}
            {dialog === 'append'
              ? <>
                {itemOptions && itemOptions.size > 0 && <TextField select label="品目の候補から取り込む"
                  value={itemOptions.has(sourceKey) ? sourceKey : ''} disabled={busy} onChange={event => copyItemCandidate(event.target.value)}
                  slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}>
                  <MenuItem value="">手入力</MenuItem>
                  {[...itemOptions].map(([key, { candidate, quoteMatch }]) =>
                    <MenuItem key={key} value={key} sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
                      {candidate.storeProductName}（{candidateCost(candidate)}{quoteMatch !== 'none' && ` ／ ${quoteMatchLabels[quoteMatch]}`}）
                    </MenuItem>)}
                </TextField>}
                <EcPurchaseCandidateFields value={draft} disabled={busy} onChange={change => setDraft(previous => ({ ...previous, ...change }))} />
              </>
              : <>
                <Typography variant="body2">複数選択できます。チェックの変更は自動保存されます。</Typography>
                <PurchaseCandidateGrid>{[...options].map(([key, { candidate, source }]) =>
                  <PurchaseCandidateCard key={key} candidate={candidate} selection={cardSelection}>
                    <Typography variant="body2">送料 {candidate.shippingFee === undefined ? '未入力' : yen(candidate.shippingFee)}</Typography>
                    <Typography variant="caption" color="text.secondary">{source}</Typography>
                  </PurchaseCandidateCard>)}</PurchaseCandidateGrid>
              </>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={closeDialog}>{dialog === 'append' ? 'キャンセル' : '閉じる'}</Button>
          {dialog === 'append' && <Button type="submit" variant="contained" disabled={busy || !ready}>候補を保存</Button>}
        </DialogActions>
      </Box>
    </Dialog>}
  </Stack>
}
