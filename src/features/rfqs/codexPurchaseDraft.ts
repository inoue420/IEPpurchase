export function codexPurchaseDraftHref(origin: string, rfqId: string): string {
  const rfqUrl = new URL(`/rfqs/${encodeURIComponent(rfqId)}`, origin).href
  const prompt = `ブラウザー操作で、普段ログインしているMicrosoft Edgeから次のIEPpurchase案件を開いてください。
${rfqUrl}
案件内のすべての有効な明細を対象に、「購入先を選択」で「購入予定」にチェック済みの候補を確認し、ECサイト別にまとめてください。削除済み・取消済みの明細は対象外です。複数候補への数量の振り分けが不明な明細は、必要数を各候補に重複して割り当てず、確認待ちにしてください。
保存済みURLから対象の商品ページを開いてください。
型番・規格・販売単位を照合し、購入数量をカート数量に換算してください。同じ出品・規格の商品は、数量が確定していれば合算してください。規格・数量が曖昧な場合、切り上げが必要な場合、同じ商品がすでにカートにある場合は、該当商品を確認待ちにしてください。
追加できる商品はサイトごとにまとめてカートに入れ、一括追加に対応している場合はその機能を使ってください。結果が不明な追加は再試行しないでください。カート画面で商品と数量を確認し、追加済み・手動追加が必要・確認待ちの商品を報告してください。注文手続き、既存カート商品の変更、IEPpurchaseの編集は行わないでください。`

  return `codex://new?prompt=${encodeURIComponent(prompt)}`
}
