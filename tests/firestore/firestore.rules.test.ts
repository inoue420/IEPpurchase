import { readFileSync } from 'node:fs'
import {
  assertFails, assertSucceeds, initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  Timestamp, collection, deleteDoc, deleteField, doc, getDoc, getDocs,
  orderBy, query, serverTimestamp, setDoc, updateDoc, writeBatch,
  type DocumentData,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

let env: RulesTestEnvironment
const past = Timestamp.fromMillis(1_700_000_000_000)
const dbFor = (uid: string) => env.authenticatedContext(uid).firestore()
const profile = (role = 'member', active = true) => ({
  email: 'staff@example.test', displayName: 'Staff', role, active,
  createdAt: past, updatedAt: past,
})
const contact = () => ({
  name: '取引先', contactName: '', email: '', phone: '', postalCode: '',
  address: '', notes: '', active: true, archivedAt: null,
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
})
const product = () => ({
  manufacturerId: '', manufacturerName: 'メーカー', partNumber: 'A-1',
  normalizedPartNumber: 'A1', name: '商品', janCode: '', category: '', unit: '個',
  notes: '', active: true, archivedAt: null,
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
})
const rfq = () => ({
  rfqNumber: 'RFQ-2026-000001', customerId: 'existing', customerName: '取引先',
  subject: '見積依頼', receivedAt: past, dueDate: null, requestedDeliveryDate: null,
  status: 'received', assignedUserId: '', note: '',
  createdAt: serverTimestamp(), createdBy: 'member',
  updatedAt: serverTimestamp(), updatedBy: 'member',
})
const item = () => ({
  lineNo: 1, originalDescription: '依頼品目', translatedDescription: '',
  productId: '', manufacturerId: '', manufacturerName: '', partNumber: '',
  productName: '', quantity: 1, unit: '個',
  supplierQuoteRequestEnabled: true, marketplaceOfferEnabled: true, ecPurchaseCandidates: [], requestedDeliveryDate: null,
  status: 'pending', note: '', archivedAt: null,
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
})
const documents = [
  ['customers/existing', contact],
  ['suppliers/existing', contact],
  ['products/existing', product],
  ['rfqs/existing', rfq],
  ['rfqs/existing/items/existing', item],
  ['rfqCounters/2026', () => ({ year: '2026', nextSequence: 1, updatedAt: serverTimestamp() })],
  ['rfqs/existing/itemCounters/sequence', () => ({ lastLineNo: 1, updatedAt: serverTimestamp() })],
] as const

beforeAll(async () => {
  // Refuse to run unless a local emulator was explicitly supplied by emulators:exec.
  const host = process.env.FIRESTORE_EMULATOR_HOST
  if (!host || !/^(127\.0\.0\.1|localhost):\d+$/.test(host)) {
    throw new Error('Run npm run test:rules with a local Firestore emulator.')
  }
  const [hostname, port] = host.split(':')
  env = await initializeTestEnvironment({
    projectId: 'demo-ieppurchase-rules',
    firestore: {
      host: hostname, port: Number(port),
      rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'),
    },
  })
})

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore()
    const batch = writeBatch(db)
    for (const [uid, role, active] of [
      ['admin', 'admin', true], ['member', 'member', true],
      ['disabled', 'member', false], ['disabled-admin', 'admin', false],
      ['unknown-role', 'viewer', true],
    ] as const) {
      batch.set(doc(db, 'users', uid), profile(role, active))
    }
    for (const [path, factory] of documents) {
      batch.set(doc(db, path), { ...factory(), createdAt: past, updatedAt: past })
    }
    // Counters have no createdAt field.
    batch.set(doc(db, 'rfqCounters/2026'), { year: '2026', nextSequence: 1, updatedAt: past })
    batch.set(doc(db, 'rfqs/existing/itemCounters/sequence'), { lastLineNo: 1, updatedAt: past })
    await batch.commit()
  })
})

afterAll(async () => { await env?.cleanup() })

