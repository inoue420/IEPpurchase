## 購入予定候補の送料・コメントと販売見積の平均原価（2026-12-02・ユーザー確認待ち）

- 品目編集のEC購入候補に、注文単位の送料とコメントを追加。送料0円と未入力を区別して保存する。未入力の送料は販売見積で0円として計算する。
- 販売見積では購入予定候補を1件ずつ表示し、同じ確定数量で「候補単価 × 数量 ＋ 候補送料」を計算する。各候補の合計を平均して品目原価とし、数量で割った値から既存のマージン計算と100円単位の四捨五入で販売単価を求める。
- 空欄の明細には自動で取り込む。保存済み・入力済みの金額へ反映するには、変更内容を確認して保存する。候補の単価・送料・コメントは販売見積の保存版に保持する。
- 型チェック・ビルド、単体275件、Functions 41件、Firestore Emulatorの販売見積結合・Rules 141件が成功。lintは既存警告1件。ブラウザでの確認はローカル接続のタイムアウトで未実施。
- 2026-12-02に `saveSalesQuotePricing` と Firebase Hostingを本番反映。公開画面のHTTP 200、配信JSと検証済みビルドのSHA-256一致、保存関数の未認証HTTP 401を確認。認証後の業務画面での保存・計算はユーザー確認待ち。既存機能の改定として管理シートの新規記録は不要。

## 購入予定候補を複数保存する際の確認と購入単価の選択（2026-11-30・ユーザー確認待ち）

- 品目編集で購入予定候補を2件以上選んで「保存」を押すと、確認を表示する。「OK」で選択した候補をすべて保存し、「キャンセル」で品目編集に戻る。
- 編集中の販売見積では、複数の購入予定候補がある行の「候補単価を選択」に商品名・URL・単価を表示する。選んだ1件の単価と再計算後の販売単価を確認して反映できる。購入予定候補が1件の場合はその単価を、0件の場合は仕入先回答単価を空欄へ自動入力する。
- 旧版の合算額を含め、すでに入力・保存した購入金額は操作するまで保持する。編集可能な販売見積では、単価を選んで反映した後、「販売見積を保存」で新しい版を保存できる。
- 型チェック・ビルド・単体テスト274件が成功。lintは既存警告1件。ブラウザ確認はローカル接続のタイムアウトで未実施。本番反映対象はFirebase Hosting。既存機能の修正として管理シート更新は不要。

## v1.0.12 仕入先回答単価の販売見積への転記（2026-11-27・ユーザー確認待ち）

- 本番の対象案件で、F-01356以降の16品目に仕入先回答単価が保存されている一方、販売見積はECの購入予定価格だけを参照しており、購入金額と販売単価が空欄になることを確認した。
- 編集中の販売見積では、購入金額と販売単価が空欄の行にECの購入予定価格、または仕入先回答単価を取り込む。両方がある場合はECの購入予定価格を優先する。入力済み行は変更前後の購入金額と販売単価を確認してから反映する。
- 購入金額の出所を画面と新しい保存版に記録する。旧保存版を引き継ぎ、freeeへの送信項目は従来どおり。型チェック・ビルド、単体272件、Functions41件、Firestoreエミュレーターの販売見積結合44件が成功。lintは既存の警告1件。更新後のブラウザ操作確認はローカル接続エラーで未実施。
- 本番反映の対象は `saveSalesQuotePricing` とFirebase Hosting。反映後は対象RFQを開き、F-01356の購入金額4,200円、販売単価5,300円（送料0円、マージン1.2）と「仕入先回答」の表示を確認する。

## v1.0.11 販売見積明細の取り込みと不足項目の案内（2026-11-27・ユーザー確認待ち）

- 旧版で有効なRFQ品目25件を一括で取り込むと、Firestore Security Rulesの参照上限で `PERMISSION_DENIED` になることをエミュレーターで再現した。
- 取込・再取込・確定・編集再開を新しい `changeSalesQuoteTranslation` に移した。サーバーでRFQの最新版と見積の編集状態を確認し、最大100明細を単一トランザクションで処理する。既存の保存版とFirestore Security Rulesを維持する。
- 入力不足は明細番号・品番と修正欄を表示する。英訳がない行は取り込んだ後に出力文を手入力するか、RFQを翻訳して再取込できる。freeeの認可案内は転記に向けた操作として表示する。
- 公開対象は `changeSalesQuoteTranslation` とFirebase Hosting。確認時は対象RFQ詳細を再読み込みし、「RFQ品目を販売見積へ取り込む」を押して結果や修正案内を確認する。

## 仕入先見積PDFの回転補正（2026-11-26・実PDF確認済み）

- 元の暗号化PDFで、ページ回転が90度のため表示上の行・列とPDF内部の座標が入れ替わり、既存版では仕切単価の抽出が0件となることを再現した。
- PDF.jsが返す各ページの回転を適用してから、見出し・品番・仕切単価を照合する。元PDFの全12行で品番・仕切単価が一致した。先頭の F-01356 は4,200円、末尾の VC004GZ は59,040円。取込確認画面での保存は利用者が行う。
- 90度・180度・270度の回転と重複行の順序を回帰テストに追加。従来の数量・合計欄付き形式を含め、単体265件成功。

## 仕入先見積PDFの3価格列への対応（2026-11-26・ユーザー確認待ち）

- 添付画像と同じ12行のテキスト付きPDFを作成し、旧処理で抽出0件を再現した。品名の後に金額・数量が6列ある前提により、品番照合の前に全行が除外されていた。
- 「品番・品名・定価・参考売価・仕切単価」の表について、PDF.jsの文字位置から仕切単価を取得する。検証用PDFの12行すべてで画像の単価と一致し、RFQ画像にある7品番の照合も単体テストで確認した。
- 型チェック・ビルド成功、lintは既存警告1件、単体262件成功。元PDFでの操作は未確認。本番未反映。既存機能の不具合修正として管理シート更新不要。

## 仕入先PDF取込後の一覧表示・見積取得済み状態（2026-11-06・実装済み／ユーザー確認待ち）
- ユーザーから前回の抽出修正に「ありがとういい感じです」と確認を受領。追加指示として、取込後の品目表示と見積取得済み状態への更新を実装した。
- 添付画面では品目検索欄にメールアドレスが入り、品目が検索条件で非表示になっていた。RfqItemsSection.tsxでPDF反映成功時に検索条件を解除し、検索欄をtype=search・専用name・autocomplete=offに変更。PDFパスワード欄も専用name・autocomplete=new-passwordでログイン情報の自動入力を抑制する。失敗・キャンセル時は検索条件を保持する。
- rfqItemRepository.tsで対象を再読込し、回答単価と状態quoted（見積取得済み）を同じトランザクションで保存。未選択品目・既存フィールドを保持し、発注済み／入荷済みの状態は戻さない。削除済み・キャンセル・存在しない品目が含まれる場合は全件の保存を止める。
- 自動確認: typecheck・lint・production build成功。単体259件、既存Rulesと実リポジトリのFirestore Emulator結合6件成功。初回sandboxのローカルソケット制約は許可済み再実行で解消。既存tmp内lint警告1件・Zod注釈・bundleサイズ警告のみ。
- 実コンポーネントと架空データ・抽出／保存モックのブラウザで、検索不一致からの取込成功後の検索解除・6品目表示・見積取得済み表示、失敗時のエラー／ダイアログ保持、失敗・キャンセル時の検索保持を確認。画像: tmp/pdf-import-preview/import-success.png。本番データ・実PDF・実APIへの書込みは行っていない。
- 詳細・操作手順: docs/SUPPLIER_QUOTE_PDF_IMPORT.md。本番デプロイ・コミット未実施。Functions・Rules変更なし、製品版反映はHostingのみ。管理シート更新不要。次の作業は修正版を反映後、ユーザーが同じPDFを再取込し、表示・状態・再読込後の保持を確認すること。

## 仕入先見積PDF取込の要件変更（2026-11-06・ユーザー確認OK／追加修正は上記）
- ユーザー指示により、PDF内で品番が重複した場合は上側の行の仕切単価を表示し、数量の後に備考があっても抽出する要件へ変更。
- 上側と下側の単価が異なる場合も上側を優先。RFQ側に同一品番が複数ある場合は各品目を確認対象とする。既存の確認・選択後の保存操作は維持する。
- 実装: supplierQuotePdfParser.tsで数量後の備考を許容し、共通照合関数で同一品番の最初のPDF行を優先。SupplierQuotePdfImportDialog.tsxで表示と初期選択に同じ照合を使用し、重複品番の除外案内を修正した。
- 自動確認: typecheck・lint・production build成功。単体246件（PDF抽出・照合10件を含む）成功。画像の6行を転記した再現、重複品番の異なる単価・正規化・ページ順、数字入り備考、備考なし・CRLF・表外行・不正単価を確認。既存のtmp内lint警告1件、Zod注釈・bundleサイズ警告のみ。
- 詳細・受入条件・操作手順: docs/SUPPLIER_QUOTE_PDF_IMPORT.md。元PDFを使ったブラウザ確認・本番反映・業務データ変更は未実施。Functions・Rules変更なし、製品版反映はHostingのみ。管理シート更新不要。次の作業はユーザーによる実PDFの6品目確認。

