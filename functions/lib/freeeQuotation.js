"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reconcileFreeeQuotation = exports.sendFreeeQuotation = exports.saveSalesQuotePricing = exports.searchFreeePartners = exports.startSalesQuoteRevision = void 0;
const freeePartners_1 = require("./freeePartners");
const node_crypto_1 = require("node:crypto");
const secret_manager_1 = require("@google-cloud/secret-manager");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const salesQuoteModel_1 = require("./salesQuoteModel");
const freeeQuotationTransport_1 = require("./freeeQuotationTransport");
const oauthTokenStore_1 = require("./oauthTokenStore");
const freeeTokenMetadata_1 = require("./freeeTokenMetadata");
const deliveryLocationModel_1 = require("./deliveryLocationModel");
const tokensSecretName = 'FREEE_OAUTH_TOKENS';
// Explicit [] clears the previous deployment's fixed bindings during PATCH.
const options = { region: 'asia-northeast1', invoker: 'public', secrets: [], timeoutSeconds: 60 };
const manager = new secret_manager_1.SecretManagerServiceClient();
const hash = (value) => (0, node_crypto_1.createHash)('sha256').update(JSON.stringify(value)).digest('hex');
function id(value) {
    if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(value))
        throw new https_1.HttpsError('invalid-argument', 'IDが不正です。');
    return value;
}
function input(value) {
    try {
        return (0, salesQuoteModel_1.record)(value);
    }
    catch {
        throw new https_1.HttpsError('invalid-argument', '入力形式が不正です。');
    }
}
async function connection(requireValidToken) {
    // Read the current numeric version: fixed bindings and the latest alias can lag.
    try {
        const project = process.env.GCLOUD_PROJECT ?? process.env.GCP_PROJECT;
        const parent = `projects/${project}/secrets/${tokensSecretName}`;
        const token = (0, salesQuoteModel_1.record)(JSON.parse(await (0, oauthTokenStore_1.readOAuthTokenPayload)(manager, parent, (0, freeeTokenMetadata_1.freeeTokenMetadata)(parent))));
        const companyId = Number(token.companyId);
        if (!Number.isSafeInteger(companyId) || companyId <= 0 || typeof token.accessToken !== 'string' || !token.accessToken)
            throw new Error('invalid token');
        const expiresAt = typeof token.authorizedAt === 'string' && typeof token.expiresIn === 'number' ? Date.parse(token.authorizedAt) + token.expiresIn * 1000 : 0;
        if (requireValidToken && (!Number.isFinite(expiresAt) || expiresAt < Date.now() + 60_000))
            throw new Error('expired token');
        return { companyId, accessToken: token.accessToken };
    }
    catch {
        throw new https_1.HttpsError('failed-precondition', 'freeeの接続情報が未設定・期限切れ、または読み取り不可です。「freee連携」で再認可してください。');
    }
}
function exportRef(rfqId) { return (0, firestore_1.getFirestore)().doc(`salesQuotes/${rfqId}/freeeExports/current`); }
function mutable(status) { return status === 'draft' || status === 'failed'; }
function eventData(userId, action, revision, values = {}) {
    return { action, revision, userId, createdAt: firestore_1.FieldValue.serverTimestamp(), ...values };
}
function rfqLocation(data) {
    const name = (0, deliveryLocationModel_1.deliveryLocationName)(data.deliveryLocationName ?? '');
    const locationId = data.deliveryLocationId ?? '';
    if (typeof locationId !== 'string' || (locationId && !/^[A-Za-z0-9_-]{1,128}$/.test(locationId)) || Boolean(locationId) !== Boolean(name))
        throw new https_1.HttpsError('failed-precondition', 'RFQの納品場所が不正です。選択し直して保存してください。');
    return { deliveryLocationId: locationId, deliveryLocationName: name };
}
exports.startSalesQuoteRevision = (0, https_1.onCall)(options, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'ログインが必要です。');
    const data = input(request.data), rfqId = id(data.rfqId);
    if (!Number.isSafeInteger(data.expectedRevision) || typeof data.digest !== 'string')
        throw new https_1.HttpsError('invalid-argument', '編集元の保存版が不正です。');
    const db = (0, firestore_1.getFirestore)(), ref = exportRef(rfqId), userId = request.auth.uid;
    await db.runTransaction(async (transaction) => {
        const [current, quote, items, rfq] = await Promise.all([
            transaction.get(ref), transaction.get(db.doc(`salesQuotes/${rfqId}`)),
            transaction.get(db.collection(`salesQuotes/${rfqId}/items`)), transaction.get(db.doc(`rfqs/${rfqId}`)),
        ]);
        const previous = current.data();
        if (!previous || previous.revision !== data.expectedRevision || previous.digest !== data.digest)
            throw new https_1.HttpsError('aborted', '保存版が更新されました。最新の内容を読み直してください。');
        if (!mutable(previous.status) && previous.status !== 'sent')
            throw new https_1.HttpsError('failed-precondition', '送信中または結果不明のため編集できません。freeeの転記結果を先に照合してください。');
        if (quote.get('status') !== 'confirmed' || items.empty || items.size > 100 || !rfq.exists || rfq.get('status') === 'cancelled')
            throw new https_1.HttpsError('failed-precondition', '有効なRFQと確定済み明細が必要です。');
        const sent = previous.status === 'sent';
        const choosesMode = sent || !!previous.updateTarget;
        if (choosesMode && typeof data.customerPresented !== 'boolean')
            throw new https_1.HttpsError('invalid-argument', '顧客へ見積を提示済みか選択してください。');
        let updateTarget = previous.updateTarget ?? null;
        if (sent) {
            if (!previous.result || !Number.isSafeInteger(previous.result.id) || previous.result.id <= 0)
                throw new https_1.HttpsError('failed-precondition', '前回のfreee見積書IDを確認できません。');
            updateTarget = { id: previous.result.id, number: previous.result.number, payload: previous.payload,
                total: previous.preview.total, tax: previous.preview.tax,
                ...(previous.result.deliveryLocation !== undefined ? { deliveryLocation: previous.result.deliveryLocation } : {}),
                ...(previous.result.contentDigest ? { contentDigest: previous.result.contentDigest } : {}) };
        }
        if (choosesMode && data.customerPresented === true)
            updateTarget = null;
        const operation = updateTarget ? 'update' : 'create';
        transaction.update(ref, { status: 'draft', editing: true, operation, updateTarget, result: null, error: '',
            previousResult: sent ? previous.result : previous.previousResult ?? null,
            lastSentRevision: sent ? previous.revision : previous.lastSentRevision ?? 0,
            customerPresented: choosesMode ? data.customerPresented : previous.customerPresented ?? false,
            updatedAt: firestore_1.FieldValue.serverTimestamp(), updatedBy: userId });
        transaction.update(quote.ref, { status: 'draft', confirmedAt: null, updatedAt: firestore_1.FieldValue.serverTimestamp() });
        items.docs.forEach(item => transaction.update(item.ref, { confirmedAt: null, updatedAt: firestore_1.FieldValue.serverTimestamp() }));
        transaction.create(ref.collection('events').doc(), eventData(userId, 'revision_started', previous.revision, { operation, previousResult: sent ? previous.result : previous.previousResult ?? null, customerPresented: data.customerPresented ?? false }));
    });
    return { editing: true };
});
exports.searchFreeePartners = (0, https_1.onCall)(options, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'ログインが必要です。');
    const data = input(request.data), keyword = data.keyword ?? '', offset = data.offset ?? 0;
    if (typeof keyword !== 'string' || keyword.length > 255 || !Number.isSafeInteger(offset) || Number(offset) < 0 || Number(offset) > 1_000_000)
        throw new https_1.HttpsError('invalid-argument', '検索条件が不正です。');
    const { companyId, accessToken } = await connection(true);
    const params = new URLSearchParams({ company_id: String(companyId), keyword: keyword.trim(), offset: String(offset), limit: '50' });
    const body = await (0, freeePartners_1.readFreeePartners)('?' + params, accessToken);
    if (!Array.isArray(body.partners))
        throw new https_1.HttpsError('unavailable', 'freee取引先の応答を確認できません。再検索してください。');
    const partners = body.partners.filter(p => (0, salesQuoteModel_1.record)(p).available !== false).map(freeePartners_1.parsePartner);
    return { companyId, partners, nextOffset: body.partners.length === 50 ? Number(offset) + 50 : null };
});
exports.saveSalesQuotePricing = (0, https_1.onCall)(options, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'ログインが必要です。');
    const data = input(request.data), rfqId = id(data.rfqId), expectedRevision = data.expectedRevision;
    if (!Number.isSafeInteger(expectedRevision) || Number(expectedRevision) < 0)
        throw new https_1.HttpsError('invalid-argument', '保存版番号が不正です。');
    let settings;
    try {
        settings = (0, salesQuoteModel_1.parseQuoteSettings)(data.settings);
    }
    catch (error) {
        throw new https_1.HttpsError('invalid-argument', error.message);
    }
    const { companyId, accessToken } = await connection(data.partnerCompanyId !== undefined);
    let partnerName;
    // Legacy clients retain their save format. The picker supplies its searched company.
    if (data.partnerCompanyId !== undefined) {
        if (data.partnerCompanyId !== companyId)
            throw new https_1.HttpsError('failed-precondition', '接続事業所が変わりました。freee取引先を検索し直してください。');
        const body = await (0, freeePartners_1.readFreeePartners)('/' + Number(settings.partnerId) + '?company_id=' + companyId, accessToken);
        const partner = (0, freeePartners_1.parsePartner)(body.partner);
        if (partner.id !== Number(settings.partnerId))
            throw new https_1.HttpsError('failed-precondition', 'freee取引先が一致しません。選び直してください。');
        partnerName = partner.name;
    }
    const db = (0, firestore_1.getFirestore)(), ref = exportRef(rfqId), userId = request.auth.uid;
    return db.runTransaction(async (transaction) => {
        const [rfq, quote, items, current] = await Promise.all([
            transaction.get(db.doc(`rfqs/${rfqId}`)), transaction.get(db.doc(`salesQuotes/${rfqId}`)),
            transaction.get(db.collection(`salesQuotes/${rfqId}/items`)), transaction.get(ref),
        ]);
        if (!rfq.exists || rfq.get('status') === 'cancelled' || quote.get('status') !== 'confirmed' || items.empty)
            throw new https_1.HttpsError('failed-precondition', '有効なRFQと確定済みの翻訳明細が必要です。');
        const previous = current.data();
        if ((previous?.revision ?? 0) !== expectedRevision)
            throw new https_1.HttpsError('aborted', '別の利用者が更新しました。保存済みの内容を読み直してください。');
        if (previous && !mutable(previous.status))
            throw new https_1.HttpsError('failed-precondition', '送信開始後の販売見積は変更できません。');
        const location = rfqLocation(rfq.data());
        const requested = input(data.settings);
        if ((requested.deliveryLocationName !== undefined || requested.deliveryLocationId !== undefined)
            && (settings.deliveryLocationId !== location.deliveryLocationId || settings.deliveryLocationName !== location.deliveryLocationName))
            throw new https_1.HttpsError('aborted', 'RFQの納品場所が変更されました。最新の場所を確認して保存し直してください。');
        if (location.deliveryLocationId) {
            const master = await transaction.get(db.doc(`deliveryLocations/${location.deliveryLocationId}`));
            if (!master.exists || master.get('name') !== location.deliveryLocationName)
                throw new https_1.HttpsError('failed-precondition', '納品場所マスタとRFQが一致しません。RFQで選択し直してください。');
        }
        // Resolve from the RFQ, including for older clients. Saved revisions remain immutable.
        settings = { ...settings, ...location };
        if (previous?.updateTarget?.payload.delivery_location && !location.deliveryLocationName)
            throw new https_1.HttpsError('failed-precondition', '納品場所のあるfreee見積を上書きする場合は、RFQに納品場所を指定してください。空欄にする場合は改訂を新規作成してください。');
        if (previous?.updateTarget && (previous.updateTarget.payload.company_id !== companyId || previous.customerId !== rfq.get('customerId')))
            throw new https_1.HttpsError('failed-precondition', '更新元の事業所・顧客と一致しません。元の接続と案件を確認してください。');
        if (previous?.updateTarget && Number(settings.partnerId) !== previous.updateTarget.payload.partner_id)
            throw new https_1.HttpsError('failed-precondition', '上書き更新では前回と同じfreee取引先を選択してください。');
        if (previous?.updateTarget && settings.quotationNumber !== previous.updateTarget.payload.quotation_number && !(settings.quotationNumber === '' && !previous.updateTarget.payload.quotation_number))
            throw new https_1.HttpsError('failed-precondition', '上書き更新では見積書番号を変更できません。');
        const rfqItems = await Promise.all(items.docs.map(item => transaction.get(db.doc(`rfqs/${rfqId}/items/${item.id}`))));
        const source = items.docs.map((item, index) => {
            const d = item.data();
            if (d.rfqId !== rfqId || d.rfqItemId !== item.id || !(d.confirmedAt instanceof firestore_1.Timestamp))
                throw new https_1.HttpsError('failed-precondition', '未確定または不整合な翻訳明細があります。');
            return { rfqItemId: item.id, lineNo: d.lineNo, partNumber: d.partNumber, quantity: d.quantity, unit: d.unit,
                manufacturerName: typeof rfqItems[index].get('manufacturerName') === 'string' ? rfqItems[index].get('manufacturerName') : '',
                originalDescription: d.originalDescription, translatedDescription: d.translatedDescription, outputDescription: d.outputDescription };
        });
        let preview;
        try {
            preview = (0, salesQuoteModel_1.buildQuotePreview)(settings, source);
        }
        catch (error) {
            throw new https_1.HttpsError('failed-precondition', error.message);
        }
        const revision = (previous?.revision ?? 0) + 1;
        const marker = `IEPpurchase:${rfqId}:v${revision}`;
        let memo;
        try {
            memo = (0, salesQuoteModel_1.freeeQuotationMemo)(rfqId, rfq.get('rfqNumber'), revision);
        }
        catch (error) {
            throw new https_1.HttpsError('failed-precondition', error.message);
        }
        const payload = (0, salesQuoteModel_1.toFreeePayload)(preview, companyId, memo);
        const saved = { rfqId, revision, status: 'draft', companyId, ...(partnerName ? { partnerName } : {}),
            customerId: rfq.get('customerId'), customerName: rfq.get('customerName'),
            preview, marker, payload, digest: hash({ payload, preview }), attempt: previous?.attempt ?? 0, result: null, error: '',
            editing: false, operation: previous?.updateTarget ? 'update' : 'create', updateTarget: previous?.updateTarget ?? null,
            previousResult: previous?.previousResult ?? null, lastSentRevision: previous?.lastSentRevision ?? 0, customerPresented: previous?.customerPresented ?? false };
        if (Buffer.byteLength(JSON.stringify(saved), 'utf8') > 750_000)
            throw new https_1.HttpsError('invalid-argument', '原文・翻訳文・購入予定候補などの保存データが大きすぎます。見積を分けてください。');
        transaction.set(ref, { ...saved, createdAt: current.get('createdAt') ?? firestore_1.FieldValue.serverTimestamp(), updatedAt: firestore_1.FieldValue.serverTimestamp(), updatedBy: userId });
        transaction.create(ref.collection('revisions').doc(String(revision)), { ...saved, ...eventData(userId, 'saved', revision) });
        transaction.create(ref.collection('events').doc(), eventData(userId, 'saved', revision));
        return saved;
    });
});
exports.sendFreeeQuotation = (0, https_1.onCall)(options, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'ログインが必要です。');
    const data = input(request.data), rfqId = id(data.rfqId);
    if (data.confirm !== true || typeof data.digest !== 'string')
        throw new https_1.HttpsError('invalid-argument', '送信プレビューの明示確認が必要です。');
    const ref = exportRef(rfqId), db = (0, firestore_1.getFirestore)(), userId = request.auth.uid;
    const token = await connection(true);
    const claimed = await db.runTransaction(async (transaction) => {
        const [current, rfq, quote] = await Promise.all([transaction.get(ref), transaction.get(db.doc(`rfqs/${rfqId}`)), transaction.get(db.doc(`salesQuotes/${rfqId}`))]);
        const saved = current.data();
        if (!saved || saved.digest !== data.digest || saved.revision !== data.revision)
            throw new https_1.HttpsError('aborted', '保存版が変更されました。最新のプレビューを確認してください。');
        if (saved.status === 'sent')
            return { saved, alreadySent: true };
        if (saved.editing || quote.get('status') !== 'confirmed')
            throw new https_1.HttpsError('failed-precondition', '明細を編集中です。明細を再確定して、新しい販売見積を保存してください。');
        if (!mutable(saved.status))
            throw new https_1.HttpsError('failed-precondition', '送信中または結果不明のため再作成できません。作成済み見積書IDを照合してください。');
        if (saved.operation === 'update' && !saved.updateTarget)
            throw new https_1.HttpsError('failed-precondition', '更新対象のfreee見積書IDを確認できません。新規作成は行いません。');
        if (token.companyId !== saved.companyId)
            throw new https_1.HttpsError('failed-precondition', '接続事業所が変わっています。プレビューを保存し直してください。');
        if (!rfq.exists || rfq.get('status') === 'cancelled' || rfq.get('customerId') !== saved.customerId)
            throw new https_1.HttpsError('failed-precondition', 'RFQの状態または顧客が変更されました。');
        const location = rfqLocation(rfq.data());
        if (location.deliveryLocationId !== (saved.preview.settings.deliveryLocationId ?? '') || location.deliveryLocationName !== (saved.preview.settings.deliveryLocationName ?? ''))
            throw new https_1.HttpsError('failed-precondition', 'RFQの納品場所が変更されました。販売見積を保存し直してから転記してください。');
        if (saved.payload.lines.some(line => (0, salesQuoteModel_1.hasUnsupportedFreeeDescription)(line.description)))
            throw new https_1.HttpsError('failed-precondition', '保存済みの摘要に改行・制御文字が含まれています。「販売見積を保存」で新しい版を作成し、内容を確認してください。');
        transaction.update(ref, { status: 'sending', attempt: saved.attempt + 1, startedAt: firestore_1.FieldValue.serverTimestamp(), updatedAt: firestore_1.FieldValue.serverTimestamp(), error: '' });
        transaction.create(ref.collection('events').doc(), eventData(userId, 'sending', saved.revision, { attempt: saved.attempt + 1, digest: saved.digest, operation: saved.operation ?? 'create' }));
        return { saved, alreadySent: false };
    });
    if (claimed.alreadySent)
        return { status: 'sent', result: claimed.saved.result };
    const saved = claimed.saved;
    let result;
    try {
        result = saved.operation === 'update' && saved.updateTarget
            ? await (0, freeeQuotationTransport_1.updateFreeeQuotation)(saved.updateTarget, saved.payload, token.accessToken, saved.preview.total, saved.preview.tax)
            : await (0, freeeQuotationTransport_1.createFreeeQuotation)(saved.payload, token.accessToken, saved.preview.total, saved.preview.tax);
    }
    catch (error) {
        const known = error instanceof freeeQuotationTransport_1.FreeeRequestError;
        const status = known && error.retryable ? 'failed' : 'uncertain';
        const message = known ? error.message : '登録結果が不明です。freeeで作成結果を確認してください。';
        const batch = db.batch();
        batch.update(ref, { status, error: message, updatedAt: firestore_1.FieldValue.serverTimestamp() });
        batch.create(ref.collection('events').doc(), eventData(userId, status, saved.revision, { message }));
        await batch.commit();
        return { status, result: null, error: message };
    }
    // If this commit fails, status stays sending. Never perform a second POST.
    const batch = db.batch();
    batch.update(ref, { status: 'sent', result, error: '', lastSentRevision: saved.revision, updatedAt: firestore_1.FieldValue.serverTimestamp() });
    batch.create(ref.collection('events').doc(), eventData(userId, 'sent', saved.revision, { result, operation: saved.operation ?? 'create' }));
    await batch.commit();
    return { status: 'sent', result };
});
exports.reconcileFreeeQuotation = (0, https_1.onCall)(options, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'ログインが必要です。');
    const data = input(request.data), rfqId = id(data.rfqId);
    if (!Number.isSafeInteger(data.quotationId) || Number(data.quotationId) <= 0)
        throw new https_1.HttpsError('invalid-argument', '作成済みfreee見積書IDを入力してください。');
    const ref = exportRef(rfqId), current = await ref.get(), saved = current.data();
    if (!saved || !['sending', 'uncertain'].includes(saved.status))
        throw new https_1.HttpsError('failed-precondition', '結果不明の見積のみ照合できます。');
    if (saved.operation === 'update' && data.quotationId !== saved.updateTarget?.id)
        throw new https_1.HttpsError('failed-precondition', '上書き更新は元のfreee見積書IDで照合してください。');
    if (saved.startedAt && Date.now() - saved.startedAt.toMillis() < 120_000)
        throw new https_1.HttpsError('failed-precondition', '送信処理の完了を待っています。2分後に照合してください。');
    const token = await connection(true);
    if (token.companyId !== saved.companyId)
        throw new https_1.HttpsError('failed-precondition', '元の事業所に再接続してください。');
    let result;
    try {
        const response = await fetch(`https://api.freee.co.jp/iv/quotations/${data.quotationId}?company_id=${saved.companyId}`, { headers: { authorization: `Bearer ${token.accessToken}` }, signal: AbortSignal.timeout(25_000), redirect: 'error' });
        if (!response.ok)
            throw new Error('lookup failed');
        const body = await response.json(), q = (0, salesQuoteModel_1.record)((0, salesQuoteModel_1.record)(body).quotation);
        if (q.id !== data.quotationId || q.memo !== saved.payload.memo || q.partner_id !== saved.payload.partner_id)
            throw new Error('not the same export');
        result = (0, freeeQuotationTransport_1.freeeResult)(body, saved.payload, saved.preview.total, saved.preview.tax);
    }
    catch {
        throw new https_1.HttpsError('failed-precondition', 'この送信に対応するfreee見積書を確認できません。事業所・見積書ID・社内メモを確認してください。再作成は停止したままです。');
    }
    await (0, firestore_1.getFirestore)().runTransaction(async (transaction) => {
        const latest = (await transaction.get(ref)).data();
        if (latest.digest !== saved.digest || !['sending', 'uncertain'].includes(latest.status))
            throw new https_1.HttpsError('aborted', '状態が変更されました。再読込してください。');
        transaction.update(ref, { status: 'sent', result, error: '', lastSentRevision: saved.revision, updatedAt: firestore_1.FieldValue.serverTimestamp() });
        transaction.create(ref.collection('events').doc(), eventData(request.auth.uid, 'reconciled', saved.revision, { result, operation: saved.operation ?? 'create' }));
    });
    return { status: 'sent', result };
});