describe('company access boundary', () => {
  it.each(['unauthenticated'])(
    '%s cannot read or write any business collection', async identity => {
      const db = identity === 'unauthenticated' ? env.unauthenticatedContext().firestore() : dbFor(identity)
      for (const [path, factory] of documents) {
        await assertFails(getDoc(doc(db, path)))
        await assertFails(setDoc(doc(db, path), factory()))
        await assertFails(deleteDoc(doc(db, path)))
        const collectionPath = path.slice(0, path.lastIndexOf('/'))
        await assertFails(getDocs(collection(db, collectionPath)))
      }
    },
  )
  it.each(['admin', 'member', 'unregistered', 'disabled', 'disabled-admin', 'unknown-role'])('%s can read business records but cannot physically delete them', async uid => {
    const db = dbFor(uid)
    for (const [path] of documents) {
      await assertSucceeds(getDoc(doc(db, path)))
      await assertFails(deleteDoc(doc(db, path)))
    }
    for (const [path, field] of [
      ['customers', 'name'], ['suppliers', 'name'], ['products', 'manufacturerName'],
      ['rfqs', 'receivedAt'], ['rfqs/existing/items', 'lineNo'],
    ]) {
      await assertSucceeds(getDocs(query(collection(db, path), orderBy(field))))
    }
    await assertFails(getDocs(collection(db, 'rfqCounters')))
    await assertFails(getDocs(collection(db, 'rfqs/existing/itemCounters')))
  })
  it('rejects unknown paths, nested paths and future features even for admin', async () => {
    const db = dbFor('admin')
    for (const path of ['settings/system', 'purchaseOrders/order', 'customers/existing/private/data']) {
      await assertFails(getDoc(doc(db, path)))
      await assertFails(setDoc(doc(db, path), { value: true }))
    }
  })
  it('does not use profile active status for application access', async () => {
    const db = dbFor('member')
    await assertSucceeds(getDoc(doc(db, 'customers/existing')))
    await assertSucceeds(updateDoc(doc(dbFor('admin'), 'users/member'), {
      active: false, updatedAt: serverTimestamp(),
    }))
    await assertSucceeds(getDoc(doc(db, 'customers/existing')))
    await assertSucceeds(setDoc(doc(db, 'customers/new'), contact()))
  })
})

describe('authenticated user access', () => {
  it.each(['member', 'unregistered', 'disabled-admin'])('%s may manage valid profile data without role-based permissions', async uid => {
    const db = dbFor(uid)
    await assertSucceeds(getDoc(doc(db, 'users/admin')))
    await assertSucceeds(getDocs(collection(db, 'users')))
    await assertSucceeds(setDoc(doc(db, 'users/new'), {
      ...profile(), createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }))
    await assertSucceeds(updateDoc(doc(db, 'users/new'), { active: false, updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(doc(db, 'users/new')))
  })
  it('allows a user without a profile to create and edit an RFQ', async () => {
    const db = dbFor('unregistered')
    const ref = doc(db, 'rfqs/new')
    await assertSucceeds(setDoc(ref, { ...rfq(), createdBy: 'unregistered', updatedBy: 'unregistered' }))
    await assertSucceeds(updateDoc(ref, { subject: '更新', updatedAt: serverTimestamp(), updatedBy: 'unregistered' }))
    await assertSucceeds(getDocs(query(collection(db, 'rfqs'), orderBy('receivedAt'))))
  })
  it('rejects anonymous profile reads and writes', async () => {
    const db = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(db, 'users/member')))
    await assertFails(getDocs(collection(db, 'users')))
    await assertFails(setDoc(doc(db, 'users/new'), { ...profile(), createdAt: serverTimestamp(), updatedAt: serverTimestamp() }))
  })
  it.each([
    { role: 'owner' }, { active: 'true' }, { unexpected: true },
    { createdAt: serverTimestamp() }, { updatedAt: past }, { displayName: deleteField() },
  ])('preserves profile data validation: %j', async change => {
    await assertFails(updateDoc(doc(dbFor('member'), 'users/admin'), { updatedAt: serverTimestamp(), ...change }))
  })
})
describe.each([['customers', contact], ['suppliers', contact], ['products', product]] as const)(
  '%s lifecycle', (path, factory) => {
    it('supports member create, edit, archive and restore with immutable creation time', async () => {
      const db = dbFor('member')
      const ref = doc(db, path, 'new')
      await assertSucceeds(setDoc(ref, factory()))
      const createdAt = (await getDoc(ref)).data()?.createdAt as Timestamp
      await assertSucceeds(updateDoc(ref, { notes: '編集', updatedAt: serverTimestamp() }))
      await assertSucceeds(updateDoc(ref, { active: false, archivedAt: serverTimestamp(), updatedAt: serverTimestamp() }))
      await assertSucceeds(updateDoc(ref, { notes: '無効中の編集', updatedAt: serverTimestamp() }))
      await assertSucceeds(updateDoc(ref, { active: true, archivedAt: null, updatedAt: serverTimestamp() }))
      expect((await getDoc(ref)).data()?.createdAt).toEqual(createdAt)
    })
    it.each([
      { name: '' }, { name: 123 }, { active: 'true' }, { notes: 'x'.repeat(5001) },
      { unexpected: true }, { createdAt: past }, { updatedAt: past },
      { active: false, archivedAt: past },
    ])('rejects malformed creation', async change => {
      await assertFails(setDoc(doc(dbFor('member'), path, 'new'), { ...factory(), ...change }))
    })
    it('rejects removed fields, creation timestamp changes and fake archive timestamps', async () => {
      const ref = doc(dbFor('member'), path, 'existing')
      for (const change of [
        { name: deleteField() }, { createdAt: serverTimestamp() },
        { active: false, archivedAt: past }, { active: true, archivedAt: past },
      ]) {
        await assertFails(updateDoc(ref, { updatedAt: serverTimestamp(), ...change }))
      }
    })
  },
)