## 納品場所機能の受入・既存機能回帰確認（2026-10-15・完了）
- ユーザーからfreeeへの納品場所書込を確認したとの報告と、「既存機能が問題なければclose」の指示を受領。変更差分・自動テスト・本番画面の読み取り確認を行い、確認範囲に未解決の不具合がないため本機能を完了としてクローズした。
- 自動確認: 単体238件、Functions41件、Firestore結合・権限178件（既存171件＋実RFQリポジトリの回帰7件）、Storage権限2件、計459件成功。typecheck・lint・production build・Functions build成功。既存のtmp内lint警告1件、Zod注釈／bundleサイズ警告のみ。初回のエミュレーターポート制限、追加テスト準備データの更新日時不足、Storageのdemoプロジェクト不一致はテスト環境／準備を修正して再実行成功した。
- 本番で顧客検索、顧客・仕入先・商品・納品場所一覧、RFQ一覧の進捗・検索／該当なし表示、RFQ編集、品目一覧、旧見積保存版1の表示を確認。表取込は架空2行を用い、納品場所の有無にかかわらず品番・数量2件を保持し、場所を別候補にするプレビューまで確認してキャンセルした。業務データは書き換えていない。
- 本番の保存版10は同一freee見積書IDで転記済み、納品場所一致・明細金額一致・見積書リンク表示・再送ボタン非表示を確認。2026-10-15 16:46:21 JSTのユーザー操作による更新成功を履歴で確認した。AIによるfreeeの追加登録／更新は実行していない。
- 回帰点検中に、RFQ詳細の受信日9/17が編集で9/16になる既存不具合を発見。納品場所追加前からのUTC文字列変換を、既存品目と同じlocalDateInputへ変更し、受信日・見積期限・希望納期・新規初期日付をローカル暦日で表示するよう修正。RFQを作成・再取得・同じ日付で更新して3日付のTimestampが変わらないことをローカルDBで検証。本番でも編集値2026-09-17を確認し保存せずキャンセル。保存済み日付の一括変更や移行は行っていない。
- 日付修正はHostingのみ反映。公開/assets/index-B8LlERXX.jsと最終検証ビルドのSHA-256一致、公開Rules一致を確認。追加のFunctions更新・課金API・定期処理はなし。OCR／翻訳／楽天・freee送信の回帰は既存モックを用い、実課金APIや本番書込を追加実行していない。実ファイルによる課金OCR・全帳票の実出力は今回追加未実施。
- 主な追加: src/features/rfqs/RfqForm.tsx、tests/firestore/rfqRepository.integration.test.ts。RFQ採番・旧フィールド欠落・日付・無効候補保持・正規化名再利用・競合拒否・明示クリア・失敗時の原子性・未認証拒否を実リポジトリとRulesで確認。画像: tmp/delivery-location-preview/regression-rfq-date.png・regression-sent.png。
- 管理シートIEP-P3-010を完了／Codex確認OK／ユーザー確認OKへ更新済み。全20セルの値と既存書式・入力規則の保持を再取得で照合し、Google Sheetsの完了表示も確認した。ユーザー確認OKは納品場所の実freee反映と本指示に基づき、他機能の本番書込確認までユーザーが行ったとは記録しない。追加修正は未コミット。次の機能へは進まず、新しい指示を待つ。

## freee改訂時の納品場所反映・再試行表示・見積書リンク（2026-10-15・完了／ユーザー実転記確認済み）
- ユーザーの動作確認報告を受け、本番の対象案件を読み取り調査。RFQと保存版9／10には選択した納品場所が保存済みだったが、freee側の納品場所だけが前回転記時の空欄から変わっており、既存の手修正保護によりPUT前に停止していた。前回成功は版8で、今回の更新成功・重複更新は記録されていない。
- 確認画面で明示した納品場所だけを上書き対象として扱う。GETした内容の納品場所を前回記録値に戻してハッシュを照合し、他の項目が一致する場合のみ同一IDのPUTを許可する。旧データで前回場所が未記録の場合は空値だけを照合候補とし、推測や保護全体の解除はしない。新しい転記結果には応答の納品場所も保持する。新規登録は従来のPOST /iv/quotationsを維持する。
- 改訂編集中・反映失敗中でも前回のfreee見積書リンクを表示。保存とfreee反映を区別する案内、送信ボタン付近の失敗理由、再試行ボタン名、確認画面の納品場所上書き案内を追加。成功後は再試行を表示しない。
- 本番画面確認で、EC候補が未選択の行を再表示すると、保存済み購入金額10000・販売単価12500が入力欄で空にされて再試行を妨げる既存不具合も確認。EC選択がない場合は保存済み／手入力の購入金額と販売単価を保持し、選択した候補がある場合のみ自動転記・再計算するよう修正。本番の保存データは変更しない。
- 自動確認: typecheck・lint・build・Functions build成功。単体238件、Functions41件、Firestore Emulator結合・権限171件成功。既存の注釈／bundleサイズ警告とtmp内lint警告1件のみ。旧形式の失敗版の再試行、同一IDへのPUT1回、成功後の再操作で送信なし、他項目変更の保護と再表示時の価格保持を回帰確認。架空データの実画面でも前回リンク・納品場所付き確認・成功後のボタン非表示を確認。
- 対象freee見積をGETし、修正版の照合と送信組立をメモリ内で模擬して成功。本番業務データの修復・実freeeへのPOST／PUTは実行していない。Rules・課金API・呼出回数・定期処理の追加変更なし。機能追加部分のユーザーcommitは3180fc5、今回の追加修正は未コミット。
- 本番反映済み: Hosting、startSalesQuoteRevision・sendFreeeQuotation・reconcileFreeeQuotation。対象案件を再読み込みし、版10の納品場所、購入金額10000・販売単価12500の保持、再試行ボタンの有効化、前回リンクの表示を確認。確認画面に選択場所と同じfreee見積書IDが表示されるところまで検証し、実送信せずキャンセルした。公開/assets/index-DhQOy1fT.jsのSHA-256と最終ローカルビルドが一致、公開Rulesも一致。「freeeへの再試行内容を確認」からの実更新・帳票はユーザー再確認待ち。画像: tmp/delivery-location-preview/production-retry-fixed.png・production-confirmation-fixed.png。
- 本番関数確認（2026-10-15 16:30 JST）: 3関数ACTIVE・新revision100%配信・未認証401。送信と照合関数の設定・Secret参照は反映前後で一致。改訂開始関数の最大台数のみCLI反映により未指定から20台へ設定され、全3関数の最小0台・256MiB／1CPU・同時処理80・60秒・実行アカウント・Ingress・Secret参照は維持。関数総数14件、対象外11関数の更新日時は不変。記録: tmp/delivery-location-preview/fix-verified-comparison.json。
- 管理シートのIEP-P3-010はユーザー確認待ちを維持し、初回ユーザー確認NG・修正内容・再確認手順・テスト結果と実送信未実施を記録。全セルの値と既存書式・入力規則の保持を再取得で照合し、Google Sheetsの表示も確認した。

## 納品場所マスタ・RFQ選択・freee転記（2026-10-15・完了／本番反映済み）
- ユーザー指示により、Phase 3のRFQ・販売見積へ納品場所を追加。RFQ詳細にプルダウン兼手入力欄と独立した保存操作を設け、RFQ登録・編集でも入力可能。手入力の新規場所はマスタとRFQに同一トランザクションで保存し、正規化名のハッシュIDで同時登録の重複を防ぐ。
- 納品場所マスタ画面で一覧・検索・登録・無効化・再有効化に対応。場所の名称・作成情報と過去RFQ・見積Snapshotは保持し、物理削除は禁止。既存RFQのフィールド未設定を許容し、一括移行は不要。
- 既存の表貼付／CSV・Excel、PDF、画像・PDF OCR取込で明示された納品場所を抽出。既存マスタ一意一致は自動選択、未登録は新規候補、複数は利用者選択とし、「納品場所を保存」で確定する。品目取込とは独立した保存。OCR表復元で表外ヘッダーが欠落する経路も補修し、場所を品目へ誤取込しない。
- 販売見積の保存版・プレビュー・履歴へ納品場所IDと名称を保持し、新規freee連携は既存のPOST /iv/quotationsのdelivery_locationへ設定。既存の改訂時GET照合＋PUTも選択場所を反映する。RFQ／マスタのサーバー再照合・RFQ変更後の再保存必須・応答の場所一致確認を追加し、重複転記防止・過去版保持・結果不明ロックを維持する。
- 自動確認: typecheck・lint・production build・Functions build成功。単体223件、Functions41件、Firestore Emulator結合・権限170件成功。架空データ・通信モックの実コンポーネントで選択／手入力／候補照合／無効化／見積保存／転記確認・モックPOSTを確認。sandboxの一時ファイルrename制約は許可済み再実行で解消。既存lint警告1件とbuild警告は継続。
- 2026-10-15、ユーザーのFirebase CLI再認証後の「すすめてください」を受け、Hosting、Firestore Rules、saveSalesQuotePricing・sendFreeeQuotation・reconcileFreeeQuotation・extractVisionOcrTextを本番反映済み。結果照合にも場所の一致確認を適用するため、既存の照合関数を追加対象とした。初回sandboxのnpmレジストリDNSエラーは許可済み再試行で解消。実OCR・実freee登録・帳票確認・Gitコミットは未実施。仕様・手順はdocs/DELIVERY_LOCATIONS.md。
- 本番読み取り確認（2026-10-15 15:51 JST）: 対象4関数ACTIVE・各新revisionへ100%配信・未認証401。反映前後のメモリ256MiB・1CPU・最小0台・最大台数・同時処理数・実行時間・実行アカウント・Ingress・Secret参照が一致。関数総数14件のまま、対象外10関数の更新日時に変更なし。公開ページHTTP200、配信中/assets/index-ByVLSrOj.jsのSHA-256と検証済みローカルビルド一致、Firestore公開Rulesも一致。公開先: https://ieppurchase.web.app 。値を含まない確認記録: tmp/delivery-location-preview/verified-functions-before.json・verified-functions-after.json・verified-comparison.json・verified-hosting-rules-after.json。
- 認証済みブラウザで本番の納品場所マスタ（未登録の空表示）、既存RFQ一覧の進捗表示、既存RFQ詳細の納品場所入力欄・品目を読み取り確認した。本番業務データの作成・更新や実freee送信はしていない。確認画像: tmp/delivery-location-preview/production-rfq.png。ユーザーによる保存・取込・実帳票確認は未確認。
- 既存機能・費用を追加監査。変更38ファイル中、生成JS6件・テスト5件・資料2件を含む。既存データの一括移行・削除、新しい課金API・AI判断・定期処理・自動OCR・自動freee送信は追加なし。納品場所は既存のOCR抽出文を再利用する文字列処理で、外部API呼出回数は増やしていない。増分はFirestoreの候補読取・保存時照合・場所文字列の保存等。想定規模では大幅な費用増を招く構造ではないとの設計上の判断であり、実費はプロジェクト全体の利用量・無料枠等による。新しいSecret・Index・認証権限は不要。
- 管理シート「開発管理」A47:T47へIEP-P3-010を追加し、ユーザー確認待ち／Codex確認OK／ユーザー未確認へ更新済み。再取得で全20セルと既存書式・入力規則の保持を照合し、Google Sheetsの表示も確認。ユーザーOK後に完了記録し、次の機能はユーザー指示に従う。

