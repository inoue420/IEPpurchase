import { useContext, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Link, MenuItem, Stack, TextField, Typography } from '@mui/material'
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
  const [selection, setSelection] = useState('')
  const [expectedSelection, setExpectedSelection] = useState<PurchasePlanCandidate | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submitting = useRef(false)
  const titleId = useId()
  if (!planning?.enabled || item.archivedAt || item.status === 'cancelled') return renderQuoteCandidates?.()

  const plan = planning.plans.get(item.id)
  const added = plan?.additionalCandidates ?? []
  const selected = plan?.selectedCandidate ?? null
  const selectedKey = purchasePlanCandidateKey(selected)
  const savedCandidates = planning.savedCandidates.get(item.id) ?? []
  const options = purchasePlanOptions(savedCandidates, item.ecPurchaseCandidates, added)
  const itemOptions = dialog === 'append' ? currentPurchasePlanOptions(item.ecPurchaseCandidates, savedCandidates) : null
  // A previously selected RFQ candidate may have been edited or removed since selection.
  if (selected && !options.has(selectedKey)) options.set(selectedKey, { candidate: selected, source: '選択中' })
  const ready = planning.ready && !disabled
  const canAdd = added.length < MAX_ADDITIONAL_PURCHASE_CANDIDATES
  const currentChoice = options.get(selection)?.candidate
  const itemLabel = [`明細No. ${item.lineNo}`, item.partNumber].filter(Boolean).join(' ／ ')

  function open(action: 'append' | 'select') {
    setError('')
    setDraft(emptyCandidate)
    setSourceKey('')
    setSelection(selectedKey)
    setExpectedSelection(selected)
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
      setDialog(null)
    } catch (cause) {
      setError(cause instanceof Error && cause.name === 'Error' ? cause.message : rfqError(cause))
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ready || submitting.current) return
    const { shippingFee, comment, ...required } = draft
    const parsed = dialog === 'append' ? purchasePlanCandidateSchema.safeParse({
      ...required,
      ...(shippingFee !== '' ? { shippingFee } : {}),
      ...(comment.trim() ? { comment } : {}),
    }) : null
    if (parsed && !parsed.success) { setError(parsed.error.issues[0].message); return }
    if (!parsed && selection && !currentChoice) { setError('候補が変更されています。購入先を選び直してください。'); return }
    void persist(parsed
      ? { action: 'append', candidate: parsed.data }
      : { action: 'select', candidate: currentChoice ?? null, expectedSelection })
  }

  const cardSelection: CandidateSelection = candidate => {
    const key = purchasePlanCandidateKey(candidate)
    return {
      checked: key === selectedKey,
      disabled: !ready || busy || !options.has(key),
      onChange: checked => void persist({ action: 'select', candidate: checked ? candidate : null, expectedSelection: selected }),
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
    <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>購入先 {selected?.storeProductName || '未選択'}</Typography>
    {showAdditional && selected && <Typography variant="body2">{candidateCost(selected)}</Typography>}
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
              : <TextField select label="購入先" value={options.has(selection) ? selection : ''} disabled={busy}
                onChange={event => setSelection(event.target.value)} slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}>
                <MenuItem value="">未選択</MenuItem>
                {[...options].map(([key, { candidate, source }]) =>
                  <MenuItem key={key} value={key} sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
                    {candidate.storeProductName}（{source} ／ {candidateCost(candidate)}）
                  </MenuItem>)}
              </TextField>}
            {dialog === 'select' && currentChoice && <>
              <Link href={currentChoice.url} target="_blank" rel="noopener noreferrer" sx={{ overflowWrap: 'anywhere' }}>商品ページを開く</Link>
              {currentChoice.comment && <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{currentChoice.comment}</Typography>}
            </>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={closeDialog}>キャンセル</Button>
          <Button type="submit" variant="contained" disabled={busy || !ready || (dialog === 'select' && (selection === selectedKey || (!!selection && !currentChoice)))}>
            {dialog === 'append' ? '候補を保存' : '購入先を保存'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>}
  </Stack>
}
