import React, { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { BellRing, Mail, Megaphone, MessageCircle, Play, Send, Trash2, XCircle } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { biText } from '../../i18n';
import { authedFetch, postJson } from '../../services/apiFetch';
import { getActiveWriteBranch } from '../../services/branches';
import { PanelCard, SectionHeader, StatusText } from '../ui/Primitives';
import type { LangCode, PromoCampaign, UserProfile } from '../../types';

interface MessagesPanelProps {
  lang: LangCode;
  currentUser: UserProfile;
  scopedBranch: string | null;
  branchFilter: string;
  onFlash: (msg: string) => void;
}

interface Channels {
  email?: boolean;
  zalo?: boolean;
  zaloPay?: boolean;
  zaloPaySandbox?: boolean | null;
  cron?: boolean;
  backupsBucket?: boolean;
}

const AUDIENCES: Array<{ id: PromoCampaign['audience']; en: string; vi: string }> = [
  { id: 'all_parents', en: 'All parents', vi: 'Tất cả phụ huynh' },
  { id: 'active_parents', en: 'Parents with an active child', vi: 'Phụ huynh có bé đang học' },
  { id: 'leads', en: 'CRM leads (not yet customers)', vi: 'Khách tiềm năng trong CRM' },
  { id: 'demo_requests', en: 'Families who booked a demo', vi: 'Gia đình đã đăng ký học thử' },
];

const STATUS_LABEL: Record<PromoCampaign['status'], [string, string, 'success' | 'warning' | 'neutral' | 'danger']> = {
  draft: ['Draft', 'Nháp', 'neutral'],
  scheduled: ['Scheduled', 'Đã hẹn giờ', 'warning'],
  sending: ['Sending', 'Đang gửi', 'warning'],
  sent: ['Sent', 'Đã gửi', 'success'],
  cancelled: ['Cancelled', 'Đã huỷ', 'danger'],
};

/** Admin "Messages" tab: automatic reminders, promotion campaigns and which channels are switched on. */
export const MessagesPanel: React.FC<MessagesPanelProps> = ({ lang, currentUser, scopedBranch, branchFilter, onFlash }) => {
  const isFullAdmin = !scopedBranch;
  const [channels, setChannels] = useState<Channels | null>(null);
  const [promos, setPromos] = useState<PromoCampaign[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [form, setForm] = useState({
    titleVi: '',
    titleEn: '',
    messageVi: '',
    messageEn: '',
    link: '',
    audience: 'all_parents' as PromoCampaign['audience'],
    sendDate: '',
  });

  useEffect(() => {
    authedFetch('/api/v21/status')
      .then(async (r) => (r.ok && (r.headers.get('content-type') || '').includes('json') ? setChannels(await r.json()) : setChannels({})))
      .catch(() => setChannels({}));
  }, []);

  useEffect(() => {
    const ref = scopedBranch ? query(collection(db, 'promo_campaigns'), where('branchId', '==', scopedBranch)) : collection(db, 'promo_campaigns');
    return onSnapshot(
      ref,
      (snap) => setPromos(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PromoCampaign)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'promo_campaigns')
    );
  }, [scopedBranch]);

  const visible = useMemo(() => {
    const list = branchFilter === 'all' ? promos : promos.filter((p) => !p.branchId || p.branchId === branchFilter);
    return [...list].sort((a, b) => String(b.sendDate || '').localeCompare(String(a.sendDate || '')));
  }, [promos, branchFilter]);

  const run = async (task: 'class' | 'homework' | 'promos' | 'demo') => {
    setBusy(`run_${task}`);
    try {
      const out = await postJson<Record<string, number | string>>('/api/admin/automation/run', { task });
      const n = Number(out.sent ?? out.created ?? 0);
      onFlash(biText(lang, `Done. ${n} message(s) sent or records created.`, `Xong. Đã gửi ${n} tin hoặc tạo ${n} bản ghi.`));
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(null);
    }
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('create');
    try {
      const id = `promo_${Date.now().toString(36)}`;
      const payload: Record<string, unknown> = {
        titleVi: form.titleVi.trim(),
        messageVi: form.messageVi.trim(),
        audience: form.audience,
        status: form.sendDate ? 'scheduled' : 'draft',
        createdByUid: currentUser.uid,
        createdByEmail: currentUser.email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const branch = scopedBranch || (branchFilter !== 'all' ? branchFilter : getActiveWriteBranch());
      if (scopedBranch || branchFilter !== 'all') payload.branchId = branch;
      if (form.titleEn.trim()) payload.titleEn = form.titleEn.trim();
      if (form.messageEn.trim()) payload.messageEn = form.messageEn.trim();
      if (form.link.trim()) payload.link = form.link.trim();
      if (form.sendDate) payload.sendDate = form.sendDate;
      await setDoc(doc(db, 'promo_campaigns', id), payload);
      setForm({ titleVi: '', titleEn: '', messageVi: '', messageEn: '', link: '', audience: form.audience, sendDate: '' });
      onFlash(
        form.sendDate
          ? biText(lang, `Campaign scheduled for ${form.sendDate} (sent at 18:00).`, `Đã hẹn gửi chiến dịch ngày ${form.sendDate} (gửi lúc 18:00).`)
          : biText(lang, 'Campaign saved as a draft. Press “Send now” when ready.', 'Đã lưu nháp. Bấm “Gửi ngay” khi sẵn sàng.')
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'promo_campaigns');
    } finally {
      setBusy(null);
    }
  };

  const [confirmSend, setConfirmSend] = useState<string | null>(null);
  const sendNow = async (p: PromoCampaign) => {
    if (confirmSend !== p.id) {
      setConfirmSend(p.id);
      return;
    }
    setConfirmSend(null);
    setBusy(`send_${p.id}`);
    try {
      const out = await postJson<{ sent: number; recipients: number }>(`/api/admin/promos/${encodeURIComponent(p.id)}/send`);
      onFlash(biText(lang, `Sent to ${out.sent} of ${out.recipients} families.`, `Đã gửi tới ${out.sent}/${out.recipients} gia đình.`));
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(null);
    }
  };

  const cancel = async (p: PromoCampaign) => {
    try {
      await updateDoc(doc(db, 'promo_campaigns', p.id), { status: 'cancelled', updatedAt: serverTimestamp() });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `promo_campaigns/${p.id}`);
    }
  };
  const remove = async (p: PromoCampaign) => {
    try {
      await deleteDoc(doc(db, 'promo_campaigns', p.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `promo_campaigns/${p.id}`);
    }
  };

  const Chip: React.FC<{ on?: boolean; label: string; icon: React.ReactNode }> = ({ on, label, icon }) => (
    <span className={`px-3 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 ${on ? 'border-lagoon/40 bg-lagoon/5 text-ink' : 'border-ink/10 bg-paper text-ink/55'}`}>
      {icon} {label}: {on ? biText(lang, 'on', 'bật') : biText(lang, 'not set up', 'chưa cài')}
    </span>
  );

  return (
    <div className="space-y-6">
      <PanelCard padding="lg" className="space-y-4">
        <SectionHeader
          meta={biText(lang, 'Automatic reminders', 'Nhắc nhở tự động')}
          title={biText(lang, 'Messages to families', 'Tin nhắn tới phụ huynh')}
          subtitle={biText(
            lang,
            'Every evening at 18:00 LiLab reminds families about tomorrow’s classes and homework due tomorrow, and sends scheduled promotions. Each message shows in the app; email and Zalo go out when those channels are set up. Families can switch reminders off in Settings.',
            'Mỗi tối lúc 18:00, LiLab nhắc phụ huynh về lớp học ngày mai, bài tập đến hạn ngày mai, và gửi các khuyến mãi đã hẹn. Tin luôn hiện trong ứng dụng; email và Zalo được gửi khi đã cài đặt. Phụ huynh có thể tắt nhắc nhở trong Cài đặt.'
          )}
        />
        <div className="flex flex-wrap gap-2">
          <Chip on label={biText(lang, 'In-app', 'Trong ứng dụng')} icon={<BellRing className="w-3.5 h-3.5" />} />
          <Chip on={channels?.email} label="Email" icon={<Mail className="w-3.5 h-3.5" />} />
          <Chip on={channels?.zalo} label="Zalo" icon={<MessageCircle className="w-3.5 h-3.5" />} />
          <Chip on={channels?.cron} label={biText(lang, 'Daily schedule', 'Lịch chạy hằng ngày')} icon={<Play className="w-3.5 h-3.5" />} />
        </div>
        {isFullAdmin && (
          <div className="flex flex-wrap gap-2 pt-1">
            {(
              [
                ['class', 'Send class reminders now', 'Gửi nhắc lịch học ngay'],
                ['homework', 'Send homework reminders now', 'Gửi nhắc bài tập ngay'],
                ['promos', 'Send today’s promotions', 'Gửi khuyến mãi hôm nay'],
                ['demo', 'Move demo bookings to CRM', 'Chuyển đăng ký học thử vào CRM'],
              ] as const
            ).map(([task, en, vi]) => (
              <button
                key={task}
                type="button"
                onClick={() => void run(task)}
                disabled={busy === `run_${task}`}
                className="px-3 py-2 rounded-lg border border-ink/15 bg-white text-xs font-semibold hover:bg-paper cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" /> {biText(lang, en, vi)}
              </button>
            ))}
          </div>
        )}
      </PanelCard>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <PanelCard padding="lg" className="xl:col-span-5 space-y-3">
          <h3 className="font-bold text-ink flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-lantern" /> {biText(lang, 'New promotion', 'Khuyến mãi mới')}
          </h3>
          <form onSubmit={create} className="space-y-2.5">
            <input required maxLength={160} value={form.titleVi} onChange={(e) => setForm((f) => ({ ...f, titleVi: e.target.value }))} placeholder={biText(lang, 'Title (Vietnamese) *', 'Tiêu đề (tiếng Việt) *')} className="w-full px-3 py-2 rounded-lg border border-ink/15 text-sm" />
            <textarea required rows={3} maxLength={1000} value={form.messageVi} onChange={(e) => setForm((f) => ({ ...f, messageVi: e.target.value }))} placeholder={biText(lang, 'Message (Vietnamese) *', 'Nội dung (tiếng Việt) *')} className="w-full p-3 rounded-lg border border-ink/15 text-sm" />
            <input maxLength={160} value={form.titleEn} onChange={(e) => setForm((f) => ({ ...f, titleEn: e.target.value }))} placeholder={biText(lang, 'Title (English, optional)', 'Tiêu đề (tiếng Anh, không bắt buộc)')} className="w-full px-3 py-2 rounded-lg border border-ink/15 text-sm" />
            <textarea rows={2} maxLength={1000} value={form.messageEn} onChange={(e) => setForm((f) => ({ ...f, messageEn: e.target.value }))} placeholder={biText(lang, 'Message (English, optional)', 'Nội dung (tiếng Anh, không bắt buộc)')} className="w-full p-3 rounded-lg border border-ink/15 text-sm" />
            <input type="url" maxLength={500} value={form.link} onChange={(e) => setForm((f) => ({ ...f, link: e.target.value }))} placeholder={biText(lang, 'Link (optional), e.g. https://zalo.me/0707547187', 'Đường dẫn (không bắt buộc)')} className="w-full px-3 py-2 rounded-lg border border-ink/15 text-sm" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="text-xs font-semibold text-ink/75">
                {biText(lang, 'Send to', 'Gửi tới')}
                <select value={form.audience} onChange={(e) => setForm((f) => ({ ...f, audience: e.target.value as PromoCampaign['audience'] }))} className="mt-1 w-full px-3 py-2 rounded-lg border border-ink/15 bg-white text-sm">
                  {AUDIENCES.map((a) => (
                    <option key={a.id} value={a.id}>
                      {biText(lang, a.en, a.vi)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-ink/75">
                {biText(lang, 'Send on (optional)', 'Ngày gửi (không bắt buộc)')}
                <input type="date" min={new Date().toISOString().slice(0, 10)} value={form.sendDate} onChange={(e) => setForm((f) => ({ ...f, sendDate: e.target.value }))} className="mt-1 w-full px-3 py-2 rounded-lg border border-ink/15 bg-white text-sm" />
              </label>
            </div>
            <p className="text-[11px] text-ink/55">{biText(lang, 'Only families who agreed to promotions receive them.', 'Chỉ gửi tới gia đình đồng ý nhận khuyến mãi.')}</p>
            <button type="submit" disabled={busy === 'create'} className="w-full py-2.5 rounded-lg bg-ink text-white text-sm font-semibold cursor-pointer disabled:opacity-50">
              {form.sendDate ? biText(lang, 'Schedule campaign', 'Hẹn gửi') : biText(lang, 'Save draft', 'Lưu nháp')}
            </button>
          </form>
        </PanelCard>

        <PanelCard padding="lg" className="xl:col-span-7 space-y-3">
          <h3 className="font-bold text-ink">{biText(lang, 'Campaigns', 'Các chiến dịch')}</h3>
          {visible.length === 0 ? (
            <p className="text-sm text-ink/60">{biText(lang, 'No campaigns yet.', 'Chưa có chiến dịch nào.')}</p>
          ) : (
            <ul className="divide-y divide-ink/8">
              {visible.map((p) => {
                const [en, vi, tone] = STATUS_LABEL[p.status];
                const editable = p.status === 'draft' || p.status === 'scheduled';
                return (
                  <li key={p.id} className="py-3 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-sm text-ink">{p.titleVi}</div>
                      <StatusText tone={tone} label={biText(lang, en, vi)} />
                    </div>
                    <p className="text-xs text-ink/70 line-clamp-2">{p.messageVi}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink/55">
                      <span>
                        {biText(lang, AUDIENCES.find((a) => a.id === p.audience)?.en || '', AUDIENCES.find((a) => a.id === p.audience)?.vi || '')}
                        {p.sendDate ? ` · ${p.sendDate}` : ''}
                        {p.sentCount !== undefined ? ` · ${p.sentCount} ${biText(lang, 'sent', 'đã gửi')}` : ''}
                      </span>
                      <span className="flex items-center gap-1">
                        {editable && (
                          <>
                            <button type="button" onClick={() => void sendNow(p)} disabled={busy === `send_${p.id}`} className="px-2 py-1 rounded-md bg-lantern text-white font-semibold cursor-pointer inline-flex items-center gap-1 disabled:opacity-50">
                              <Send className="w-3 h-3" /> {confirmSend === p.id ? biText(lang, 'Tap again to send', 'Bấm lần nữa để gửi') : biText(lang, 'Send now', 'Gửi ngay')}
                            </button>
                            <button type="button" onClick={() => void cancel(p)} className="px-2 py-1 rounded-md hover:bg-ink/5 font-semibold cursor-pointer inline-flex items-center gap-1">
                              <XCircle className="w-3 h-3" /> {biText(lang, 'Cancel', 'Huỷ')}
                            </button>
                          </>
                        )}
                        {!editable && p.status !== 'sending' && (
                          <button type="button" onClick={() => void remove(p)} aria-label={biText(lang, 'Delete campaign', 'Xoá chiến dịch')} className="p-1 rounded-md text-lotus hover:bg-lotus/10 cursor-pointer">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </PanelCard>
      </div>
    </div>
  );
};