## devで販売見積を再保存してもfreee登録ボタンが無効になる不具合（2026-10-14・完了／ユーザー転記確認OK）
- ユーザー画像とコードを確認。devもEmulator明示指定がなければ本番Functionsへ接続する。新画面だけが先に起動され、未反映のsaveSalesQuotePricingが旧識別メモを返すため、前回追加した旧メモの未保存判定が常にtrueとなり、版だけが増えて転記確認に進めなくなっていた。
- 社内メモの形式を見積内容のdirty判定から外した。旧形式でも内容・取引先・明細が保存済みなら転記確認を許可し、確認画面に実際の旧メモを表示する。メモ更新だけの再保存は任意とし、保存応答が旧形式なら以後の同一内容再保存を無効にして未反映の案内を表示する。実際の入力変更・編集中・未保存・競合・送信中／結果不明の制限は維持する。
- 主な変更: src/features/salesQuotes/FreeeQuotationSection.tsx、docs/FREEE_QUOTATION_MEMO.md。前回の社内メモ生成／照合Functions変更と過去の保存履歴は保持。実装・検証時に本番データ変更・実freee送信は実施していない。2026-10-14に社内メモのFunctions反映と併せてHostingへ反映済み（次項）。
- 自動確認: typecheck・lint・フロントproduction build成功。販売見積関連単体46件成功。実コンポーネントをローカルブラウザと架空データ・通信モックで確認し、旧サーバーで1回保存後に登録確認有効／同一内容再保存無効、備考変更時は保存まで転記拒否、再保存後の確認・モック新規転記成功、新サーバーで新メモ保存・同一IDモック更新成功を確認。初回sandboxの一時ファイルrename／ブラウザのローカル接続制約は許可済み再実行で解消。既存lint警告1件とbuild警告は継続。
- 架空データの確認画像: tmp/freee-memo-preview/legacy-confirmation.png・new-confirmation.png。Functions／Rulesはこの追加修正では変更しておらず、前回のFunctions build・Firestore結合33件成功を維持。管理シート更新不要（既存機能の不具合修正として記録）。コミット未実施。
- ユーザー確認（2026-10-14）: 「freeeには送れました」と転記成功の確認を受領（原文の「遅れました」は文脈と添付画像から転記成功と解釈）。登録ボタンの不具合は完了として記録。添付freee画面では旧識別メモv7のため、案件リンク・案件番号の本番適用は次項で継続する。

## freee見積の社内メモへ案件リンク・案件番号を記載（2026-10-14・完了／ユーザー確認OK・本番反映済み）
- ユーザー要望により、今後の販売見積保存でfreeeの社内メモを「案件リンク：https://ieppurchase.web.app/rfqs/{rfqId}?freeeExportRevision={保存版}」「案件番号：{rfqNumber}」の2行にする。案件番号はサーバー側でRFQから取得し、顧客向け備考とは分ける。
- URLの保存版パラメータで転記を識別し、同じ明細・金額の改訂でも通信断後に旧版を誤照合しない。照合は保存したpayload.memo全体で行い、従来のIEPpurchase識別メモも引き続き照合できる。上書き前の旧メモ照合・手修正保護は維持。
- 保存済み内容・転記確認・保存履歴に実際の社内メモを表示。旧形式の下書き／登録拒否は変更入力なしでも任意で再保存でき、更新済みFunctionsなら新しい保存版で新形式にする。未反映Functionsが旧形式を返しても転記確認を妨げない（上記追加修正）。過去保存版・転記済み・送信中・結果不明のデータは自動変更しない。
- 自動確認: typecheck・lint・フロントproduction build・Functions build成功。販売見積関連単体46件、Firestore Emulator結合33件成功。新メモの生成・案件番号のクライアント偽造無視・旧版保持・旧形式照合・同一内容改訂の旧メモ照合拒否・GET/PUT保護を確認。初回のsandbox一時ファイルrename／Emulatorローカル接続制約は許可済み再実行で解消。既存lint警告1件、依存注釈・bundleサイズ警告は継続。
- 公式freee請求書OpenAPIでmemoが社内メモの文字列フィールドであること、公式ヘルプで帳票へ出力されないことを確認。実装時のAIによるfreeeタブ読み取り接続はタイムアウトし、AIによる実freeeへの登録・更新と本番業務データ変更は実行していない。リンク操作の実機確認は下記ユーザー結果として記録。
- ユーザーが旧識別メモv7のfreee画面を提示し改善を依頼。旧形式で送信済みの見積から新メモへの改訂を同一IDにGET＋PUTし、旧保存版を保持する追加結合テストが成功（結合34件）。今後の保存で社内メモへ2行を設定するため、saveSalesQuotePricing・reconcileFreeeQuotationとHostingを2026-10-14に反映済み。初回sandboxのHosting設定取得エラーは許可済み再実行で解消。Rules・認証・Secret・その他Functionsは変更していない。
- 本番読み取り確認（2026-10-14 16:46 JST）: saveSalesQuotePricingはsavesalesquotepricing-00009-rep、reconcileFreeeQuotationはreconcilefreeequotation-00005-suvでACTIVE・新revisionへ100%配信・固定Secret bindingなし・未認証Callable401。公開ページHTTP200、配信中/assets/index-BkpeCPbX.jsと検証済みローカルビルドのSHA-256一致、公開Firestore RulesとローカルRules一致を確認。公開先: https://ieppurchase.web.app 。値を含まない記録: tmp/freee-memo-preview/before-functions.json・verified-functions.json・verified-hosting-rules.json。
- 主な変更: functions/src/salesQuoteModel.ts・freeeQuotation.ts（生成済みlibを含む）、src/features/salesQuotes/FreeeQuotationSection.tsx、関連単体／結合テスト。仕様・確認手順: docs/FREEE_QUOTATION_MEMO.md。管理シート更新不要（既存機能の改善として本記録へ追記）。コミット未実施。
- ユーザー確認（2026-10-14）: 「転記されることまで確認しました」と確認OKを受領。freee上ではURLをクリックできず、URLをブラウザへコピーすると対象RFQへ移動できることを確認済み。ユーザーから「リンク埋め込みができないか最後にチェックし、無理ならclose」の指示を受領。
- 最終仕様確認（2026-10-14）: freee請求書の公式OpenAPIのQuotationRequest.memoはtype:string・1〜2000文字・社内メモとして定義され、リンク属性／HTML／Markdown形式の指定がない。公式社内メモヘルプもテキストエリアへの記入・保存を説明し、リンク埋め込み手順はない。対応不可を明言した公式記載まではないが、現行の公式仕様でクリック可能な埋め込みを実装する方法を確認できなかったため、ユーザーが承認した代替運用（URL・案件番号の文字列転記、URLコピーによる案件移動）を完成形として本件をクローズした。資料: https://github.com/freee/freee-api-schema/blob/master/iv/open-api-3/api-schema.yml#L8947 、https://support.freee.co.jp/hc/ja/articles/43630340840089 。
- 最終確認では資料のみ更新し、コード・本番帳票・配信内容は変更していない。自動確認の再実行は不要（前回のtypecheck・lint・build・単体46件・結合34件成功を維持）。管理シート更新不要。本件は完了。次の機能はユーザーの指示に従う。

