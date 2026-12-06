import React, { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { KeyRound, Lock, LockOpen, Search, ShieldCheck, UserPlus, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { biText } from '../../i18n';
import { isSuperAdminEmail } from '../../services/seedData';
import {
  grantAdminLevel,
  inviteAdmin,
  revokeAdminLevel,
  setAccountLock,
  type AdminLevel,
  type NonAdminRole,
} from '../../services/accessControl';
import { PanelCard, SectionHeader } from '../ui/Primitives';
import type { Branch, LangCode, UserInvite, UserProfile } from '../../types';
import { HQ_BRANCH_ID, subscribeBranches } from '../../services/branches';

interface AccessControlPanelProps {
  lang: LangCode;
  currentUser: UserProfile;
  users: UserProfile[];
  invites: UserInvite[];
  onFlash: (msg: string) => void;
}

interface AuditEntry {
  id: string;
  action: string;
  targetEmail?: string;
  byEmail?: string;
  reason?: string;
  at?: string;
}

const ROLE_LABEL: Record<string, { en: string; vi: string }> = {
  super_admin: { en: 'Super Admin', vi: 'Super Admin' },
  admin: { en: 'Admin', vi: 'Admin' },
  branch_admin: { en: 'Branch Admin', vi: 'Quản trị chi nhánh' },
  teacher: { en: 'Teacher', vi: 'Giáo viên' },
  parent: { en: 'Parent', vi: 'Phụ huynh' },
  student: { en: 'Student', vi: 'Học viên' },
};

const roleLabel = (lang: LangCode, role: string) => {
  const r = ROLE_LABEL[role];
  return r ? biText(lang, r.en, r.vi) : role;
};

const fieldClass =
  'w-full px-3 py-2 rounded-lg border border-ink/15 text-sm bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-lantern/40';

export const AccessControlPanel: React.FC<AccessControlPanelProps> = ({ lang, currentUser, users, invites, onFlash }) => {
  const [busy, setBusy] = useState<string | null>(null);

  // Add an admin
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newLevel, setNewLevel] = useState<AdminLevel>('admin');
  const [newBranch, setNewBranch] = useState<string>(HQ_BRANCH_ID);
  const [branches, setBranches] = useState<Branch[]>([]);
  useEffect(() => subscribeBranches(setBranches), []);
  const branchName = (id?: string) => branches.find((b) => b.id === (id || HQ_BRANCH_ID))?.name || id || 'HQ';

  // Remove admin access: which person, and the role they keep
  const [revokeUid, setRevokeUid] = useState<string | null>(null);
  const [revokeRole, setRevokeRole] = useState<NonAdminRole>('teacher');

  // Lock out
  const [lockSearch, setLockSearch] = useState('');
  const [lockTargetUid, setLockTargetUid] = useState<string | null>(null);
  const [lockReason, setLockReason] = useState('');

  const [audit, setAudit] = useState<AuditEntry[]>([]);

  const loadAudit = async () => {
    try {
      const snap = await getDocs(query(collection(db, 'security_audit'), orderBy('at', 'desc'), limit(8)));
      setAudit(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditEntry, 'id'>) })));
    } catch {
      setAudit([]);
    }
  };

  useEffect(() => {
    void loadAudit();
  }, []);

  const admins = useMemo(
    () =>
      users
        .filter((u) => u.role === 'admin' || u.role === 'super_admin' || u.role === 'branch_admin' || isSuperAdminEmail(u.email))
        .sort((a, b) => Number(isSuperAdminEmail(b.email)) - Number(isSuperAdminEmail(a.email)) || (a.email || '').localeCompare(b.email || '')),
    [users]
  );

  const pendingAdminInvites = useMemo(
    () => invites.filter((i) => i.status === 'pending' && (i.role === 'admin' || i.role === 'super_admin' || i.role === 'branch_admin')),
    [invites]
  );

  const lockedUsers = useMemo(() => users.filter((u) => u.status === 'locked'), [users]);

  const lockCandidates = useMemo(() => {
    const q = lockSearch.trim().toLowerCase();
    if (!q) return [];
    return users
      .filter((u) => u.status !== 'locked' && u.uid !== currentUser.uid && !isSuperAdminEmail(u.email))
      .filter((u) => `${u.displayName || ''} ${u.email || ''} ${u.phone || ''}`.toLowerCase().includes(q))
      .slice(0, 8);
  }, [users, lockSearch, currentUser.uid]);

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = newEmail.trim().toLowerCase();
    if (!email) return;
    setBusy('add_admin');
    try {
      const existing = users.find((u) => (u.email || '').toLowerCase() === email);
      if (existing) {
        if (existing.status === 'locked') {
          onFlash(biText(lang, 'Unlock this account first.', 'Vui lòng mở khoá tài khoản này trước.'));
          return;
        }
        await grantAdminLevel(existing, newLevel, newBranch);
        onFlash(
          biText(
            lang,
            `${existing.displayName || email} is now ${roleLabel('en', newLevel)}.`,
            `${existing.displayName || email} đã trở thành ${roleLabel('vi', newLevel)}.`
          )
        );
      } else {
        if (!newName.trim()) {
          onFlash(biText(lang, 'Add their name so the invite can be created.', 'Vui lòng nhập họ tên để tạo lời mời.'));
          return;
        }
        await inviteAdmin({ email, displayName: newName, level: newLevel, createdByUid: currentUser.uid, branchId: newBranch });
        onFlash(
          biText(
            lang,
            `Invite created. ${email} becomes ${roleLabel('en', newLevel)} when they sign in with this email.`,
            `Đã tạo lời mời. ${email} sẽ là ${roleLabel('vi', newLevel)} khi đăng nhập bằng email này.`
          )
        );
      }
      setNewEmail('');
      setNewName('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'users');
    } finally {
      setBusy(null);
    }
  };

  const handleChangeLevel = async (u: UserProfile, level: AdminLevel, branchId?: string) => {
    setBusy(`level_${u.uid}`);
    try {
      await grantAdminLevel(u, level, branchId || u.branchId || HQ_BRANCH_ID);
      onFlash(biText(lang, `${u.displayName || u.email} is now ${roleLabel('en', level)}.`, `${u.displayName || u.email} đã là ${roleLabel('vi', level)}.`));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${u.uid}`);
    } finally {
      setBusy(null);
    }
  };

  const handleRevoke = async (u: UserProfile) => {
    setBusy(`revoke_${u.uid}`);
    try {
      await revokeAdminLevel(u, revokeRole);
      setRevokeUid(null);
      onFlash(
        biText(
          lang,
          `Admin access removed. ${u.displayName || u.email} is now a ${roleLabel('en', revokeRole)}.`,
          `Đã gỡ quyền quản trị. ${u.displayName || u.email} hiện là ${roleLabel('vi', revokeRole)}.`
        )
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${u.uid}`);
    } finally {
      setBusy(null);
    }
  };

  const handleCancelInvite = async (inv: UserInvite) => {
    setBusy(`inv_${inv.id}`);
    try {
      await deleteDoc(doc(db, 'user_invites', inv.id));
      onFlash(biText(lang, `Invite for ${inv.email} cancelled.`, `Đã huỷ lời mời cho ${inv.email}.`));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `user_invites/${inv.id}`);
    } finally {
      setBusy(null);
    }
  };

  const handleLock = async (u: UserProfile, lock: boolean) => {
    setBusy(`${lock ? 'lock' : 'unlock'}_${u.uid}`);
    try {
      const result = await setAccountLock(u, lock, lock ? lockReason : '');
      setLockTargetUid(null);
      setLockReason('');
      setLockSearch('');
      const who = u.displayName || u.email;
      if (lock) {
        onFlash(
          result.signInUpdated
            ? biText(lang, `${who} is locked out: signed out everywhere, sign-in turned off, no data access.`, `Đã khoá ${who}: đăng xuất khỏi mọi thiết bị, tắt đăng nhập, chặn truy cập dữ liệu.`)
            : biText(lang, `${who} is locked: all data access is blocked. Their sign-in could not be turned off from here.`, `Đã khoá ${who}: chặn toàn bộ truy cập dữ liệu. Chưa tắt được đăng nhập từ đây.`)
        );
      } else {
        onFlash(biText(lang, `${who} is unlocked and can sign in again.`, `Đã mở khoá ${who}. Tài khoản có thể đăng nhập lại.`));
      }
      void loadAudit();
    } catch (err) {
      onFlash(err instanceof Error ? err.message : biText(lang, 'Could not change this account.', 'Không thể thay đổi tài khoản này.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6" id="access-control">
      <PanelCard padding="lg">
        <SectionHeader
          meta={biText(lang, 'Access control · Super Admin only', 'Quản lý truy cập · Chỉ Super Admin')}
          title={biText(lang, 'Admins and locked accounts', 'Quản trị viên và tài khoản bị khoá')}
          subtitle={biText(
            lang,
            'Only a Super Admin can add Admins or Super Admins, and lock out anyone who should no longer get in. Owner accounts are always Super Admin and can’t be locked.',
            'Chỉ Super Admin được thêm Admin, Super Admin và khoá tài khoản của người không còn được phép truy cập. Tài khoản chủ sở hữu luôn là Super Admin và không thể bị khoá.'
          )}
        />
      </PanelCard>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {/* Admins & Super Admins */}
        <PanelCard padding="lg" className="space-y-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-lantern" aria-hidden />
            <h3 className="font-display text-lg font-bold text-ink">
              {biText(lang, 'Admins & Super Admins', 'Admin & Super Admin')} <span className="text-ink/50 font-mono-num text-sm">({admins.length})</span>
            </h3>
          </div>

          <ul className="divide-y divide-ink/8 text-sm">
            {admins.map((u) => {
              const owner = isSuperAdminEmail(u.email);
              const isMe = u.uid === currentUser.uid;
              const level: AdminLevel = owner || u.role === 'super_admin' ? 'super_admin' : u.role === 'branch_admin' ? 'branch_admin' : 'admin';
              return (
                <li key={u.uid} className="py-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-ink truncate">
                        {u.displayName || u.email}
                        {isMe && <span className="text-ink/50 font-normal"> · {biText(lang, 'you', 'bạn')}</span>}
                      </div>
                      <div className="text-xs text-ink/60 truncate">
                        {u.email}
                        {u.status === 'locked' && <span className="text-lotus font-semibold"> · {biText(lang, 'locked', 'đã khoá')}</span>}
                        {u.role === 'branch_admin' && <span className="text-ink/75"> · {branchName(u.branchId)}</span>}
                      </div>
                    </div>
                    {owner ? (
                      <span className="text-[11px] font-semibold px-2 py-1 rounded-md bg-lantern/10 text-lantern-deep">
                        {biText(lang, 'Owner · Super Admin', 'Chủ sở hữu · Super Admin')}
                      </span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <label className="sr-only" htmlFor={`lvl_${u.uid}`}>
                          {biText(lang, 'Access level', 'Cấp quyền')}
                        </label>
                        <select
                          id={`lvl_${u.uid}`}
                          value={level}
                          disabled={isMe || busy === `level_${u.uid}`}
                          onChange={(e) => void handleChangeLevel(u, e.target.value as AdminLevel)}
                          className="px-2 py-1 rounded-md border border-ink/15 text-xs bg-white disabled:opacity-60"
                        >
                          <option value="branch_admin">{roleLabel(lang, 'branch_admin')}</option>
                          <option value="admin">Admin</option>
                          <option value="super_admin">Super Admin</option>
                        </select>
                        {level === 'branch_admin' && (
                          <select
                            aria-label={biText(lang, 'Branch', 'Chi nhánh')}
                            value={u.branchId || HQ_BRANCH_ID}
                            disabled={busy === `level_${u.uid}`}
                            onChange={(e) => void handleChangeLevel(u, 'branch_admin', e.target.value)}
                            className="px-2 py-1 rounded-md border border-ink/15 text-xs bg-white max-w-[160px]"
                          >
                            {branches.map((b) => (
                              <option key={b.id} value={b.id}>{b.name}</option>
                            ))}
                          </select>
                        )}
                        {!isMe && (
                          <button
                            type="button"
                            onClick={() => setRevokeUid(revokeUid === u.uid ? null : u.uid)}
                            className="px-2 py-1 rounded-md text-xs font-semibold text-ink/75 hover:bg-ink/5 cursor-pointer"
                          >
                            {biText(lang, 'Remove access', 'Gỡ quyền')}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {revokeUid === u.uid && (
                    <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-paper border border-ink/10 text-xs">
                      <span className="text-ink/75">{biText(lang, 'Keep their account as', 'Giữ tài khoản với vai trò')}</span>
                      <select
                        value={revokeRole}
                        onChange={(e) => setRevokeRole(e.target.value as NonAdminRole)}
                        className="px-2 py-1 rounded-md border border-ink/15 bg-white"
                      >
                        <option value="teacher">{roleLabel(lang, 'teacher')}</option>
                        <option value="parent">{roleLabel(lang, 'parent')}</option>
                        <option value="student">{roleLabel(lang, 'student')}</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleRevoke(u)}
                        disabled={busy === `revoke_${u.uid}`}
                        className="px-3 py-1 rounded-md bg-ink text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {biText(lang, 'Remove admin access', 'Gỡ quyền quản trị')}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {pendingAdminInvites.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-ink/70">{biText(lang, 'Waiting to sign in', 'Đang chờ đăng nhập')}</div>
              <ul className="space-y-1.5">
                {pendingAdminInvites.map((inv) => (
                  <li key={inv.id} className="flex items-center justify-between gap-2 text-xs p-2 rounded-lg bg-paper border border-ink/8">
                    <span className="truncate">
                      <span className="font-semibold">{inv.displayName}</span> · {inv.email} · {roleLabel(lang, inv.role)}
                      {inv.role === 'branch_admin' && ` · ${branchName(inv.branchId)}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCancelInvite(inv)}
                      disabled={busy === `inv_${inv.id}`}
                      aria-label={biText(lang, `Cancel invite for ${inv.email}`, `Huỷ lời mời cho ${inv.email}`)}
                      className="p-1 rounded-md text-ink/60 hover:bg-ink/5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <form onSubmit={handleAddAdmin} className="space-y-3 pt-4 border-t border-ink/8">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <UserPlus className="w-4 h-4 text-lantern" aria-hidden />
              {biText(lang, 'Add an Admin, Branch Admin or Super Admin', 'Thêm Admin, Quản trị chi nhánh hoặc Super Admin')}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="ac_email" className="block text-xs font-semibold text-ink/75 mb-1">Email</label>
                <input id="ac_email" type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="name@example.com" className={fieldClass} />
              </div>
              <div>
                <label htmlFor="ac_name" className="block text-xs font-semibold text-ink/75 mb-1">
                  {biText(lang, 'Name (for new people)', 'Họ tên (người mới)')}
                </label>
                <input id="ac_name" type="text" value={newName} onChange={(e) => setNewName(e.target.value)} className={fieldClass} />
              </div>
            </div>
            <div className="flex flex-wrap items-end gap-2.5">
              <div className="min-w-[160px]">
                <label htmlFor="ac_level" className="block text-xs font-semibold text-ink/75 mb-1">{biText(lang, 'Access level', 'Cấp quyền')}</label>
                <select id="ac_level" value={newLevel} onChange={(e) => setNewLevel(e.target.value as AdminLevel)} className={fieldClass}>
                  <option value="branch_admin">{roleLabel(lang, 'branch_admin')}</option>
                  <option value="admin">Admin</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>
              {newLevel === 'branch_admin' && (
                <div className="min-w-[180px]">
                  <label htmlFor="ac_branch" className="block text-xs font-semibold text-ink/75 mb-1">{biText(lang, 'Branch', 'Chi nhánh')}</label>
                  <select id="ac_branch" value={newBranch} onChange={(e) => setNewBranch(e.target.value)} className={fieldClass}>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <button
                type="submit"
                disabled={busy === 'add_admin'}
                className="px-4 py-2 rounded-lg bg-lantern hover:bg-lantern-deep text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {busy === 'add_admin' ? biText(lang, 'Saving…', 'Đang lưu…') : biText(lang, 'Add', 'Thêm')}
              </button>
            </div>
            <p className="text-[11px] text-ink/55">
              {biText(
                lang,
                'Someone who already has an account gets the access at once. Anyone else gets it when they first sign in with this email.',
                'Người đã có tài khoản sẽ có quyền ngay. Người chưa có tài khoản sẽ nhận quyền khi đăng nhập lần đầu bằng email này.'
              )}
            </p>
          </form>
        </PanelCard>

        {/* Lock out users */}
        <PanelCard padding="lg" className="space-y-5">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-lotus" aria-hidden />
            <h3 className="font-display text-lg font-bold text-ink">{biText(lang, 'Lock out users', 'Khoá tài khoản')}</h3>
          </div>
          <p className="text-xs text-ink/70 leading-relaxed">
            {biText(
              lang,
              'Use this when someone leaves. Locking signs them out on every device, turns off their sign-in and blocks all academy data at once. Their records stay, and you can unlock them later.',
              'Dùng khi có người nghỉ việc. Khoá tài khoản sẽ đăng xuất họ khỏi mọi thiết bị, tắt đăng nhập và chặn toàn bộ dữ liệu học viện ngay lập tức. Dữ liệu vẫn được giữ và có thể mở khoá sau.'
            )}
          </p>

          <div>
            <label htmlFor="lock_search" className="block text-xs font-semibold text-ink/75 mb-1">
              {biText(lang, 'Find a person', 'Tìm người dùng')}
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-ink/40 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden />
              <input
                id="lock_search"
                type="search"
                value={lockSearch}
                onChange={(e) => setLockSearch(e.target.value)}
                placeholder={biText(lang, 'Name, email or phone', 'Tên, email hoặc số điện thoại')}
                className={`${fieldClass} pl-9`}
              />
            </div>
          </div>

          {lockSearch.trim() && (
            <ul className="divide-y divide-ink/8 text-sm border border-ink/10 rounded-xl">
              {lockCandidates.length === 0 && (
                <li className="p-3 text-xs text-ink/60">{biText(lang, 'No matching account.', 'Không tìm thấy tài khoản phù hợp.')}</li>
              )}
              {lockCandidates.map((u) => (
                <li key={u.uid} className="p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{u.displayName || u.email}</div>
                      <div className="text-xs text-ink/60 truncate">
                        {u.email} · {roleLabel(lang, u.role)}
                      </div>
                    </div>
                    {lockTargetUid !== u.uid && (
                      <button
                        type="button"
                        onClick={() => {
                          setLockTargetUid(u.uid);
                          setLockReason('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-lotus/10 text-[#b0134a] text-xs font-semibold hover:bg-lotus/15 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" aria-hidden />
                        {biText(lang, 'Lock', 'Khoá')}
                      </button>
                    )}
                  </div>
                  {lockTargetUid === u.uid && (
                    <div className="p-3 rounded-lg bg-lotus/5 border border-lotus/25 space-y-2.5">
                      <label htmlFor={`reason_${u.uid}`} className="block text-xs font-semibold text-ink/80">
                        {biText(lang, 'Reason (optional, kept in the log)', 'Lý do (không bắt buộc, lưu vào nhật ký)')}
                      </label>
                      <input
                        id={`reason_${u.uid}`}
                        type="text"
                        value={lockReason}
                        maxLength={300}
                        onChange={(e) => setLockReason(e.target.value)}
                        placeholder={biText(lang, 'e.g. Left LiLab on 6 Dec', 'VD: Nghỉ việc ngày 6/12')}
                        className={fieldClass}
                      />
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setLockTargetUid(null)} className="px-3 py-1.5 rounded-lg border border-ink/15 bg-white text-xs font-semibold cursor-pointer">
                          {biText(lang, 'Cancel', 'Huỷ')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleLock(u, true)}
                          disabled={busy === `lock_${u.uid}`}
                          className="px-3 py-1.5 rounded-lg bg-lotus hover:bg-[#c51754] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {busy === `lock_${u.uid}`
                            ? biText(lang, 'Locking…', 'Đang khoá…')
                            : biText(lang, `Lock ${u.displayName || 'account'}`, `Khoá ${u.displayName || 'tài khoản'}`)}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="space-y-2">
            <div className="text-xs font-semibold text-ink/70">
              {biText(lang, 'Locked accounts', 'Tài khoản đã khoá')} <span className="font-mono-num">({lockedUsers.length})</span>
            </div>
            {lockedUsers.length === 0 ? (
              <p className="text-xs text-ink/55">{biText(lang, 'No one is locked out.', 'Chưa có tài khoản nào bị khoá.')}</p>
            ) : (
              <ul className="space-y-1.5">
                {lockedUsers.map((u) => (
                  <li key={u.uid} className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-paper border border-ink/10 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-ink truncate">
                        {u.displayName || u.email} · <span className="font-normal text-ink/60">{u.email}</span>
                      </div>
                      <div className="text-ink/55 truncate">
                        {u.lockedAt ? new Date(u.lockedAt).toLocaleDateString(lang === 'en' ? 'en-GB' : 'vi-VN') : ''}
                        {u.lockedByEmail ? ` · ${u.lockedByEmail}` : ''}
                        {u.lockReason ? ` · ${u.lockReason}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleLock(u, false)}
                      disabled={busy === `unlock_${u.uid}`}
                      className="px-2.5 py-1 rounded-md border border-ink/15 bg-white font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      <LockOpen className="w-3.5 h-3.5" aria-hidden />
                      {biText(lang, 'Unlock', 'Mở khoá')}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {audit.length > 0 && (
            <div className="space-y-1.5 pt-4 border-t border-ink/8">
              <div className="text-xs font-semibold text-ink/70">{biText(lang, 'Recent lock activity', 'Hoạt động khoá gần đây')}</div>
              <ul className="space-y-1 text-[11px] text-ink/65">
                {audit.map((a) => (
                  <li key={a.id} className="truncate">
                    <span className="font-mono-num">{a.at ? new Date(a.at).toLocaleString(lang === 'en' ? 'en-GB' : 'vi-VN') : ''}</span> ·{' '}
                    {a.action === 'lock' ? biText(lang, 'Locked', 'Khoá') : biText(lang, 'Unlocked', 'Mở khoá')} {a.targetEmail}
                    {a.byEmail ? ` · ${biText(lang, 'by', 'bởi')} ${a.byEmail}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </PanelCard>
      </div>
    </div>
  );
};
