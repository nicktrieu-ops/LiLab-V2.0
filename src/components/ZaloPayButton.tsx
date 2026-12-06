import React, { useEffect, useState } from 'react';
import { Wallet } from 'lucide-react';
import { biText } from '../i18n';
import { postJson } from '../services/apiFetch';
import type { LangCode } from '../types';

let enabledCache: Promise<boolean> | null = null;
function zaloPayEnabled(): Promise<boolean> {
  if (!enabledCache) {
    enabledCache = fetch('/api/payments/zalopay/enabled')
      .then(async (r) => (r.ok && (r.headers.get('content-type') || '').includes('json') ? Boolean((await r.json()).enabled) : false))
      .catch(() => false);
  }
  return enabledCache;
}

/** "Pay with ZaloPay" for one invoice. Hidden until the academy has ZaloPay keys set up. */
export const ZaloPayButton: React.FC<{ lang: LangCode; invoiceId: string; onError?: (msg: string) => void }> = ({ lang, invoiceId, onError }) => {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void zaloPayEnabled().then((v) => live && setEnabled(v));
    return () => {
      live = false;
    };
  }, []);
  if (!enabled) return null;
  const pay = async () => {
    setBusy(true);
    try {
      const out = await postJson<{ orderUrl?: string }>('/api/payments/zalopay/create', { invoiceId });
      if (out.orderUrl && /^https:\/\//.test(out.orderUrl)) window.location.assign(out.orderUrl);
      else throw new Error(biText(lang, 'ZaloPay did not return a payment page.', 'ZaloPay chưa trả về trang thanh toán.'));
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'ZaloPay error');
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      onClick={() => void pay()}
      disabled={busy}
      className="px-3 py-1.5 rounded-lg bg-[#0068FF] hover:bg-[#1a7aff] text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
    >
      <Wallet className="w-3.5 h-3.5" />
      {busy ? biText(lang, 'Opening ZaloPay…', 'Đang mở ZaloPay…') : biText(lang, 'Pay with ZaloPay', 'Thanh toán ZaloPay')}
    </button>
  );
};

/**
 * After ZaloPay sends the parent back (?zalopay=return&invoice=…), ask the server for the result
 * and report it once. The invoice itself is marked paid by ZaloPay's server callback.
 */
export function useZaloPayReturn(lang: LangCode, onResult: (msg: string) => void) {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('zalopay') !== 'return') return;
    const invoiceId = params.get('invoice') || '';
    params.delete('zalopay');
    params.delete('invoice');
    params.delete('apptransid');
    params.delete('status');
    params.delete('amount');
    params.delete('checksum');
    params.delete('appid');
    params.delete('pmcid');
    params.delete('bankcode');
    params.delete('discountamount');
    const rest = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`);
    if (!invoiceId) return;
    postJson<{ status: string }>('/api/payments/zalopay/status', { invoiceId })
      .then((r) =>
        onResult(
          r.status === 'paid'
            ? biText(lang, 'Payment received. Thank you!', 'LiLab đã nhận thanh toán. Cảm ơn ba mẹ!')
            : r.status === 'processing'
              ? biText(lang, 'ZaloPay is still processing your payment. It will show as paid shortly.', 'ZaloPay đang xử lý giao dịch. Hoá đơn sẽ cập nhật trong giây lát.')
              : biText(lang, 'The payment was not completed. You can try again.', 'Giao dịch chưa hoàn tất. Ba mẹ có thể thử lại.')
        )
      )
      .catch(() => undefined);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