## 販売見積の改訂・freee上書き更新（2026-10-14・完了／ユーザー確認OK・本番反映済み）
- ユーザーが1案を採用。同じ案件番号で明細・価格を引き継いで改訂し、新しい保存版を作る。旧保存版・転記結果・IDは保持する。保存済みの下書き／登録拒否も明細を編集可能にした。
- 前回見積の顧客提示有無を選択必須とする。未提示なら元のfreee見積書IDへPUTで上書き（POSTなし）、提示済みなら旧見積を残してPOSTで新規作成。保存・最終確認でも方式と対象IDを表示する。手動採番の新規改訂は新しい番号を入力する。
- サーバーの改訂開始トランザクションとediting許可で、旧送信プレビュー・未再保存明細の転記・許可偽造・送信中／結果不明の編集を拒否する。上書き前GETで前回内容・ID・事業所・社内メモを照合し、手修正・送付済み・取消済み・404・取得失敗時はPUTを行わない。更新拒否時にPOSTへ切り替えない。テンプレート・宛先・担当者等を保持し、PUT結果不明は元IDと新版メモで照合する。
- 自動確認: typecheck・lint・フロントproduction build・Functions build成功。フロント単体212件、Functions単体40件、Firestore Emulator157件成功。取引先保持の最終追加後に販売見積結合31件も成功。ブラウザで実コンポーネント・架空データ・通信モックによる未提示の同一ID更新、提示済みの別ID新規作成、選択必須、明細修正／再確定／再保存、価格・備考の引き継ぎ、旧版表示を確認。既存lint警告1件とbuild警告は継続。
- 主な変更: 販売見積の翻訳確認／freee転記画面とrepository、functions/src/freeeQuotation.ts・freeeQuotationTransport.ts・index.ts（生成済みlibを含む）、firestore.rules、RFQ進捗購読、関連単体／結合テスト。先のマージン計算式変更を含む未コミット変更は保持。
- ユーザーが改訂機能と先の販売単価計算式変更をまとめて本番反映することを明示承認。startSalesQuoteRevision作成、saveSalesQuotePricing・sendFreeeQuotation・reconcileFreeeQuotation更新、Firestore Rules・Hostingの本番反映に成功。公開先: https://ieppurchase.web.app 。初回のsandbox内認証／DNS／メタデータ接続エラーは承認済み再実行で解消し、ユーザー再認証は不要だった。
- 本番読み取り確認（2026-10-14 15:27 JST）: 対象4関数ACTIVE・各新revisionへ100%配信・固定Secret bindingなし・未認証Callable401。公開ページHTTP200、配信中/assets/index-CkFA9aX4.jsとローカル検証ビルドのSHA-256一致、Firestore公開RulesとローカルRulesの内容一致を確認。秘密値の取得、実freee更新／新規登録、本番業務DB更新は行っていない。Gitコミットは未実施。実アプリの更新権限と実帳票はユーザー操作で確認する。詳細・手順: docs/SALES_QUOTE_REVISIONS.md。値を含まない確認記録: tmp/sales-quote-revision-preview/verified-functions.json・verified-hosting-rules.json。
- ユーザー確認（2026-10-14）: 本番反映後の案内に対し「OKいいかんじです！」を受領し、今回の改訂機能を完了とした。ユーザーの確認OKとして記録し、AIによる実freee更新や個別の確認項目すべての実機検証とは区別する。
- 管理シート更新不要（既存販売見積機能の改善として本記録へ追記）。本件はクローズ。次の機能はユーザーの指示に従う。

## 販売単価のマージン計算式変更（2026-10-14・完了／ユーザー確認OK・本番反映済み）
- ユーザー指示により、販売単価を（購入金額＋送料）×マージンから（購入金額＋送料）÷（2−マージン）へ変更。画面と保存時のサーバー検証で同じ関数を利用する。送料空欄は0円、100円単位の四捨五入、税区分・税率別の消費税計算は維持。
- マージンは0より大きく2未満・小数3桁以内に制限し、ゼロ除算と負の分母を拒否する。分母は整数の千分率で計算し、1.9等で浮動小数点の減算が四捨五入の境界をずらす問題を防ぐ。販売単価10億円の既存上限も維持。
- 保存済みの下書き／登録拒否の編集内容は読込み時に新式で再計算し、利用者の保存操作で新しい版を作成する。購入金額のない従来の手入力単価、送信済み／送信中／結果不明の保存版、過去の履歴は書き換えない。
- 自動確認: typecheck・lint・フロントproduction build・Functions build成功。販売見積関連単体42件、Firestore Emulator販売見積結合23件成功。画像の購入金額1997／31999／2588円、送料空欄・マージン1.2では販売単価2500／40000／3200円となる。ゼロ除算・旧式単価の保存拒否・税計算・旧版保持も確認。初回のテスト一時ファイルrename制約／Emulatorのローカル接続制約は許可済み再実行で解消。lintの既存tmp警告1件とbuildの既存依存注釈・bundleサイズ警告は継続。
- 主な変更: functions/src/salesQuoteModel.ts（および生成済みlib）、src/features/salesQuotes/FreeeQuotationSection.tsx、salesQuoteSettingsEqual.ts、販売見積単体・結合テスト。実装時点ではデプロイ未実施だったが、2026-10-14のユーザー明示承認により改訂機能とまとめてsaveSalesQuotePricingとHostingを本番反映済み。配信ビルドとローカル検証版の一致を確認。本番業務データ更新・freeeへの実送信は行っていない。
- ユーザー確認（2026-10-14）: 改訂機能と計算式変更をまとめて本番反映した後、「OKいいかんじです！」を受領し、今回の変更を完了とした。個別の金額例の実機確認はAIでは実施していない。
- 管理シート更新不要（既存の販売見積計算式の修正として本記録へ追記）。コミット未実施。本件はクローズ。次の機能はユーザーの指示に従う。

## 開発運用：Secret Manager集約（2026-10-14・完了／ユーザー確認OK）
- ユーザーの「2でお願い、既存には影響がないように」に対応。freeeのClient ID/SecretをFREEE_APP_CREDENTIALS、楽天のApplication ID/Access KeyをRAKUTEN_CREDENTIALSのJSONへ集約。稼働中の固定版からメモリ内でコピーし、本番の新しい固定版との値一致を確認。キーの再発行・認可URL・楽天の許可サイト・業務データ・画面・外部登録処理は変更していない。
- freeeトークン利用5関数の固定Secret bindingを空一覧で明示解除。FirestoreのintegrationSecrets/freeeOAuthTokensには秘密値を含まないcurrentVersionとserver timestampのみを保存し、Secret Managerの数値版を参照する。API応答のproject番号を正規化、transactionで版番号の後戻りを防止し、破棄と読取りの競合時は最新の管理情報を再取得して再試行する。
- 新版保存→数値版読み返し一致→管理情報更新の後だけ旧版を整理する処理を追加。移行中は自動整理FREEE_OAUTH_PRUNE_OLD_VERSIONSをfalseに保ち、ユーザー承認後にtrueへ変更してfreeeOAuthCallbackを本番再反映済み。tokenおよび旧4種類のラベルをFirebase CLIの自動prune対象から外し、移行中の旧版破棄を防止。Secret単位のaccessor／version manager権限を維持・設定。
- 自動確認: typecheck・lint・フロントproduction build・Functions build成功。フロント198件、Functions40件、Firestore Emulator146件成功。新規のJSONパーサー・数値版・同時更新・秘密値非露出・一般ユーザーの管理情報読書拒否・空binding manifestを検証。sandboxの一時ファイルrename／ローカル接続制約は許可済み再実行で解消。既存lint警告1件とbuildの依存注釈・bundleサイズ警告は継続。
- 対象8関数を本番更新済み。初回の新boolean設定未指定をfalse明示で修正。設定の省略では旧bindingが残ることを本番確認で検出し、空一覧を明示して5関数を再反映。Cloud Functions第1/第2世代の参照とCloud Runの実配信revisionを照合し、対象8関数がACTIVE・新revisionへ100%配信・旧bindingなしを確認。
- 本番確認: 楽天の実検索で20件取得、未認証Callable401・state無しOAuth callback400を確認。freeeトークン18は移行前から期限切れのため、実再認可とfreee見積登録は未実施。実行service accountへのなり代わり検証は403のため未実施（権限を拡張せず、Secret単位accessorを設定して維持）。
- 2026-10-14にユーザーが「旧27件の破棄と今後の自動整理を承認する」と明示承認。本番の全Functions参照・対象の実配信revision・保持6版がENABLEDであること・currentVersionを再確認し、承認済み旧27版を破棄済み。33保管版から、新しい静的2版＋トークン18＋翻訳/OCR3版＝6版へ削減。旧名のSecretと破棄版のメタデータは残すが、有効／無効の保管版は0でありその旧版の保管課金は停止。
- 最終本番確認（2026-10-14）: 保管6版、対象8関数ACTIVE／新revision100%配信、旧bindingなし、元のキーのコピー一致を示すimmutable版の確認記録、tokenのaccessor／version manager権限、自動整理trueを確認。楽天実検索20件・Callable401・OAuth callback400も再確認。実freee再認可・実行service accountへのなり代わり（403）は未実施を維持。
- ユーザー確認（2026-10-14）: 「freeeと楽天は動作することを確認しました。」と動作確認OKを受領。続いて秘密値を取得しない本番メタデータ監査で、freeeのcurrentVersionが19へ進み、トークン19だけがENABLED、旧18を含む旧トークン版が整理済み、総保管版が6件、自動整理true、旧静的4種類の有効／無効版が0件を確認。実再認可後の版更新・自動整理を本番で確認できた。なり代わりによる検証（403）とfreee見積の実登録は引き続き未実施で、ユーザーの連携動作確認と区別する。監査結果: tmp/secret-credentials-migration/user-confirmation-audit.json。
- 破棄版を参照する旧Cloud Run revisionへ直接切戻しはできない。集約Secretから旧名を再作成して旧ソースを再deployする復旧手順はdocs/SECRET_MANAGER.md。値を含まない承認対象一覧はtmp/secret-credentials-migration/approved-cleanup-plan.json、実行結果はfinalized.json、最終確認はverified.json／smoke.jsonへ記録。
- 通常保管6版でも再認可の安全な追加・整理中は一時7版以上となる。既発生料金・月1万回を超える読取り・別サービス費用は別扱いで、完全0円は保証しない。管理シート更新不要（運用費用の改善）。コミット未実施。既存のdevバージョン関連未コミット変更は保持。
- 主な変更: functions/src/freee.ts、freeeQuotation.ts、rakuten.ts、secretCredentials.ts、oauthTokenStore.ts、freeeTokenMetadata.ts、scripts/migrateSecretCredentials.cjs。移行・復旧手順: docs/SECRET_MANAGER.md。値を含まない本番確認結果・破棄一覧: tmp/secret-credentials-migration/。
- 次の作業: 今回のSecret Manager費用改善は完了。次の機能はユーザーの指示に従う。

