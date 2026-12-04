import { Link, Stack, TextField } from '@mui/material'

export interface EcPurchaseCandidateFieldsValue {
  storeProductName: string
  url: string
  price: string
  shippingFee: string
  comment: string
}

export function EcPurchaseCandidateFields({ value, disabled, onChange }: {
  value: EcPurchaseCandidateFieldsValue
  disabled: boolean
  onChange: (change: Partial<EcPurchaseCandidateFieldsValue>) => void
}) {
  return <Stack spacing={1} sx={{ mt: 1 }}>
    <TextField label="ストア掲載商品名" value={value.storeProductName} disabled={disabled} slotProps={{ htmlInput: { maxLength: 500 } }} onChange={event => onChange({ storeProductName: event.target.value })} />
    <TextField label="URL" type="url" value={value.url} disabled={disabled} slotProps={{ htmlInput: { maxLength: 2000 } }} onChange={event => onChange({ url: event.target.value })} />
    {/^https?:\/\/.+/i.test(value.url) && <Link href={value.url} target="_blank" rel="noopener noreferrer">商品ページを開く</Link>}
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
      <TextField label="価格（円／単位）" fullWidth type="number" value={value.price} disabled={disabled} slotProps={{ htmlInput: { min: 0, max: 1_000_000_000, step: 1 } }} onChange={event => onChange({ price: event.target.value })} />
      <TextField label="送料（円／単位）" fullWidth type="number" value={value.shippingFee} disabled={disabled} slotProps={{ htmlInput: { min: 0, max: 1_000_000_000, step: 1 } }} onChange={event => onChange({ shippingFee: event.target.value })} />
    </Stack>
    <TextField label="コメント" multiline minRows={2} value={value.comment} disabled={disabled} slotProps={{ htmlInput: { maxLength: 500 } }} onChange={event => onChange({ comment: event.target.value })} />
  </Stack>
}