describe('RFQ and counters', () => {
  function createRfq(number: string, sequence: number, changes: DocumentData = {}) {
    const db = dbFor('member')
    const batch = writeBatch(db)
    batch.set(doc(db, 'rfqCounters/2026'), { year: '2026', nextSequence: sequence, updatedAt: serverTimestamp() })
    batch.set(doc(db, 'rfqs/new'), { ...rfq(), rfqNumber: number, ...changes })
    return batch.commit()
  }
  it('supports transaction-based counter increments and RFQ edits', async () => {
    await assertSucceeds(createRfq('RFQ-2026-000002', 2))
    await assertSucceeds(updateDoc(doc(dbFor('member'), 'rfqs/new'), {
      subject: '変更', updatedBy: 'member', updatedAt: serverTimestamp(),
    }))
    await assertSucceeds(setDoc(doc(dbFor('member'), 'rfqCounters/2027'), {
      year: '2027', nextSequence: 1, updatedAt: serverTimestamp(),
    }))
  })
  it('rejects an impersonated creator or updater', async () => {
    await assertFails(createRfq('RFQ-2026-000002', 2, { createdBy: 'admin' }))
    await assertFails(createRfq('RFQ-2026-000002', 2, { updatedBy: 'admin' }))
  })
  it.each([0, 1, 3, 1.5, 1000000])('rejects counter rewind/jump/invalid number %s', async sequence => {
    await assertFails(setDoc(doc(dbFor('member'), 'rfqCounters/2026'), {
      year: '2026', nextSequence: sequence, updatedAt: serverTimestamp(),
    }))
  })
  it('rejects invalid counter IDs and an initial value other than one', async () => {
    for (const [year, sequence] of [['bad', 1], ['2027', 2]] as const) {
      await assertFails(setDoc(doc(dbFor('member'), 'rfqCounters', year), {
        year, nextSequence: sequence, updatedAt: serverTimestamp(),
      }))
    }
  })
  it.each([
    { rfqNumber: 'RFQ-2026-000099' }, { createdBy: 'admin' },
    { createdAt: serverTimestamp() }, { updatedBy: 'admin' },
    { status: 'invalid' }, { subject: '' }, { extra: true },
  ])('rejects immutable or malformed RFQ changes', async change => {
    await assertFails(updateDoc(doc(dbFor('member'), 'rfqs/existing'), {
      updatedAt: serverTimestamp(), updatedBy: 'member', ...change,
    }))
  })
})