## 開発運用：dev起動時の開発版表示（2026-10-14・ユーザー確認待ち）
- ユーザーがビルド後のv1.0.1表示を確認。変更のないタグ付きコミットではdev起動時にも正式番号のみとなる従来仕様に対し、開発サーバーでは常に「（開発版）」を表示するよう追加修正。
- Viteのcommandがserveの場合に開発版指定を渡す。変更のないタグ付きコードはdevで`v1.0.1（開発版）`、buildで`v1.0.1`。変更・タグ以降の更新・Git取得不能の既存表示は維持。
- 自動確認: typecheck・lint・production build成功。関連テスト8件成功（cleanタグのdev/build表示差とdirty時の表示を含む）。初回sandbox一時ファイルrenameのEPERMを再実行で解消。lintの既存tmp警告とbuildの既存依存注釈・bundleサイズ警告は継続。
- 開発サーバーの起動成功を確認。配信モジュールのHTTP取得はsandboxのソケット制約と再試行の応答待ちで確認未完了。実ログイン後の表示はユーザー確認待ち。
- 主な変更: vite.config.ts、scripts/gitVersion.ts、scripts/gitVersion.test.ts、docs/RELEASE.md。管理シート更新不要（開発運用の補助変更）。コミット・タグ作成・本番反映は実行していない。
- 次の作業: 起動中のdevを停止して`npm run dev`で再起動し、アカウント下に「（開発版）」が表示されることをユーザー確認する。

## 開発運用：Gitタグによるバージョン自動表示（2026-10-14・ユーザー確認OK／ビルド後表示確認済み）
- ユーザー指示により、ログイン後の共通アカウント欄でメールアドレスの下へバージョンを表示。Viteの起動・ビルド時にGitタグを文字列として埋め込み、ブラウザでGit/GitHubアクセスは行わない。
- `v1.0.0`形式の軽量タグ・注釈付きタグに対応。タグ付きコミットかつ変更なしの場合のみ正式番号を表示。タグ以降のコミット、未コミット・未追跡ファイルは開発版と区別。Git・タグ取得不能でも通常のdev/buildを利用可能。
- 既存の`npm run build`とHosting deployを維持。docs/RELEASE.mdへVS Codeコミット・同期後の4行、既存タグの保持、再ビルド、過去版取り出しの手順を追加。
- 自動確認: typecheck・lint・production build成功。フロントエンド既存190件＋実Gitリポジトリを使うバージョン判定7件＝197件成功。テスト初回はsandbox内の一時ファイルrenameでEPERMとなり、再実行で全件成功。lintは既存tmp/rfq-research/main.tsxのFast Refresh警告1件、buildは既存の依存ライブラリ注釈・大きいbundle警告あり。
- 生成JSへ`v1.0.0-dirty（開発版）`が埋め込まれ、未置換の`__APP_VERSION__`が残らないことを確認。Functions・Rules・データ変更なし。実ログイン後のブラウザ表示はユーザー確認待ち。
- 主な変更: scripts/gitVersion.ts、vite.config.ts、src/vite-env.d.ts、src/features/auth/AuthGate.tsx。READMEとローカル手順・進捗資料を更新。既存正式タスクへの紐付けがない開発運用の補助変更として管理シート更新不要。
- 次の作業: ユーザーがVS Codeで今回の変更をコミット・同期し、新タグ（例v1.0.1）を登録・push後にbuild／Hosting deploy。再読み込み後の正式番号表示を確認する。既存v1.0.0タグは付け替えない。

## RFQ品目編集の検索結果クリア・楽天再検索（2026-10-14・ユーザー確認待ち／本番反映済み）
- 品目編集（追加時も共通）のEC購入候補上部へ「検索結果をクリア」「楽天検索実行」を追加。クリアで全10枠のストア掲載商品名・URL・価格と購入予定チェックを空にする。変更は既存の保存操作で確定し、キャンセル時は保存済み候補を保持する。
- 「楽天検索実行」で入力中のメーカー名＋品番を既存のsearchRakutenItemsへ送信。既存の上位10件・品番照合・空き枠追加・価格昇順・検索後状態判定を共通利用する。検索語を手動変更する従来の検索ダイアログは「検索語を指定して検索」から利用可能。
- 検索中は入力・クリア・保存・閉じる操作と多重実行を抑止。通信失敗時は候補と状態を保持し、0件の場合も既存の検索後状態判定を適用する。
- 自動確認: typecheck・lint・production build成功、フロントエンド単体190件成功。初回テストはsandbox内の一時ファイルrename（EPERM）で開始不能、再実行で全件成功。
- ブラウザでテストデータ・検索/保存モックを使い、全10枠クリア、直接検索、検索中の操作制御、上位10件と品番照合、0円を含む価格昇順、候補保存、空候補保存、通信失敗時の保持、0件の状態、キャンセル時の保持、従来の検索ダイアログを確認。実楽天API・本番Firestoreへの書込みは未実施。
- 主な変更: src/features/rfqs/RfqItemDialog.tsx。Firestore Rules・Functionsの変更なし。Hostingを2026-10-14に本番反映済み。公開先: https://ieppurchase.web.app 。
- 2026-10-14初回のHostingデプロイはFirebase CLIの認証期限切れ（credentials are no longer valid）で失敗し、再認証を依頼。ユーザーのOKは実装・反映の承認として記録し、本番動作確認とは区別する。
- 2026-10-14再認証後: Hostingのアップロード・バージョン確定・リリース成功。公開ページHTTP 200、配信中の `/assets/index-BmB0-NV8.js` と検証済みローカルビルドのSHA-256一致を確認。実楽天検索・本番データ保存はユーザー動作確認待ち。
- Google Drive管理シートのIEP-P3-009へ追加実装・自動/ブラウザ確認結果・本番反映を追記し、ユーザー確認待ちを維持。書込み後の再取得で反映を確認。
- 次の作業: 本番を再読込し、品目編集でクリア→楽天検索実行→保存→再読込をユーザー確認する。動作確認OK後に完了記録する。

## IEP-P3-009 RFQ品目の楽天検索後状態（2026-10-13・ユーザー確認待ち／本番反映済み）
- 「表示中のEC対象を楽天で検索」で、上位10件から品番一致候補が見つかれば「候補掲載済」、一致候補が0件なら「検索結果無し」を品目へ保存する。重複URLだけの結果も候補ありとして扱い、既存候補は消さない。
- 購入予定候補が選択されていれば、従来どおり「見積取得済み」。再検索では見積取得済み・発注済み・入荷済みを戻さない。個別編集で楽天候補を反映する場合も同じ判定を利用する。
- 一致0件・候補重複時も状態保存を行う。入力不足・空き枠なしでの検索省略や通信・保存失敗は「検索結果無し」にせず、実行結果に区別して表示する。
- 保存トランザクションで最新の購入予定候補と状態を再取得し、検索中のメーカー・品番・EC対象の変更、取消・削除時は検索結果の反映を拒否する。
- 品目状態とFirestore Rulesへ `candidates_listed` / `no_search_results` を追加。RFQ案件の「見積取得済」はこれらの候補状態だけでは成立せず、従来どおり全有効品目の見積取得完了を必要とする。
- 自動確認: typecheck・lint・production build・Functions build成功。フロントエンド単体190件、Firestore Emulator140件成功。既存の一括登録上限50件と矛盾していたテストの期待値を修正。
- Hosting／Firestore Rulesを2026-10-13に本番反映済み。公開先: https://ieppurchase.web.app 。実楽天検索・購入予定候補選択後のユーザー確認待ち。
- 動作確認: RFQ詳細で一括楽天検索後の「候補掲載済」「検索結果無し」を確認し、品目編集で購入予定候補を選択・保存後に「見積取得済み」となること、再読込後も保持されることを確認する。
- 次の作業: IEP-P3-009のユーザー動作確認・完了記録。

## IEP-P3-008 RFQ一覧の見積進捗ステータス（2026-10-13・完了／ユーザー確認OK）
- RFQ一覧・詳細のステータスを「見積取得中」「見積取得済」「見積作成済」「完了」で表示し、表示名での一覧検索にも対応。
- 有効品目が1件以上あり、すべて見積取得済み（または発注・入荷済み）なら「見積取得済」。取消・アーカイブ済み品目は対象外とし、対象品目0件は「見積取得中」とする。
- `salesQuotes/{rfqId}/freeeExports/current.status == sent` の既存転記成功記録があれば、品目状態より優先して「見積作成済」。下書き・送信中・拒否・結果不明は転記完了としない。
- 案件編集で指定した「完了」を最優先とする。既存のキャンセル表示は維持し、保存済みRFQデータ・Rules・外部登録処理は変更しない。
- 品目とfreee転記状態を購読し、両方の初回取得完了まで「確認中…」、取得失敗時はエラーと再試行を表示する。終了案件は追加の進捗購読を行わない。
- 自動確認: typecheck・lint・production build・Functions build成功。フロントエンド単体166件（進捗判定・購読23件を含む）、OAuth診断2件成功。既存lintエラーの不要な正規表現エスケープを1文字修正。
- ユーザーのFirebase CLI再認証後、Hostingの本番反映成功。公開先: https://ieppurchase.web.app 。2026-10-13にユーザーから「ありがとう。いい感じです。」の確認OKを受領。
- 動作確認: RFQ一覧を再読込し、全品目見積済みなら「見積取得済」、既存のfreee転記成功案件なら「見積作成済」、案件編集で完了を指定した案件なら「完了」を確認する。先の状態が優先されることと表示名検索も確認する。
- 次の作業: ユーザー依頼のRFQ品目の楽天検索後状態表示（IEP-P3-009）。

