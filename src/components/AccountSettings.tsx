import React, { useEffect, useState } from 'react';
import { NotificationPrefsCard } from './NotificationPrefsCard';
import { sendEmailVerification, sendPasswordResetEmail, signOut, updateProfile, type User } from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Download, KeyRound, LogOut, MailCheck, X } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { biText } from '../i18n';
import { LILAB_CONTACT } from './AcademyContactSection';
import type { LangCode, UserProfile } from '../types';

/*
 * Account settings for every role: the private parts of a user's own record.
 * Writes stay inside what firestore.rules allows a person to change about themselves
 * (displayName, phone, preferredLang); role and status stay admin-only.
 */

const ROLE_LABEL: Record<string, { en: string; vi: string }> = {
  super_admin: { en: 'Super admin', vi: 'Quản trị cấp cao' },
  admin: { en: 'Admin', vi: 'Quản trị viên' },
  teacher: { en: 'Teacher', vi: 'Giáo viên' },
  parent: { en: 'Parent', vi: 'Phụ huynh' },
  student: { en: 'Student', vi: 'Học viên' },
};

export const AccountSettings: React.FC<{
  lang: LangCode;
  user: User;
  profile: UserProfile;
  onClose: () => void;
  onProfileSaved: (next: UserProfile) => void;
  onLangChange: (next: LangCode) => void;
}> = ({ lang, user, profile, onClose, onProfileSaved, onLangChange }) => {
  const [name, setName] = useState(profile.displayName || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const providers = user.providerData.map((p) => p.providerId);
  const hasPassword = providers.includes('password');
  const hasGoogle = providers.includes('google.com');
  const dirty = name.trim() !== (profile.displayName || '') || phone.trim() !== (profile.phone || '');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim().slice(0, 120);
    const cleanPhone = phone.trim().slice(0, 40);
    if (!cleanName) {
      setNote({ tone: 'err', text: biText(lang, 'Your name can’t be empty.', 'Tên không được để trống.') });
      return;
    }
    setSaving(true);
    setNote(null);
    try {
      await updateDoc(doc(db, 'users', user.uid), { displayName: cleanName, phone: cleanPhone, updatedAt: serverTimestamp() });
      if (user.displayName !== cleanName) await updateProfile(user, { displayName: cleanName });
      onProfileSaved({ ...profile, displayName: cleanName, phone: cleanPhone });
      setNote({ tone: 'ok', text: biText(lang, 'Saved.', 'Đã lưu.') });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      setNote({ tone: 'err', text: biText(lang, 'Couldn’t save. Check your connection and try again.', 'Chưa lưu được. Vui lòng kiểm tra kết nối và thử lại.') });
    } finally {
      setSaving(false);
    }
  };

  const sendReset = async () => {
    if (!user.email) return;
    setNote(null);
    try {
      await sendPasswordResetEmail(auth, user.email);
      setNote({
        tone: 'ok',
        text: hasPassword
          ? biText(lang, `We sent a link to ${user.email} to choose a new password.`, `Đường dẫn đổi mật khẩu đã được gửi tới ${user.email}.`)
          : biText(lang, `We sent a link to ${user.email}. Use it to add a password, so you can also sign in without Google.`, `Đường dẫn đã được gửi tới ${user.email}. Dùng nó để tạo mật khẩu, giúp bạn đăng nhập cả khi không dùng Google.`),
      });
    } catch {
      setNote({ tone: 'err', text: biText(lang, 'Couldn’t send the email. Try again in a few minutes.', 'Chưa gửi được email. Vui lòng thử lại sau vài phút.') });
    }
  };

  const resendVerification = async () => {
    try {
      await sendEmailVerification(user);
      setNote({ tone: 'ok', text: biText(lang, 'Verification email sent.', 'Đã gửi email xác minh.') });
    } catch {
      setNote({ tone: 'err', text: biText(lang, 'Couldn’t send it yet. Try again in a few minutes.', 'Chưa gửi được. Vui lòng thử lại sau vài phút.') });
    }
  };

  const downloadMyData = () => {
    const data = {
      exportedAt: new Date().toISOString(),
      account: {
        uid: user.uid,
        email: user.email,
        emailVerified: user.emailVerified,
        signInMethods: providers,
        createdAt: user.metadata.creationTime,
        lastSignInAt: user.metadata.lastSignInTime,
      },
      profile: {
        displayName: profile.displayName,
        phone: profile.phone || '',
        role: profile.role,
        status: profile.status,
        preferredLang: profile.preferredLang,
      },
    };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = `lilab-my-account-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 500);
  };

  const input = 'w-full px-3.5 py-2.5 rounded-xl border border-ink/15 bg-white text-sm text-ink focus:border-ink/40 transition-colors';
  const btnQuiet =
    'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-ink/15 bg-white hover:bg-chalk text-ink text-xs font-semibold transition-colors cursor-pointer';

  return (
    <div className="fixed inset-0 z-[60] flex justify-end no-print" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <button type="button" aria-label={biText(lang, 'Close settings', 'Đóng cài đặt')} className="absolute inset-0 bg-ink/40 cursor-default" onClick={onClose} />
      <aside className="relative w-full max-w-[560px] h-full bg-paper overflow-y-auto shadow-2xl">
        <header className="sticky top-0 z-10 bg-white border-b border-ink/10 px-5 py-4 flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <h2 id="settings-title" className="text-xl font-extrabold text-ink">
              {biText(lang, 'Settings', 'Cài đặt tài khoản')}
            </h2>
            <p className="text-xs text-muted mt-0.5 truncate">
              {user.email} · {biText(lang, ROLE_LABEL[profile.role]?.en || profile.role, ROLE_LABEL[profile.role]?.vi || profile.role)}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={biText(lang, 'Close settings', 'Đóng cài đặt')} className="p-2 rounded-lg hover:bg-chalk cursor-pointer text-ink">
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="p-5 space-y-5">
          {note && (
            <p role="status" className={`rounded-xl px-4 py-3 text-sm ${note.tone === 'ok' ? 'bg-[#E6F6F4] text-ink' : 'bg-[#FDECEF] text-ink'}`}>
              {note.text}
            </p>
          )}

          <form onSubmit={saveProfile} className="bg-white border border-ink/10 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-ink">{biText(lang, 'Profile', 'Hồ sơ')}</h3>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-muted">{biText(lang, 'Name shown to teachers and LiLab', 'Tên hiển thị với giáo viên và LiLab')}</span>
              <input className={input} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required autoComplete="name" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-muted">{biText(lang, 'Phone / Zalo', 'Số điện thoại / Zalo')}</span>
              <input className={input} value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} inputMode="tel" autoComplete="tel" placeholder="0907 123 456" />
            </label>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!dirty || saving}
                className="px-4 py-2 rounded-lg bg-lantern hover:bg-lantern-deep text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                {saving ? biText(lang, 'Saving…', 'Đang lưu…') : biText(lang, 'Save profile', 'Lưu hồ sơ')}
              </button>
            </div>
          </form>

          <section className="bg-white border border-ink/10 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-ink">{biText(lang, 'Language', 'Ngôn ngữ')}</h3>
            <div className="inline-flex p-1 bg-chalk rounded-lg" role="radiogroup" aria-label={biText(lang, 'Language', 'Ngôn ngữ')}>
              {(
                [
                  ['vi', 'Tiếng Việt'],
                  ['en', 'English'],
                  ['bi', 'EN + VI'],
                ] as const
              ).map(([id, text]) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={lang === id}
                  onClick={() => onLangChange(id)}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-bold cursor-pointer ${lang === id ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
                >
                  {text}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted">{biText(lang, 'Saved to your account, so it follows you to any device.', 'Được lưu vào tài khoản, áp dụng trên mọi thiết bị.')}</p>
          </section>

          <NotificationPrefsCard lang={lang} uid={user.uid} />

          <section className="bg-white border border-ink/10 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-ink">{biText(lang, 'Sign-in & security', 'Đăng nhập & bảo mật')}</h3>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted">{biText(lang, 'Signs in with', 'Đăng nhập bằng')}</dt>
              <dd className="text-ink">
                {[hasGoogle && 'Google', hasPassword && biText(lang, 'Email & password', 'Email & mật khẩu')].filter(Boolean).join(' · ') || '—'}
              </dd>
              <dt className="text-muted">{biText(lang, 'Email', 'Email')}</dt>
              <dd className="text-ink">
                {user.emailVerified ? (
                  <span className="inline-flex items-center gap-1 text-lagoon font-semibold">
                    <MailCheck className="w-4 h-4" />
                    {biText(lang, 'Verified', 'Đã xác minh')}
                  </span>
                ) : (
                  <button type="button" onClick={resendVerification} className="text-lotus font-semibold underline underline-offset-2 cursor-pointer">
                    {biText(lang, 'Not verified: send the email again', 'Chưa xác minh: gửi lại email')}
                  </button>
                )}
              </dd>
              <dt className="text-muted">{biText(lang, 'Last sign-in', 'Lần đăng nhập gần nhất')}</dt>
              <dd className="text-ink">
                {user.metadata.lastSignInTime ? new Date(user.metadata.lastSignInTime).toLocaleString(lang === 'en' ? 'en-GB' : 'vi-VN') : '—'}
              </dd>
            </dl>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" className={btnQuiet} onClick={sendReset}>
                <KeyRound className="w-3.5 h-3.5" />
                {hasPassword ? biText(lang, 'Change password', 'Đổi mật khẩu') : biText(lang, 'Add a password', 'Tạo mật khẩu')}
              </button>
              <button type="button" className={btnQuiet} onClick={() => void signOut(auth)}>
                <LogOut className="w-3.5 h-3.5" />
                {biText(lang, 'Sign out on this device', 'Đăng xuất trên thiết bị này')}
              </button>
            </div>
          </section>

          <section className="bg-white border border-ink/10 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-ink">{biText(lang, 'Your data', 'Dữ liệu của bạn')}</h3>
            <p className="text-sm text-muted">
              {biText(
                lang,
                'Your account is private: other families can’t see it, and teachers only see the children they teach.',
                'Tài khoản của bạn là riêng tư: gia đình khác không xem được, và giáo viên chỉ thấy các bé mình dạy.'
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnQuiet} onClick={downloadMyData}>
                <Download className="w-3.5 h-3.5" />
                {biText(lang, 'Download my account data', 'Tải dữ liệu tài khoản')}
              </button>
              <a className={`${btnQuiet} text-lotus`} href={LILAB_CONTACT.zaloUrl} target="_blank" rel="noopener noreferrer">
                {biText(lang, 'Ask LiLab to delete my account', 'Yêu cầu LiLab xoá tài khoản')}
              </a>
            </div>
            <p className="text-xs text-muted">
              {biText(
                lang,
                `To delete your account, message LiLab on Zalo (${LILAB_CONTACT.hotlineDisplay}) from the phone number on your profile, with your email. We confirm within 7 days.`,
                `Để xoá tài khoản, nhắn LiLab qua Zalo (${LILAB_CONTACT.hotlineDisplay}) từ số điện thoại trong hồ sơ, kèm email của bạn. LiLab xác nhận trong vòng 7 ngày.`
              )}
            </p>
          </section>
        </div>
      </aside>
    </div>
  );
};