describe('RFQ items', () => {
  function createItem(parent = 'existing', lineNo = 2) {
    const db = dbFor('member')
    const batch = writeBatch(db)
    batch.set(doc(db, 'rfqs', parent, 'itemCounters', 'sequence'), { lastLineNo: lineNo, updatedAt: serverTimestamp() })
    batch.set(doc(db, 'rfqs', parent, 'items', 'new'), { ...item(), lineNo })
    return batch.commit()
  }
  function createItems(lineNos: number[]) {
    const db = dbFor('member')
    const batch = writeBatch(db)
    batch.set(doc(db, 'rfqs', 'existing', 'itemCounters', 'sequence'), { lastLineNo: Math.max(...lineNos), updatedAt: serverTimestamp() })
    lineNos.forEach(lineNo => batch.set(doc(db, 'rfqs', 'existing', 'items', `new-${lineNo}`), { ...item(), lineNo }))
    return batch.commit()
  }
  it('supports allocation, edits, archive and restore', async () => {
    await assertSucceeds(createItem())
    const ref = doc(dbFor('member'), 'rfqs/existing/items/new')
    await assertSucceeds(updateDoc(ref, { quantity: 2, updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(ref, { archivedAt: serverTimestamp(), updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { quantity: 3, updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(ref, { archivedAt: null, updatedAt: serverTimestamp() }))
  })
  it('allows up to 50 new consecutive item numbers in one transaction', async () => {
    await assertSucceeds(createItems([2, 3, 4]))
    await assertFails(createItems([5, 56]))
  })
  it('locks quantity, unit and archive while a sourcing decision is active, but allows status changes', async () => {
    await env.withSecurityRulesDisabled(async context => {
      await setDoc(doc(context.firestore(), 'rfqs/existing/sourcingStates/existing'), {
        rfqItemId: 'existing', selectedQuantityMillis: 1000, updatedAt: past,
      })
    })
    const ref = doc(dbFor('member'), 'rfqs/existing/items/existing')
    await assertSucceeds(updateDoc(ref, { note: '採用後も編集できる項目', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { quantity: 2, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { unit: '箱', updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(ref, { status: 'cancelled', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { archivedAt: serverTimestamp(), updatedAt: serverTimestamp() }))
  })
  it('allows up to 10 EC purchase candidates and rejects an 11th', async () => {
    const ref = doc(dbFor('member'), 'rfqs/existing/items/existing')
    const candidate = (index: number) => ({ storeProductName: `商品 ${index}`, url: `https://example.test/items/${index}`, price: index, purchasePlanned: false })
    const candidates = Array.from({ length: 10 }, (_, index) => candidate(index))
    const planned = { ...candidates[0], purchasePlanned: true, shippingFee: 0, comment: '送料無料' }
    candidates[0] = planned
    await assertSucceeds(updateDoc(ref, { ecPurchaseCandidates: candidates, updatedAt: serverTimestamp() }))
    expect((await getDoc(ref)).get('ecPurchaseCandidates')).toEqual(candidates)
    await assertFails(updateDoc(ref, { ecPurchaseCandidates: Array.from({ length: 11 }, (_, index) => candidate(index)), updatedAt: serverTimestamp() }))
  })
  it.each(['candidates_listed', 'no_search_results'])('allows authenticated search result status, then quotation status: %s', async status => {
    const ref = doc(dbFor('member'), 'rfqs/existing/items/existing')
    await assertSucceeds(updateDoc(ref, { status, updatedAt: serverTimestamp() }))
    expect((await getDoc(ref)).data()?.status).toBe(status)
    await assertFails(updateDoc(doc(env.unauthenticatedContext().firestore(), 'rfqs/existing/items/existing'), { status, updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(ref, { status: 'quoted', updatedAt: serverTimestamp() }))
  })
  it('rejects orphan items, counter jumps and standalone allocations', async () => {
    await assertFails(createItem('missing', 1))
    // Bulk entry reserves up to 50 numbers; reject a jump beyond that limit.
    await assertFails(createItem('existing', 52))
    await assertFails(setDoc(doc(dbFor('member'), 'rfqs/existing/items/new'), item()))
  })
  it.each([
    { lineNo: 9 }, { quantity: 0 }, { quantity: -1 }, { quantity: Number.POSITIVE_INFINITY },
    { unit: '' }, { originalDescription: '' }, { status: 'invalid' }, { extra: true },
    { supplierQuoteRequestEnabled: false, marketplaceOfferEnabled: false },
    { createdAt: serverTimestamp() }, { archivedAt: past },
  ])('rejects malformed or immutable item changes', async change => {
    await assertFails(updateDoc(doc(dbFor('member'), 'rfqs/existing/items/existing'), {
      updatedAt: serverTimestamp(), ...change,
    }))
  })
})

describe('supplier quote requests', () => {
  const request = () => ({
    rfqId: 'existing', supplierId: 'existing', supplierName: '取引先', rfqItemIds: ['existing'],
    requestedAt: null, responseDueDate: null, status: 'draft', note: '',
    createdAt: serverTimestamp(), createdBy: 'member', updatedAt: serverTimestamp(), updatedBy: 'member',
  })
  it('allows valid records and rejects invalid relationships or unauthenticated access', async () => {
    const ref = doc(dbFor('member'), 'supplierQuoteRequests', 'new')
    await assertSucceeds(setDoc(ref, request()))
    await assertSucceeds(updateDoc(ref, { status: 'requested', requestedAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'member' }))
    await assertFails(setDoc(doc(dbFor('member'), 'supplierQuoteRequests', 'bad-rfq'), { ...request(), rfqId: 'missing' }))
    await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), 'supplierQuoteRequests', 'anon'), request()))
  })
  it('rejects immutable RFQ and creator changes, invalid dates and physical deletion', async () => {
    const ref = doc(dbFor('member'), 'supplierQuoteRequests', 'new')
    await assertSucceeds(setDoc(ref, request()))
    await assertFails(updateDoc(ref, { rfqId: 'other', updatedAt: serverTimestamp(), updatedBy: 'member' }))
    await assertFails(updateDoc(ref, { createdBy: 'admin', updatedAt: serverTimestamp(), updatedBy: 'member' }))
    await assertFails(updateDoc(ref, { status: 'requested', requestedAt: null, updatedAt: serverTimestamp(), updatedBy: 'member' }))
    await assertFails(deleteDoc(ref))
  })
})
describe('supplier request access without a users profile', () => {
  it('allows another logged-in user to edit while preserving original creator', async () => {
    const ref = doc(dbFor('member'), 'supplierQuoteRequests/shared')
    await assertSucceeds(setDoc(ref, {
      rfqId: 'existing', supplierId: 'existing', supplierName: '取引先', rfqItemIds: ['existing'],
      requestedAt: null, responseDueDate: null, status: 'draft', note: '',
      createdAt: serverTimestamp(), createdBy: 'member', updatedAt: serverTimestamp(), updatedBy: 'member',
    }))
    const other = doc(dbFor('unregistered'), 'supplierQuoteRequests/shared')
    await assertSucceeds(getDoc(other))
    await assertSucceeds(updateDoc(other, { note: '他の利用者による更新', updatedAt: serverTimestamp(), updatedBy: 'unregistered' }))
    await assertFails(updateDoc(other, { createdBy: 'unregistered', updatedAt: serverTimestamp(), updatedBy: 'unregistered' }))
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'supplierQuoteRequests/shared')))
  })
})

describe('marketplace offer snapshots', () => {
  const offer = (changes: DocumentData = {}) => ({
    rfqId: 'existing', rfqItemId: 'existing', productId: null,
    source: 'amazon', externalItemId: 'ASIN-1', sellerName: '販売者',
    itemName: '商品', partNumber: 'A-1', quantity: 2, quantityMillis: 2000,
    unit: '個', unitPrice: 1100, shippingFee: 550,
    taxCategory: 'inclusive', taxRateBps: 1000,
    shippingTaxCategory: 'inclusive', shippingTaxRateBps: 1000,
    subtotal: 2500, tax: 250, total: 2750, shippingTotal: 550, totalPrice: 2750,
    stockStatus: '在庫あり', estimatedDeliveryDate: null,
    itemUrl: 'https://example.test/item', retrievedAt: past, note: '',
    createdAt: serverTimestamp(), createdBy: 'member', ...changes,
  })
  it('adds separate snapshots and preserves old prices', async () => {
    const db = dbFor('member')
    await assertSucceeds(setDoc(doc(db, 'marketplaceOffers/first'), offer()))
    await assertSucceeds(setDoc(doc(db, 'marketplaceOffers/second'), offer({ unitPrice: 1200, subtotal: 2682, tax: 268, total: 2950, totalPrice: 2950 })))
    expect((await getDocs(collection(db, 'marketplaceOffers'))).size).toBe(2)
    await assertFails(updateDoc(doc(db, 'marketplaceOffers/first'), { unitPrice: 1200 }))
    await assertFails(deleteDoc(doc(db, 'marketplaceOffers/first')))
  })
  it('saves and reloads a Rakuten snapshot with unknown shipping', async () => {
    const db = dbFor('member')
    const ref = doc(db, 'marketplaceOffers/rakuten-search')
    await assertSucceeds(setDoc(ref, offer({ source: 'rakuten', externalItemId: 'shop:123', itemUrl: 'https://item.rakuten.co.jp/shop/123/', shippingFee: null, subtotal: null, tax: null, total: null, shippingTotal: null, totalPrice: null })))
    const snapshot = await assertSucceeds(getDoc(ref))
    expect(snapshot.data()).toMatchObject({ source: 'rakuten', externalItemId: 'shop:123', rfqId: 'existing', rfqItemId: 'existing', shippingFee: null, totalPrice: null })
    await assertFails(updateDoc(ref, { unitPrice: 999 }))
  })
  it('distinguishes unknown shipping from free shipping', async () => {
    const db = dbFor('member')
    await assertSucceeds(setDoc(doc(db, 'marketplaceOffers/unknown-shipping'), offer({ shippingFee: null, subtotal: null, tax: null, total: null, shippingTotal: null, totalPrice: null })))
    await assertSucceeds(setDoc(doc(db, 'marketplaceOffers/free-shipping'), offer({ shippingFee: 0, subtotal: 2000, tax: 200, total: 2200, shippingTotal: 0, totalPrice: 2200 })))
  })
  it('rejects invalid references, totals, authors and anonymous writes', async () => {
    const db = dbFor('member')
    await assertFails(setDoc(doc(db, 'marketplaceOffers/missing-item'), offer({ rfqItemId: 'missing' })))
    await assertFails(setDoc(doc(db, 'marketplaceOffers/bad-total'), offer({ totalPrice: 9999 })))
    await assertFails(setDoc(doc(db, 'marketplaceOffers/bad-author'), offer({ createdBy: 'admin' })))
    await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), 'marketplaceOffers/anon'), offer()))
  })
})

describe('sales quote translation re-editing', () => {
  const quote = (status: 'draft' | 'confirmed' = 'draft') => ({
    rfqId: 'existing', status,
    confirmedAt: status === 'confirmed' ? serverTimestamp() : null,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  })
  const quoteItem = (confirmed = false, changes: DocumentData = {}) => ({
    rfqId: 'existing', rfqItemId: 'existing', lineNo: 1, partNumber: '', quantity: 1, unit: '個',
    originalDescription: '依頼品目', translatedDescription: '', outputDescription: '',
    confirmedAt: confirmed ? serverTimestamp() : null,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...changes,
  })
  async function createAndConfirm() {
    const db = dbFor('member'), batch = writeBatch(db)
    batch.set(doc(db, 'salesQuotes/existing'), quote())
    batch.set(doc(db, 'salesQuotes/existing/items/existing'), quoteItem())
    await assertSucceeds(batch.commit())
    const confirmBatch = writeBatch(db)
    confirmBatch.update(doc(db, 'salesQuotes/existing'), { status: 'confirmed', confirmedAt: serverTimestamp(), updatedAt: serverTimestamp() })
    confirmBatch.update(doc(db, 'salesQuotes/existing/items/existing'), { confirmedAt: serverTimestamp(), updatedAt: serverTimestamp() })
    await assertSucceeds(confirmBatch.commit())
    return db
  }

  it('returns a confirmed translation to draft and allows output correction', async () => {
    const db = await createAndConfirm(), batch = writeBatch(db)
    batch.update(doc(db, 'salesQuotes/existing'), { status: 'draft', confirmedAt: null, updatedAt: serverTimestamp() })
    batch.update(doc(db, 'salesQuotes/existing/items/existing'), { confirmedAt: null, updatedAt: serverTimestamp() })
    await assertSucceeds(batch.commit())
    await assertSucceeds(updateDoc(doc(db, 'salesQuotes/existing/items/existing'), { outputDescription: 'Corrected', updatedAt: serverTimestamp() }))
  })

  it('reimports the latest RFQ translation and resets the output text', async () => {
    const db = await createAndConfirm()
    await assertSucceeds(updateDoc(doc(db, 'rfqs/existing/items/existing'), { translatedDescription: 'Updated translation', updatedAt: serverTimestamp() }))
    const batch = writeBatch(db)
    batch.update(doc(db, 'salesQuotes/existing'), { status: 'draft', confirmedAt: null, updatedAt: serverTimestamp() })
    batch.update(doc(db, 'salesQuotes/existing/items/existing'), {
      translatedDescription: 'Updated translation', outputDescription: 'Updated translation', confirmedAt: null, updatedAt: serverTimestamp(),
    })
    await assertSucceeds(batch.commit())
  })

  it('removes a cancelled line during reimport', async () => {
    const db = await createAndConfirm()
    await assertSucceeds(updateDoc(doc(db, 'rfqs/existing/items/existing'), { status: 'cancelled', updatedAt: serverTimestamp() }))
    const batch = writeBatch(db)
    batch.update(doc(db, 'salesQuotes/existing'), { status: 'draft', confirmedAt: null, updatedAt: serverTimestamp() })
    batch.delete(doc(db, 'salesQuotes/existing/items/existing'))
    await assertSucceeds(batch.commit())
  })

  it('protects confirmed translations after a freee save exists', async () => {
    const db = await createAndConfirm()
    await env.withSecurityRulesDisabled(async context => {
      await setDoc(doc(context.firestore(), 'salesQuotes/existing/freeeExports/current'), { status: 'draft' })
    })
    const batch = writeBatch(db)
    batch.update(doc(db, 'salesQuotes/existing'), { status: 'draft', confirmedAt: null, updatedAt: serverTimestamp() })
    batch.update(doc(db, 'salesQuotes/existing/items/existing'), { confirmedAt: null, updatedAt: serverTimestamp() })
    await assertFails(batch.commit())
  })

  it('allows server-authorized revision editing and protects the original snapshot after RFQ changes', async () => {
    const db = await createAndConfirm()
    await env.withSecurityRulesDisabled(async context => {
      await setDoc(doc(context.firestore(), 'salesQuotes/existing/freeeExports/current'), { status: 'draft', editing: true })
    })
    const batch = writeBatch(db)
    batch.update(doc(db, 'salesQuotes/existing'), { status: 'draft', confirmedAt: null, updatedAt: serverTimestamp() })
    batch.update(doc(db, 'salesQuotes/existing/items/existing'), { confirmedAt: null, updatedAt: serverTimestamp() })
    await assertSucceeds(batch.commit())
    await assertSucceeds(updateDoc(doc(db, 'rfqs/existing/items/existing'), { translatedDescription: 'New RFQ translation', updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(doc(db, 'salesQuotes/existing/items/existing'), { outputDescription: 'Corrected old snapshot', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(db, 'salesQuotes/existing/items/existing'), { quantity: 99, updatedAt: serverTimestamp() }))
    const confirm = writeBatch(db)
    confirm.update(doc(db, 'salesQuotes/existing'), { status: 'confirmed', confirmedAt: serverTimestamp(), updatedAt: serverTimestamp() })
    confirm.update(doc(db, 'salesQuotes/existing/items/existing'), { confirmedAt: serverTimestamp(), updatedAt: serverTimestamp() })
    await assertSucceeds(confirm.commit())
  })

  it('denies forging the revision flag or editing while a transfer is locked', async () => {
    const db = await createAndConfirm(), current = doc(db, 'salesQuotes/existing/freeeExports/current')
    for (const status of ['draft', 'sending', 'uncertain', 'sent']) {
      await env.withSecurityRulesDisabled(async context => {
        await setDoc(doc(context.firestore(), 'salesQuotes/existing/freeeExports/current'), { status, editing: status !== 'draft' })
      })
      await assertFails(updateDoc(current, { editing: true, status: 'draft' }))
      const batch = writeBatch(db)
      batch.update(doc(db, 'salesQuotes/existing'), { status: 'draft', confirmedAt: null, updatedAt: serverTimestamp() })
      batch.update(doc(db, 'salesQuotes/existing/items/existing'), { confirmedAt: null, updatedAt: serverTimestamp() })
      await assertFails(batch.commit())
    }
  })
})