## IEP-P6-004 画像・スキャン表のOCR品目候補化（2026-09-18・ユーザー確認待ち）
- Google Cloud VisionのDOCUMENT_TEXT_DETECTIONを利用し、10MB以下の画像とPDF先頭5ページから文字・平均信頼度を取得する。
- OCRダイアログの貼り付け枠へスクリーンショットをCtrl+Vで貼り付け、そのままOCR対象にできる。ファイル選択も従来どおり利用可能。
- Visionの単語座標を行ごとにまとめ、メーカー・製品名／詳細・品番・数量・単位の見出し位置から列境界を復元する。行番号列を除外し、単位列がない場合は「個」、品名中の英数字型番は品番候補として補完する。
- 中央寄せ見出しによってメーカー欄へ製品名が混入する事象を、複数データ行の大きな横方向の空白位置から列境界を補正する方式で修正。
- 製品名見出しが「製」「品」「名」など複数のOCR単語に分割されるケースを位置ベースの結合で処理する。製品名・数量の両列がない表を2列として誤復元しない。Functions build・16テスト、lint成功。実画像での改善はユーザー確認待ち。
- 最終調整用に、候補表へ「列をまとめて編集」を追加。選択行または全候補行に対し、メーカー・品番・品目説明・数量・単位をコピー、移動、または消去できる。移動では元の列を空欄にし、入力エラーとなった行は登録対象から外す。品目説明→品番の一括移動などを、保存前に行える。
- 罫線付き画像では画像処理で縦横の罫線を検出し、十分な格子を検出した場合は縦罫線を列境界として優先する。罫線なし画像、罫線が不完全な表、PDFは従来のVision文字座標・空白幅による推定へ自動フォールバックする。Functions build・17テスト成功。
- OCR抽出文から最大50件の品目候補を作成。メーカー名・品番・品目説明・数量・単位を修正し、選択行だけを既存の一括登録トランザクションで保存する。自動確定は行わない。
- ファイルは利用者が「OCRして候補を作成」を実行した時だけGoogle Cloud Visionへ送信し、この画面からファイル本体は保存しない。APIキーはGOOGLE_CLOUD_VISION_API_KEYとしてSecret Managerに保存。
- typecheck、lint、production build、フロントエンド単体140件、Functions 14件成功。extractVisionOcrTextとHostingを2026-09-18に本番反映済み。公開先: https://ieppurchase.web.app 。
- 動作確認手順: docs/IEP-P6-004.md。

## IEP-P3-006 RFQ品目の一括手入力（2026-09-18・完了／ユーザー確認OK）
- RFQ品目一覧へ「表からまとめて追加」を追加。メール本文などからタブ・パイプ・カンマ区切りの見出し付き表を貼り付け、メーカー名・品番・商品名／詳細・数量・単位・備考を判定する。
- 最大50件をプレビューし、各行を修正・選択して最終確認後に登録する。入力エラー行は選択不可とし、既存のRFQ品目入力制約を共通利用する。
- 選択品目は同一Firestoreトランザクションで連番を採番して一括保存し、途中登録を防止する。外部送信・ファイル取込・OCRは含めない。
- typecheck、lint、production build、フロントエンド単体132件、Firestore Emulator Rulesテスト成功。複数品目の連番採番を許可するRulesを2026-09-18に本番反映済み。公開画面での一括登録はユーザー確認待ち。
- ユーザー動作確認で、カンマ見出しと空白揃えの本文行では品番・数量が分割されないことを確認。見出しがカンマ（半角・全角）で、本文行が複数空白または全角空白で揃えられた形式を列数一致時だけ分割するよう補正し、Hostingを2026-09-18に再反映済み。typecheck・lint・production build・関連5テスト成功。ユーザー確認OKを受領。
- 動作確認手順: docs/IEP-P3-006.md。

## freee摘要へのメーカー名追加（2026-09-16・ユーザー確認待ち）
- freeeへ送信する明細摘要を「メーカー名＋品番＋確定出力文」へ変更。メーカー名が未登録の品目は従来どおり品番＋確定出力文とする。
- 入力中・保存済み送信内容のプレビュー、255文字上限の判定、送信ペイロードを同じ形式で統一。既に作成済みの保存版・freee見積書は変更しない。
- typecheck、lint、production build、フロントエンド単体123件、Firestore Rules／Functions結合136件成功。saveSalesQuotePricingとHostingを本番反映済み。公開先: https://ieppurchase.web.app 。

## 販売見積の原価・マージン自動計算（2026-09-16・ユーザー確認待ち）
- 販売見積明細へ購入金額、送料、マージンを追加。購入金額はRFQ品目の「購入予定候補」の価格を自動転記し、複数選択時は合計する。候補未選択時や補正が必要な場合は手入力できる。
- 送料は空欄、マージンは1.2を初期値とし、販売単価を（購入金額＋送料）×マージンで計算して10の位を四捨五入（100円単位）する。
- 原価項目は販売見積の内部保存版に保持するが、freee送信項目には追加しない。送信する販売単価は従来どおり1項目のみ。
- typecheck、lint、production build、フロントエンド単体123件、Firestore Rules／Functions結合136件成功。saveSalesQuotePricingとHostingを本番反映済み。公開先: https://ieppurchase.web.app 。

## 販売見積明細の再編集・再取り込み（2026-09-16・ユーザー確認待ち）
- 販売見積明細の取り込み後も「編集を再開」で見積用出力文を修正し、再確定できるように変更。
- 「RFQ品目を再取り込み」でRFQの最新の原文・英訳・数量を反映し、取消・アーカイブ済み品目を販売見積明細から除外する。手修正した出力文が上書きされるため実行前に確認を表示する。
- freee用の販売見積保存版が存在する場合は、保存済み内容との不整合を防ぐため再編集・再取り込みを拒否する。
- typecheck、lint、production build、フロントエンド単体121件、Firestore Rulesテスト136件成功。Firestore RulesとHostingを本番反映済み。公開先: https://ieppurchase.web.app 。

## 品目編集内の楽天検索（2026-09-16・ユーザー確認待ち）
- RFQ品目の追加・編集で、EC購入候補の上に「楽天で検索」を追加。メーカー名と品番を検索語として初期入力する。
- 楽天検索結果は先頭から最大10件を品番で照合し、ストア掲載商品名に一致したものだけを、既存候補を上書きせず空き枠数まで自動反映する。5枠に満たなくても10件の判定後に終了する。
- 品目一覧の検索欄直下に一括楽天検索を追加。表示中かつEC検索を選択した品目を順番に処理し、品番一致候補を保存する。途中失敗は他品目を継続し、結果件数を表示する。
- 各候補のURLから商品ページを別タブで開ける。候補ごとに複数選択可能な「購入予定候補」チェックを追加し、既存候補は未選択として互換を維持する。いずれかをチェックすると品目状態を「見積取得済み」として保存する。既存のEC購入候補画面では従来どおり検索結果を個別選択できる。
- typecheck、lint、production build、品番照合・候補追記・購入予定候補を含む関連単体テスト19件成功。Firestore RulesテストはJava未導入のため未実施。購入予定候補の真偽値を許可し、採用済み品目でも状態だけを変更可能にするFirestore Rulesを2026-09-16に本番反映済み。本番Hostingは未反映。
# CURRENT_STATUS.md

## RFQ品目のEC購入候補5枠（2026-09-16・ユーザー確認待ち）
- 品目編集に、ストア掲載商品名・URL・価格を保存できるEC購入候補の入力枠を5件追加。空欄枠は保存せず、使用する候補は3項目すべて必須。
- RFQ品目へ最大5件の候補を保存し、Firestore Rulesでも件数・各フィールド・URL・価格を検証する。
- typecheck、lint、単体テスト118件、最小化なしのproduction build成功。Firestore RulesとHostingを2026-09-16に本番反映済み。公開先: https://ieppurchase.web.app 。

## RFQ品目の調達対応先選択（2026-09-15・ユーザー確認待ち）
- RFQ品目の追加・編集に「仕入先見積依頼」「EC購入候補」のチェックボックスを追加。両方選択可能で、少なくとも一方を必須とする。
- 仕入先見積依頼の対象品目とEC購入候補の案件品目を、それぞれ対応先が選択された品目だけに絞り込む。品目一覧にも対応先を表示する。
- 既存品目は保存項目が未設定でも従来どおり両方を選択済みとして扱い、表示互換を維持する。Firestore Rulesでも新規品目の選択必須とEC候補登録時の整合性を検証する。
- typecheck・lint・単体テスト116件成功。production buildとFirestore Rulesテストは端末の仮想メモリ不足で未完了。
- 2026-09-15にFirestore RulesとHostingを本番反映済み。公開先: https://ieppurchase.web.app 。ユーザー画面での動作確認待ち。
- ユーザー指摘により、対応先を編集ダイアログ内だけでなく品目一覧の各行で直接切替できるチェックボックスへ変更。仕入先見積・EC検索・両方を選べ、最後の1つは外せない。Hostingを再反映済み。

## RFQ内の一括翻訳（2026-09-15・完了／ユーザー確認OK）
- 品目一覧の「選択して一括翻訳」から対象を複数選択し、Google英訳を最大5件並行実行して各品目のtranslatedDescriptionへ保存。
- 品目ごとの成功・失敗を表示。再実行対象は失敗分だけを選択。原文・訳文の同時編集、削除、取消は保存時に拒否する。
- typecheck・lint成功、保存関連11テスト成功。Hosting未反映、ブラウザ実操作未確認。今回の対象は一括翻訳であり、一括商品検索は未実装。
- 動作確認: RFQ詳細でボタンを押す→2品目を選択→翻訳して保存→再読込して各品目の訳文と未選択品目が変わらないことを確認。
- ユーザー確認: 2026-09-15「翻訳はいい感じですね、いったんこれでOKとしましょうか。」を受領。管理シートへの反映は接続不可のため未実施。

