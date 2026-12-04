import { readFileSync } from 'node:fs'
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { changeRfqPurchasePlan, currentPurchasePlanOptions, purchasePlanCandidateSchema, purchasePlanOptions, type PurchasePlanCandidate } from '../../src/features/rfqs/rfqPurchasePlanRepository'

const connection = vi.hoisted(() => ({ firestore: null as unknown }))
vi.mock('../../src/firebase/firebase', () => ({ get firestore() { return connection.firestore } }))
let env: RulesTestEnvironment

const quoted = { storeProductName: '見積時の購入候補', url: 'https://example.test/quoted', price: 100, shippingFee: 15 }
const better = { storeProductName: '転記後の購入候補', url: 'https://example.test/later', price: 80, shippingFee: 0, comment: '在庫あり' }
const existing = Array.from({ length: 10 }, (_, index) => ({
  storeProductName: `既存候補${index + 1}`, url: `https://example.test/item/${index + 1}`, price: 110 + index, purchasePlanned: index === 0,
}))
const exported = { status: 'sent', revision: 2, lastSentRevision: 2, result: { id: 123 } }
const snapshot = { preview: { settings: { prices: [{ rfqItemId: 'item', purchaseCandidates: [{ ...quoted, purchaseQuantity: '2' }] }] }, total: 300 }, payload: { subject: 'Quotation Response' } }
const quotePath = 'salesQuotes/rfq/freeeExports/current'
const revisionPath = `${quotePath}/revisions/2`
const itemPath = 'rfqs/rfq/items/item'
const planPath = 'rfqs/rfq/purchasePlans/item'
const db = () => env.authenticatedContext('buyer').firestore()
const append = (candidate: PurchasePlanCandidate = better, itemId = 'item') => changeRfqPurchasePlan('rfq', itemId, { action: 'append', candidate })
const select = (candidate: PurchasePlanCandidate | null, expectedSelection: PurchasePlanCandidate | null = null) =>
  changeRfqPurchasePlan('rfq', 'item', { action: 'select', candidate, expectedSelection })

beforeAll(async () => {
  const address = process.env.FIRESTORE_EMULATOR_HOST
  if (!address || !/^(localhost|127\.0\.0\.1):\d+$/.test(address)) throw new Error('Local emulator required; no production access.')
  const [host, port] = address.split(':')
  env = await initializeTestEnvironment({ projectId: 'demo-ieppurchase-rules', firestore: {
    host, port: Number(port), rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'),
  } })
})
beforeEach(async () => {
  await env.clearFirestore()
  connection.firestore = db()
  await env.withSecurityRulesDisabled(async context => {
    const firestore = context.firestore()
    const batch = writeBatch(firestore)
    batch.set(doc(firestore, 'rfqs/rfq'), { status: 'quoting' })
    batch.set(doc(firestore, itemPath), { status: 'quoted', archivedAt: null, ecPurchaseCandidates: existing })
    batch.set(doc(firestore, quotePath), exported)
    batch.set(doc(firestore, revisionPath), snapshot)
    await batch.commit()
  })
})
afterAll(async () => env?.cleanup())

describe('freee転記後の購入計画', () => {
  it('EC候補が10件ある品目にも追加・選択・選択解除でき、元の見積保存版と品目の候補を維持する', async () => {
    await append()
    await append()
    expect((await getDoc(doc(db(), planPath))).data()).toMatchObject({ additionalCandidates: [better], selectedCandidate: null })
    await select(better)
    await select(quoted, better)
    expect((await getDoc(doc(db(), planPath))).data()).toMatchObject({ additionalCandidates: [better], selectedCandidate: quoted })
    await select(null, quoted)
    expect((await getDoc(doc(db(), planPath))).data()?.selectedCandidate).toBeNull()
    expect((await getDoc(doc(db(), itemPath))).data()?.ecPurchaseCandidates).toEqual(existing)
    expect((await getDoc(doc(db(), quotePath))).data()).toEqual(exported)
    expect((await getDoc(doc(db(), revisionPath))).data()).toEqual(snapshot)
  })

  it('改訂中も前回転記した候補を選択でき、別の利用者が変更した購入先は古い画面から上書きしない', async () => {
    await env.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), quotePath), { status: 'draft', revision: 3, lastSentRevision: 2 }))
    await select(quoted)
    const other = purchasePlanCandidateSchema.parse(existing[0])
    await expect(select(other)).rejects.toThrow('他の画面で変更')
    await select(other, quoted)
    await expect(select(better, other)).rejects.toThrow('候補が変更')
    expect((await getDoc(doc(db(), planPath))).data()?.selectedCandidate).toEqual(other)
  })

  it('同じURLで価格が異なる候補を比較でき、同時追加で候補を失わない', async () => {
    const revised = { ...better, price: 75 }
    await Promise.all([append(better), append(revised)])
    const saved = (await getDoc(doc(db(), planPath))).data()
    expect(saved?.additionalCandidates).toHaveLength(2)
    expect(saved?.additionalCandidates).toEqual(expect.arrayContaining([better, revised]))
    expect([...purchasePlanOptions([quoted], [{ ...quoted, purchasePlanned: true }], [better, revised]).values()]).toEqual([
      { candidate: quoted, source: '見積時' }, { candidate: better, source: '転記後に追加' }, { candidate: revised, source: '転記後に追加' },
    ])
  })

  it('品目の候補を見積保存版と照合し、変更後の条件をコピーして追加できる', async () => {
    const updated = { ...quoted, price: 85, shippingFee: 0, comment: '価格更新' }
    const choices = [...currentPurchasePlanOptions([
      { ...quoted, purchasePlanned: false },
      { ...updated, purchasePlanned: true },
      { ...better, purchasePlanned: true },
      { ...quoted, purchasePlanned: true },
    ], [quoted]).values()]
    expect(choices).toEqual([
      { candidate: quoted, quoteMatch: 'included' },
      { candidate: updated, quoteMatch: 'same-url' },
      { candidate: better, quoteMatch: 'none' },
    ])
    await append(choices[1].candidate)
    expect((await getDoc(doc(db(), planPath))).data()?.additionalCandidates).toEqual([updated])
    expect((await getDoc(doc(db(), revisionPath))).data()).toEqual(snapshot)
  })

  it('未転記・未認証・無効な品目への書き込みを拒否する', async () => {
    await expect(append(better, 'missing')).rejects.toThrow('変更または削除')
    const anonymous = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(anonymous, planPath)))
    await assertFails(setDoc(doc(anonymous, planPath), { additionalCandidates: [better], selectedCandidate: null, updatedAt: serverTimestamp() }))
    await env.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), quotePath), { status: 'draft', revision: 1 }))
    await expect(append()).rejects.toThrow('見積転記後')
    await assertFails(setDoc(doc(db(), planPath), { additionalCandidates: [better], selectedCandidate: null, updatedAt: serverTimestamp() }))
  })

  it('候補の削除・差し替え・無効な値の直接書き込みをRulesで拒否する', async () => {
    await append()
    const ref = doc(db(), planPath)
    const write = (additionalCandidates: PurchasePlanCandidate[]) => setDoc(ref, { additionalCandidates, selectedCandidate: null, updatedAt: serverTimestamp() })
    await assertFails(deleteDoc(ref))
    await assertFails(write([]))
    await assertFails(write([quoted]))
    await assertFails(write([better, { ...quoted, price: -1 }]))
    await assertFails(write([better, { ...quoted, url: 'javascript:alert(1)' }]))
    expect((await getDoc(ref)).data()?.additionalCandidates).toEqual([better])
  })
})
