import React, { useEffect, useMemo, useState } from 'react';
import { Building2, MapPin, Pencil, Phone, Plus, RefreshCw, X } from 'lucide-react';
import { biText } from '../../i18n';
import { backfillBranchIds, HQ_BRANCH_ID, saveBranch, slugBranchId, subscribeBranches } from '../../services/branches';
import { handleFirestoreError, OperationType } from '../../firebase';
import { PanelCard, SectionHeader } from '../ui/Primitives';
import type { Branch, LangCode, UserProfile } from '../../types';

interface BranchesPanelProps {
  lang: LangCode;
  users: UserProfile[];
  counts: Record<string, number>;
  onFlash: (msg: string) => void;
}

const field =
  'w-full px-3 py-2 rounded-lg border border-ink/15 text-sm bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-lantern/40';

const EMPTY: Omit<Branch, 'id'> = { name: '', code: '', address: '', phone: '', zaloPhone: '', email: '', status: 'active' };

/** Super Admin: create and edit branches, and see who runs each one. */
export const BranchesPanel: React.FC<BranchesPanelProps> = ({ lang, users, counts, onFlash }) => {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [editing, setEditing] = useState<{ id: string | null; data: Omit<Branch, 'id'> } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => subscribeBranches(setBranches), []);

  const adminsByBranch = useMemo(() => {
    const m = new Map<string, UserProfile[]>();
    users
      .filter((u) => u.role === 'branch_admin')
      .forEach((u) => {
        const k = u.branchId || HQ_BRANCH_ID;
        m.set(k, [...(m.get(k) || []), u]);
      });
    return m;
  }, [users]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const name = editing.data.name.trim();
    if (!name) return;
    setBusy('save');
    try {
      const isNew = !editing.id;
      let id = editing.id || slugBranchId(name);
      if (isNew && branches.some((b) => b.id === id)) id = `${id}-${Date.now().toString(36).slice(-4)}`;
      const exists = branches.some((b) => b.id === id && b.createdAt);
      await saveBranch({ id, ...editing.data, name, isHq: id === HQ_BRANCH_ID }, isNew || !exists);
      onFlash(biText(lang, `Branch “${name}” saved.`, `Đã lưu chi nhánh “${name}”.`));
      setEditing(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'branches');
    } finally {
      setBusy(null);
    }
  };

  const handleBackfill = async () => {
    setBusy('backfill');
    try {
      const r = await backfillBranchIds();
      onFlash(
        r.viaServer
          ? biText(lang, `Done. ${r.updated} older records were assigned to HQ.`, `Xong. ${r.updated} bản ghi cũ đã được gán cho HQ.`)
          : biText(lang, 'The server could not be reached. The nightly job will do this instead.', 'Không kết nối được máy chủ. Tác vụ hằng ngày sẽ tự làm việc này.')
      );
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(null);
    }
  };

  const set = (k: keyof Omit<Branch, 'id'>, v: string) => editing && setEditing({ ...editing, data: { ...editing.data, [k]: v } });

  return (
    <PanelCard padding="lg" className="space-y-5" id="branches">
      <SectionHeader
        meta={biText(lang, 'Branches · Super Admin only', 'Chi nhánh · Chỉ Super Admin')}
        title={biText(lang, 'HQ and branches', 'Trụ sở và các chi nhánh')}
        subtitle={biText(
          lang,
          'Each branch has its own students, teachers, classes, invoices and leads. A Branch Admin sees only their branch. Assign Branch Admins in Access control below.',
          'Mỗi chi nhánh có học viên, giáo viên, lớp học, hóa đơn và khách hàng tiềm năng riêng. Quản trị chi nhánh chỉ thấy chi nhánh của mình. Phân quyền Quản trị chi nhánh ở mục Quản lý truy cập bên dưới.'
        )}
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleBackfill()}
              disabled={busy === 'backfill'}
              className="px-3 py-2 rounded-lg border border-ink/15 bg-white text-xs font-semibold text-ink hover:bg-paper cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
              title={biText(lang, 'Assigns records made before branches existed to HQ', 'Gán các bản ghi tạo trước khi có chi nhánh cho HQ')}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy === 'backfill' ? 'animate-spin' : ''}`} />
              {biText(lang, 'Assign older records to HQ', 'Gán dữ liệu cũ cho HQ')}
            </button>
            <button
              type="button"
              onClick={() => setEditing({ id: null, data: { ...EMPTY } })}
              className="px-3 py-2 rounded-lg bg-ink text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              {biText(lang, 'New branch', 'Thêm chi nhánh')}
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {branches.map((b) => {
          const admins = adminsByBranch.get(b.id) || [];
          return (
            <div key={b.id} className={`p-4 rounded-xl border ${b.status === 'inactive' ? 'border-ink/10 bg-paper opacity-70' : 'border-ink/12 bg-white'} space-y-2`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-ink flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-lantern shrink-0" />
                    <span className="truncate">{b.name}</span>
                  </div>
                  <div className="text-[11px] text-ink/55 font-mono-num">
                    {b.code || b.id}
                    {b.isHq && ` · ${biText(lang, 'Head office', 'Trụ sở chính')}`}
                    {b.status === 'inactive' && ` · ${biText(lang, 'inactive', 'tạm ngưng')}`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditing({ id: b.id, data: { ...EMPTY, ...b } })}
                  aria-label={biText(lang, `Edit ${b.name}`, `Sửa ${b.name}`)}
                  className="p-1.5 rounded-md text-ink/60 hover:bg-ink/5 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
              {b.address && (
                <div className="text-xs text-ink/70 flex gap-1.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  {b.address}
                </div>
              )}
              {b.phone && (
                <a href={`tel:${b.phone.replace(/\D/g, '')}`} className="text-xs text-ink/70 flex gap-1.5 hover:text-ink">
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  {b.phone}
                </a>
              )}
              <div className="text-xs text-ink/70">
                <span className="font-semibold">{biText(lang, 'Branch Admins', 'Quản trị chi nhánh')}:</span>{' '}
                {admins.length ? admins.map((a) => a.displayName || a.email).join(', ') : biText(lang, 'none yet', 'chưa có')}
              </div>
              {counts[b.id] !== undefined && (
                <div className="text-[11px] text-ink/55">
                  {counts[b.id]} {biText(lang, 'students', 'học viên')}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {editing && (
        <form onSubmit={handleSave} className="p-4 rounded-xl bg-paper border border-ink/10 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-ink">
              {editing.id ? biText(lang, 'Edit branch', 'Sửa chi nhánh') : biText(lang, 'New branch', 'Chi nhánh mới')}
            </div>
            <button type="button" onClick={() => setEditing(null)} aria-label={biText(lang, 'Close', 'Đóng')} className="p-1 rounded-md hover:bg-ink/5 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="text-xs font-semibold text-ink/75">
              {biText(lang, 'Name', 'Tên chi nhánh')} *
              <input required value={editing.data.name} onChange={(e) => set('name', e.target.value)} className={`${field} mt-1`} placeholder="LiLab Thảo Điền" />
            </label>
            <label className="text-xs font-semibold text-ink/75">
              {biText(lang, 'Short code', 'Mã viết tắt')}
              <input value={editing.data.code || ''} onChange={(e) => set('code', e.target.value)} className={`${field} mt-1`} placeholder="TD" maxLength={20} />
            </label>
            <label className="text-xs font-semibold text-ink/75 sm:col-span-2">
              {biText(lang, 'Address', 'Địa chỉ')}
              <input value={editing.data.address || ''} onChange={(e) => set('address', e.target.value)} className={`${field} mt-1`} />
            </label>
            <label className="text-xs font-semibold text-ink/75">
              {biText(lang, 'Phone / hotline', 'Điện thoại / hotline')}
              <input value={editing.data.phone || ''} onChange={(e) => set('phone', e.target.value)} className={`${field} mt-1`} inputMode="tel" />
            </label>
            <label className="text-xs font-semibold text-ink/75">
              Zalo
              <input value={editing.data.zaloPhone || ''} onChange={(e) => set('zaloPhone', e.target.value)} className={`${field} mt-1`} inputMode="tel" />
            </label>
            <label className="text-xs font-semibold text-ink/75">
              Email
              <input type="email" value={editing.data.email || ''} onChange={(e) => set('email', e.target.value)} className={`${field} mt-1`} />
            </label>
            <label className="text-xs font-semibold text-ink/75">
              {biText(lang, 'Status', 'Trạng thái')}
              <select
                value={editing.data.status}
                onChange={(e) => set('status', e.target.value)}
                disabled={editing.id === HQ_BRANCH_ID}
                className={`${field} mt-1`}
              >
                <option value="active">{biText(lang, 'Active', 'Đang hoạt động')}</option>
                <option value="inactive">{biText(lang, 'Inactive', 'Tạm ngưng')}</option>
              </select>
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-3 py-2 rounded-lg text-sm font-semibold text-ink/75 hover:bg-ink/5 cursor-pointer">
              {biText(lang, 'Cancel', 'Huỷ')}
            </button>
            <button type="submit" disabled={busy === 'save'} className="px-4 py-2 rounded-lg bg-lantern hover:bg-lantern-deep text-white text-sm font-semibold cursor-pointer disabled:opacity-50">
              {busy === 'save' ? biText(lang, 'Saving…', 'Đang lưu…') : biText(lang, 'Save branch', 'Lưu chi nhánh')}
            </button>
          </div>
        </form>
      )}
    </PanelCard>
  );
};