## Google英訳の追加（2026-09-11・完了／ユーザー確認OK）
- ユーザーの明示指示により、AI抽出・OCR・Azure比較を保留し、Google Translationによる日本語から英語への手動翻訳だけを追加。
- RFQ品目編集で、検出言語・通信込み応答時間の表示、英訳の反映、既存translatedDescriptionへの保存に対応。原文変更後は古い結果を反映できない。
- translateGoogleText、GOOGLE_TRANSLATE_API_KEYのSecret設定、Firebase Hostingを本番反映済み。公開先: https://ieppurchase.web.app
- 自動確認: typecheck、lint、production build、フロントエンド82件、Functions 9件成功。ユーザー本番確認OK。
- Azure TranslatorはAzureサブスクリプション未登録のため保留。Azure用の一時Secretは実キー設定時に置き換える。
- 接続・操作手順: docs/TRANSLATION_COMPARISON.md。

## プロジェクト
IEPpurchase 資材調達管理システム

## 現在Phase・状態
Phase 3 — IEP-P3-004 販売見積基盤・freee翻訳明細転記（完了・ユーザー確認OK）。

仕入先見積添付、購入候補比較、数量採用・解除、履歴、Firestore／Storage Rulesを本番反映済み。2026-09-10に採用成功・数量超過拒否・解除を確認し、候補原本のサーバー再検証と採用中品目ロックを追加反映した。

## 完了記録と確認事実
- 正式管理シートでIEP-P1-001〜011、013の完了記録を確認（2026-09-08）。
- React / TypeScript / Vite、Firebase接続、Email/Password認証。
- customers / suppliers / products / rfqs / RFQ品目CRUD・検索・入力検証。
- RFQ案件/品目採番、users.active/roleによるFirestore認可、Rulesテスト。
- Storage Rules・Emulator設定。本番バケット作成/Rulesデプロイは保留記録あり。
- 過去の自動/ユーザー確認結果は正式管理シートを参照し、今回の検証結果とは区別する。

## 未解決事項
- Phase 1完了申告とP1-012保留の差異。auditLogsと/dashboardの不足を先に解消するか、別管理して進むか要確認。
- ARCHITECTUREの概略名rfqItems/activityLogsと正式仕様の差異。実装の品目パスはrfqs/{rfqId}/items/{rfqItemId}、履歴は正式仕様のauditLogsを参照する。
- Phase 2の税区分・端数処理・送料配賦・期限切れ候補の扱いは設計案レビュー待ち。
- P2-007のサーバー実行環境/費用条件とP2-009の本番Storage条件は導入前に確認。
- 楽天/Amazonの認証準備はP2-013/014で段階案内。手入力は取得待ちにしない。

## 次の作業
1. 次のPhase 3機能を正式管理シートに従って選定する。

