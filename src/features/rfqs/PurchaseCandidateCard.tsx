import type { ReactNode } from 'react'
import { Box, Checkbox, FormControlLabel, Link, Stack, Typography } from '@mui/material'
import type { PurchasePlanCandidate } from './rfqPurchasePlanRepository'

export type CandidateSelection = (candidate: PurchasePlanCandidate) => {
  checked: boolean; disabled: boolean; onChange: (checked: boolean) => void
}

export function PurchaseCandidateGrid({ children }: { children: ReactNode }) {
  return <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr', md: 'repeat(auto-fit, minmax(220px, 1fr))' } }}>{children}</Box>
}

export function PurchaseCandidateCard({ candidate, selection, children }: {
  candidate: PurchasePlanCandidate; selection?: CandidateSelection; children: ReactNode
}) {
  const choice = selection?.(candidate)
  return <Stack spacing={0.5} sx={{
    p: 1.5, border: 1, borderRadius: 1, overflowWrap: 'anywhere',
    borderColor: choice?.checked ? '#c46a88' : 'divider',
    bgcolor: choice?.checked ? '#fff0f5' : undefined,
  }}>
    {choice && <FormControlLabel sx={{ alignSelf: 'flex-start' }}
      control={<Checkbox size="small" checked={choice.checked} disabled={choice.disabled}
        onChange={event => choice.onChange(event.target.checked)}
        slotProps={{ input: { 'aria-label': `${candidate.storeProductName}を購入予定にする` } }} />}
      label={choice.checked ? '購入予定' : '購入予定にする'} />}
    <Typography fontWeight="medium">{/^https?:\/\/\S+$/i.test(candidate.url)
      ? <Link href={candidate.url} target="_blank" rel="noopener noreferrer">{candidate.storeProductName}</Link>
      : candidate.storeProductName}</Typography>
    <Typography variant="body2">単価 {candidate.price.toLocaleString('ja-JP')} 円</Typography>
    {children}
    {candidate.comment && <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{candidate.comment}</Typography>}
  </Stack>
}