## 運用
1機能ごとに実装・自動確認・ユーザー動作確認を行い、OK後に次へ進む。
Phase 3以降の先行実装、実メール/本番外部送信、課金有効化は行わない。
進捗の正式記録は[Google Drive開発管理シート](https://docs.google.com/spreadsheets/d/1hXh2UDbJEP-6rBLrEY8fFtzL3k4_Ad7x9dHl0Tidng8/edit)。
正式要件・コード仕様PDFは明示依頼なく変更しない。

## 最終更新
2026-09-10（Phase 2クローズ・管理シート更新済み）
## 認可方針の変更（2026-09-09・ユーザー明示指示）
ログイン済みの全ユーザーを同じアプリ権限で扱う。users文書の存在・active・roleはアクセス条件に使用しない。
未ログイン拒否、各コレクションの入力検証、作成者と作成日時の保持、物理削除禁止は維持。
仕入先見積依頼は作成者以外のログインユーザーも編集可能。
firestore.rulesをieppurchaseへデプロイ済み。Firestore Emulator Rulesテスト80件成功、単体テスト48件成功。
過去のusers.active/role必須という記述より本項を優先。ユーザーのRFQアクセス再確認待ち。


## IEP-P2-007 のデプロイ保留（2026-09-09）
- 購入先採用・数量分割の画面、Callable Cloud Functions、Firestore Rulesをローカル実装済み。
- Cloud Functions第2世代はBlaze（従量課金）への切替が必要。ユーザー判断により切替・課金有効化は行わない。
- Functions / Firestore Rulesの本番デプロイは未実施。公開済みFunctionsは0件を確認。
- 本件は実装完了・本番デプロイおよびFirebase連携のユーザー確認待ちとしてクローズする。
- 再開条件: Blaze切替後、FunctionsとRulesをデプロイし、10へ6+4成功、6+5拒否、採用解除を実機確認する。
## IEP-P2-008 の実装（2026-09-09・完了／本番デプロイ保留）
- 採用時点の候補スナップショット（候補ID、仕入先、数量、単価、送料、総額、観測日時）を `sourcingDecisions` に固定保存。
- 採用・解除を同一Firestoreトランザクション内で `auditLogs` へ記録。変更前後、操作者、日時、RFQ・採用IDを保持する。
- `auditLogs` はログインユーザーが参照可能で、クライアントからの作成・更新・削除を拒否するRulesを追加。
- RFQ品目の採用パネルに、採用・解除の日時、操作者、理由を含む変更履歴を表示。
- `auditLogs(rfqId, createdAt desc)` Indexを追加。管理シートを完了・Codex確認OK・ユーザー確認OKへ更新済み。本番反映はP2-007と同様、Blaze切替後のFunctions/Rules/Indexデプロイが必要。
- 自動確認: Functions build、typecheck、lint、sourcingComparison test、production build 成功。Rules EmulatorはJava未設定のため未実施。
## IEP-P2-009 の実装（2026-09-09・ユーザー確認OK／本番反映保留）
- ユーザー確認: 2026-09-09「OKです。」を受領。Google Drive管理シートへの今回の反映は未実施。
- 仕入先見積の編集画面からPDF・画像・Excel（.xls/.xlsx、10MB以下）をアップロード・参照可能にした。
- `documents` にfileName、storagePath、mimeType、fileSize、documentType、entityType、entityId、rfqId、uploadedBy、createdAtを不変メタデータとして保存。
- 見積への紐付けはrevisionとrevisions履歴を同一トランザクションで更新し、紐付け失敗時は再試行可能。メタデータ書込みは一時失敗時に同一IDで再試行する。
- Firestore RulesでRFQ・見積・Storageパス・MIME・容量・操作者の整合性を検証。Storage Rulesで未認証、存在しないRFQ、形式外、空、10MB超、上書き、削除を拒否する。
- 自動確認: typecheck、lint、build、単体テスト82件、Firestore Rulesテスト113件、Storage Rulesテスト2件成功。
- 本番Storageバケット／Rulesは2026-09-10までに反映・ユーザー確認済み。

## 2026-09-10 本番反映状況（過去の保留記録より優先）
- Blaze切替後、Storageバケット、Storage Rules、Firestore Rules、Index、Callable Functionsを本番反映済み。
- ユーザー確認: 添付、採用、数量超過拒否、採用解除、変更履歴表示が本番で成功。
- 採用時の候補単価・数量・関連IDは、Callable FunctionがFirestoreの候補原本を再取得して検証する。
- 採用数量が残るRFQ品目は、数量・単位・状態・アーカイブをクライアントから変更できないRulesを追加。
- 自動確認: typecheck、lint、単体テスト82件、Firestore Rulesテスト114件、Functions build、production build成功。
- FunctionsはNode.js 22。Artifact Registryの未使用イメージは7日後に削除するcleanup policyを設定済み。
- ユーザー確認: 2026-09-10「OKでは管理シート記載してクローズして」を受領。管理シートのIEP-P2-007〜012を完了・Codex確認OK・ユーザー確認OKに更新済み。

## IEP-P2-013 楽天検索連携（2026-09-10・ユーザー確認待ち）
- 最新指示によりPhase 2追加連携を実装。楽天検索Function、検索画面、確認後のEC候補Snapshot保存を追加。
- Secret設定済。登録ドメイン https://sharprise.jp/ をReferer/Originとして送信し、実APIで六角ボルト20件取得成功。
- searchRakutenItemsを本番反映済み。未認証HTTP 401を確認。
- typecheck、lint、build、既存テスト82件、Functionsテスト5件、Rulesテスト115件成功。
- 認証済み画面での検索→候補保存はユーザー確認待ち（ブラウザ自動操作がsandbox起動エラー）。フロントHostingデプロイは未実施。
- 管理シートIEP-P2-013をユーザー確認待ちへ更新。詳細・操作手順: docs/IEP-P2-013.md。
- 次の作業はIEP-P2-013のユーザー確認と完了記録。未依頼のPhase 3実装へ進まない。
## IEP-P3-002 freee OAuthコールバック・Secret設定（2026-09-11・完了／ユーザー確認OK）
- 認証済み利用者だけが開始できるfreee OAuth認可導線と、事業所選択付き認可URLを追加。
- 10分で失効するランダムstateをハッシュ化して照合し、コールバック時に一度だけ消費する。
- 認可コードをサーバー側でトークンへ交換し、アクセストークンとリフレッシュトークンをGoogle Secret Managerの新しいSecretバージョンとして保存する。ブラウザ、Firestore、ログには保存しない。
- freee連携画面、Callable Function、HTTPSコールバックを本番デプロイ済み。見積書作成・送付は実装・実行していない。
- `FREEE_CLIENT_ID`、`FREEE_CLIENT_SECRET`、`FREEE_OAUTH_TOKENS` を設定済み。実行サービスアカウントに対象SecretのAccessorおよびVersion Adderを付与済み。
- 新しいfreeeプライベートアプリでOAuth連携に成功し、対象事業所の接続情報をSecret Managerへ保存できることをユーザー確認済み。
- 旧freeeアプリを削除し、旧Secret版を削除済み。現行版は `FREEE_CLIENT_ID@5`、`FREEE_CLIENT_SECRET@4`、`FREEE_OAUTH_TOKENS@2`。
- 自動確認: typecheck、lint、production build、単体テスト82件、Functions build、Functionsテスト5件成功。

## IEP-P3-003 翻訳済み品目の販売見積明細への取り込み・確認（2026-09-14・完了／ユーザー確認OK）
- RFQ詳細に販売見積明細（翻訳確認）を追加。アクティブなRFQ品目の`rfqId`、`rfqItemId`、品番、数量、単位、原文、英訳、見積用出力文を`salesQuotes/{rfqId}/items/{rfqItemId}`へ取り込む。
- 英訳未入力は明示表示し、見積用出力文を利用者が補完・修正できる。品番・数量・単位は翻訳・変更しない。
- 一括確定後は原文・訳文・出力文をスナップショットとして保持し、RFQ品目の後日の変更では上書きされない。Firestore Rulesでも確定後のヘッダー・明細更新を拒否する。
- 自動確認: typecheck、lint、production build、単体テスト82件、Firestore Rulesテスト成功。
- Firestore RulesとHostingを本番反映済み。ユーザー動作確認OKを受領し、Google Drive管理シートのIEP-P3-003を完了・Codex確認OK・ユーザー確認OKへ更新済み。

## IEP-P3-004 販売見積基盤・freeeへの翻訳明細転記（2026-09-14・完了／ユーザー確認OK）
- ユーザーの「基盤も実装しましょう」により、販売単価、税区分・税率・端数処理、ヘッダー、金額計算、保存版・履歴を追加。
- P3-003の確定出力文・品番・数量を保持し、freee摘要255文字と未翻訳確認を検証。送信前プレビューと明示登録操作を追加。
- サーバーで保存版・接続事業所を照合し、同時送信の重複を防止。明示拒否は再試行可能、結果不明時は再作成を停止して作成済みIDで復旧する。
- freeeExports配下はCallableのみ更新可能。原文・訳文・販売価格・送信Snapshot・結果履歴を保持。
- typecheck、lint、フロントbuild、Functions build、単体102件、Functions既存9件、Firestore Emulator124件成功。freeeとSecret Managerはテストでモック化し実登録なし。
- Firestore Rules、Hosting、saveSalesQuotePricing／sendFreeeQuotation／reconcileFreeeQuotation Functionsを2026-09-14に本番反映済み。先頭ゼロ付きfreee取引先IDを保存時に受け付ける。ブラウザ操作・実freee帳票確認はユーザー確認待ち。OAuthの期限切れ時は既存画面で再認可する（自動refreshは未追加）。
- ユーザー確認: 本番で販売見積の保存成功を確認。Google Drive管理シートを完了・Codex確認OK・ユーザー確認OKへ更新済み。\n- 詳細と動作確認手順: docs/IEP-P3-004.md。次はIEP-P3-005。

## IEP-P3-005 帳票・一連動作確認（2026-09-14・ユーザー確認待ち）
- 正式管理シートの受入条件に沿って結合テスト2件を追加。複数品目・改行・Unicode・小数数量・混在税率・訳文なしの手動確認、RFQ変更後のSnapshot保持、再送時のPOST一回、結果・履歴、長文と未確認訳文なしの保存拒否を検証。
- typecheck・lint・フロントbuild・Functions build成功。単体103件、Functions9件、Firestore Emulator126件成功。
- freeeとSecret Managerはモック。実freeeへの登録・帳票目視・ブラウザ一連操作は未実施。実帳票確認とユーザーOK後に完了とする。
- docs/IEP-P3-005.mdに2明細・税抜320円／税29円／合計349円の確認手順を記載。テストと資料のみ変更のため本番デプロイ不要。
- Google Drive管理シートをユーザー確認待ち／Codex確認OK／ユーザー未確認に更新済み。
- 次の作業: P3-005の実帳票確認と完了記録。

## freee取引先の名前選択（2026-09-14）
- ユーザー指示により、freee内部IDの手入力を名前検索・選択に変更。取引先コード設定は不要。
- searchFreeePartnersは接続事業所のGET /api/1/partnersを50件ずつ取得。名前検索・追加読み込み・空結果・認証期限切れ・権限不足に対応。ブラウザにはID・名前・コードだけを返す。
- 保存時に選択元事業所と現在の接続を照合し、GET /api/1/partners/{id}で有効性・IDを再確認。freeeから取得した名前を保存版に保持する。
- 旧クライアントの保存形式は互換性のため維持。新画面では名前選択が必須。登録拒否の旧見積は選び直して新しい版に保存する。送信済み・結果不明のロックは維持。
- typecheck・lint・フロントbuild・Functions build成功。単体103件、Functions9件、Firestore Emulator130件成功。実API検索・ブラウザ操作・実帳票はユーザー確認待ち。
- 主な変更: functions/src/freeePartners.ts、freeeQuotation.ts、src/features/salesQuotes/FreeePartnerPicker.tsx、FreeeQuotationSection.tsx。
- 次の作業: 本番画面で取引先名を選び直し、見積を保存して登録内容と帳票を確認する。
- 本番反映完了（2026-09-14）: searchFreeePartners作成、saveSalesQuotePricing更新、Hostingリリース成功。公開先 https://ieppurchase.web.app 。実API検索とユーザー操作確認は未実施。

## P3-005 保存後の登録確認ボタン修正（2026-09-14）
- ユーザー報告: 取引先選択・保存版2の保存後も「freeeへの登録内容を確認」が無効。
- 原因: Callable戻り値とFirestoreのマップ項目順の違いをJSON.stringifyで比較し、同じ値でも未保存と誤判定する実装。
- salesQuoteSettingsEqualで双方を同じスキーマの項目順へ正規化し、品目ID順で比較。実際の入力変更・不正入力・事業所変更・保存版競合の保護を維持。無効理由の案内も追加。
- 回帰テスト: 項目順・明細順だけの違い、項目の実変更、未完成入力の3件。単体106件成功。typecheck・lint・build成功。初回並列実行はメモリ不足、1ワーカー再実行で全件成功。
- 保存データ変更なし。Functions・Rules変更なし。実画面の再確認後に完了とする。

## P3-005 freee HTTP400の拒否理由表示（2026-09-14）
- 取引先を名前で選択し、登録確認ボタン修正後もHTTP400が継続することをユーザー画像で確認。400の原因は未確定。
- これまで捨てていた公式エラー形式errors[].messagesを、次回の明示登録時から画面・既存の結果履歴へ反映する。既存の過去エラー詳細は復元できない。
- 応答本文やヘッダー全体は保存しない。アクセストークンとBearer値を伏せ、最大5件・各300文字に制限。400で401の再認可案内を出す紛らわしい文言も修正。
- 不正JSON・HTML・過大な本文・詳細読取失敗では汎用エラーへ戻る。HTTP拒否の再試行可否と、結果不明時の再作成停止は維持。
- typecheck・lint・フロントbuild成功。単体109件成功、lint修正後の関連24件も成功。freeeへの実再送信はしていない。
- 次の作業: 修正反映後の明示登録で返される「freeeの詳細」を基に原因を修正し、帳票を確認する。

- 反映結果: sendFreeeQuotation の本番更新成功。Firestore Emulator結合テスト130件成功。HTTP400の原因は未確定で、次回の手動登録時の詳細応答を確認待ち。

## P3-005 摘要の不正文字対策（2026-09-15・ユーザー確認待ち）
- ユーザーの応答画像で「Lines > Descriptionに不正な文字が含まれています」を確認。システムが品番と出力文の間へ挿入していた改行を有力原因として対応。実APIでの解消確認は未実施。
- freee用摘要は品番と出力文をスペースで結合し、CRLF・CR・LF・タブ・Unicode行区切りをスペースへ変換。その他の制御文字は保存前に拒否する。原文・翻訳文・確定出力文は変更しない。
- プレビュー・255文字のカウント・保存ペイロードで同じ整形を利用。旧版は書き換えず、新版の再保存を画面で案内。旧改行入りペイロードは送信前にサーバーでも拒否する。送信済み・結果不明の再作成防止を維持。
- 自動確認: typecheck・lint・build成功、単体110件・Firestore結合131件成功。Java未検出はプロジェクト内の既存Java指定で解消。
- 動作確認: 画面を再読込し「販売見積を保存」で新版を作成、摘要がスペース区切りであることを確認して明示登録。API成功後の実帳票確認までは完了にしない。

- 本番反映: 未実施。Firebase CLIが credentials are no longer valid を返し、デプロイ失敗。firebase login --reauth 後に saveSalesQuotePricing・sendFreeeQuotation・Hosting を再デプロイする。freeeの再認可は不要。

- 2026-09-15 再認証後: saveSalesQuotePricing・sendFreeeQuotation・Hostingの本番反映成功。新版保存・手動登録・実帳票のユーザー確認待ち。

- 2026-09-15: 保存ボタンが表示されない事象を修正。Firestore初回読込時に既存保存版を編集状態へ反映し、旧版の摘要修正用に新版を保存できるようにした。typecheck・lint・build成功。Hosting本番反映成功。ユーザー確認待ち。

## P3-005 完了（2026-09-15・ユーザー確認OK）
- ユーザーが、摘要をスペース区切りにした新版の「販売見積を保存」が表示され、保存できることを本番で確認。
- 回帰確認: typecheck・lint・production build成功、フロントエンド単体110件・Firestore Emulator結合/権限131件成功。
- saveSalesQuotePricing・sendFreeeQuotation・Hostingの本番反映済み。freeeへの実登録・帳票確認はユーザーの明示実施時のみ行う。
