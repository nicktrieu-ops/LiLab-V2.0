import React, { useEffect, lazy, Suspense, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  updateProfile,
} from 'firebase/auth';
import { LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { biText, TRANSLATIONS } from '../i18n';
import type { LangCode } from '../types';
import { AcademyContactSection } from './AcademyContactSection';
import { ErrorBoundary } from './ErrorBoundary';
import { PortalLoader } from './ui/Primitives';
import { ClassroomFilms, HeroReel } from './landing/LandingVideo';
import { EnglishFuture } from './EnglishFuture';
import {
  CourseFinder,
  CtaPill,
  SectionHeading,
  ProgramCards,
  scrollToId,
  SiteFooter,
  SiteNav,
  UtilityBar,
  WhyLiLab,
  type ProgramInterest,
} from './landing/LandingSections';

const FiveYearTimeline = lazy(() =>
  import('./FiveYearTimeline').then((m) => ({ default: m.FiveYearTimeline }))
);
const ReadOnlyMaterialViewer = lazy(() =>
  import('./ReadOnlyMaterialViewer').then((m) => ({ default: m.ReadOnlyMaterialViewer }))
);

interface LoginViewProps {
  lang: LangCode;
  onToggleLang: (lang: LangCode) => void;
  onOpenAi: (initialTab?: 'chat' | 'translate') => void;
  onOpenPromo: () => void;
  /** Opens the free demo class booking form. */
  onOpenDemo?: () => void;
  pendingVerificationEmail?: string | null;
  onRefreshVerification?: () => Promise<void>;
  onSignOutPending?: () => Promise<void>;
  /** A message to show on arrival, such as "this account was locked". */
  notice?: string | null;
}

/** Plain-language messages for the Firebase Auth errors people actually hit. */
function friendlyAuthError(raw: string, lang: LangCode): string {
  const has = (code: string) => raw.includes(code);
  if (has('auth/too-many-requests'))
    return biText(lang, 'Too many attempts. Wait a few minutes, or reset your password.', 'Bạn đã thử quá nhiều lần. Vui lòng đợi vài phút hoặc đặt lại mật khẩu.');
  if (has('auth/network-request-failed'))
    return biText(lang, 'No connection. Check your internet and try again.', 'Không có kết nối. Vui lòng kiểm tra mạng và thử lại.');
  if (has('auth/weak-password'))
    return biText(lang, 'Choose a password of at least 8 characters.', 'Vui lòng chọn mật khẩu từ 8 ký tự trở lên.');
  if (has('auth/invalid-email'))
    return biText(lang, 'That email address doesn’t look right.', 'Địa chỉ email chưa đúng định dạng.');
  if (has('auth/user-disabled'))
    return biText(lang, 'This account has been locked. Contact LiLab to restore it.', 'Tài khoản này đã bị khoá. Vui lòng liên hệ LiLab để mở lại.');
  if (has('auth/unauthorized-domain'))
    return biText(lang, 'Sign-in isn’t enabled for this web address yet. Contact LiLab.', 'Địa chỉ web này chưa được phép đăng nhập. Vui lòng liên hệ LiLab.');
  return biText(lang, 'Sign-in didn’t work. Try again, or contact LiLab if it keeps happening.', 'Đăng nhập chưa thành công. Vui lòng thử lại hoặc liên hệ LiLab nếu vẫn gặp lỗi.');
}

export const LoginView: React.FC<LoginViewProps> = ({
  lang,
  onToggleLang,
  onOpenAi,
  onOpenPromo,
  onOpenDemo,
  pendingVerificationEmail,
  onRefreshVerification,
  onSignOutPending,
  notice,
}) => {
  const t = TRANSLATIONS[lang];
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [regRole, setRegRole] = useState<'parent' | 'student'>('parent');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(notice ?? null);
  useEffect(() => {
    if (notice) setErrorMsg(notice);
  }, [notice]);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [logoImgOk, setLogoImgOk] = useState(true);
  const [week01ViewerOpen, setWeek01ViewerOpen] = useState(false);
  const [interest, setInterest] = useState<ProgramInterest>('all');

  const handleGoogleAuth = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('auth/popup-blocked') || raw.includes('auth/operation-not-supported-in-this-environment')) {
        // Some phones and in-app browsers (Zalo, Facebook) block pop-ups: fall back to a full-page redirect.
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      if (raw.includes('auth/popup-closed-by-user') || raw.includes('auth/cancelled-popup-request')) return;
      setErrorMsg(friendlyAuthError(raw, lang));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      if (mode === 'signin') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } else {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (fullName.trim()) {
          await updateProfile(cred.user, { displayName: fullName.trim() });
        }
        sessionStorage.setItem('lilab_pending_role', regRole);
        sessionStorage.setItem('lilab_pending_name', fullName.trim());
        await sendEmailVerification(cred.user);
        setInfoMsg(
          biText(
            lang,
            'Account created. Check your inbox and verify your email address before entering the portal.',
            'Tài khoản đã được tạo. Vui lòng kiểm tra hộp thư để xác minh email trước khi vào cổng thông tin.'
          )
        );
      }
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('auth/operation-not-allowed')) {
        setErrorMsg(
          biText(
            lang,
            'Email/Password sign-in is not yet enabled in Firebase Console. Sign in immediately with Google instead.',
            'Đăng nhập Email/Mật khẩu chưa được bật trong Firebase Console. Bạn có thể đăng nhập ngay bằng Google.'
          )
        );
      } else if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
        setErrorMsg(
          biText(
            lang,
            'Invalid email or password. Please check your credentials and try again.',
            'Email hoặc mật khẩu không chính xác. Vui lòng thử lại.'
          )
        );
      } else if (raw.includes('auth/email-already-in-use')) {
        setErrorMsg(
          biText(
            lang,
            'This email is already registered. Please switch to Sign In.',
            'Email này đã được đăng ký. Vui lòng chuyển sang Đăng nhập.'
          )
        );
      } else {
        setErrorMsg(friendlyAuthError(raw, lang));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    const target = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      setErrorMsg(biText(lang, 'Type your email address above first, then choose “Forgot password?”.', 'Nhập email ở ô phía trên trước, rồi chọn “Quên mật khẩu?”.'));
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, target);
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : String(err);
      // Same answer whether or not the address has an account, so the form can't be used to check emails.
      if (!raw.includes('auth/user-not-found') && !raw.includes('auth/invalid-email')) {
        setErrorMsg(friendlyAuthError(raw, lang));
        setLoading(false);
        return;
      }
    }
    setInfoMsg(
      biText(
        lang,
        `If ${target} has a LiLab account, a link to choose a new password is on its way. Check spam if it doesn’t arrive in a few minutes.`,
        `Nếu ${target} có tài khoản LiLab, đường dẫn đặt lại mật khẩu đang được gửi tới. Hãy kiểm tra thư rác nếu sau vài phút chưa thấy.`
      )
    );
    setLoading(false);
  };

  const inputCls =
    'w-full px-3.5 py-2.5 rounded-xl border border-ink/15 bg-paper text-sm text-ink placeholder:text-[#6b7493] focus:bg-white focus:border-ink/40 transition-colors';

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      <UtilityBar lang={lang} onToggleLang={onToggleLang} />
      <SiteNav
        lang={lang}
        logoOk={logoImgOk}
        onLogoError={() => setLogoImgOk(false)}
        onOpenAi={onOpenAi}
        onOpenWeek01={() => setWeek01ViewerOpen(true)}
        onOpenPromo={onOpenPromo}
      />

      <main className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 pt-5 sm:pt-8 pb-6 flex-1">
        {/* Storybook cover: the one bold moment on the page */}
        <section className="lilab-cover rounded-[28px] text-white overflow-hidden grid grid-cols-1 lg:grid-cols-12 gap-8 px-6 pt-6 pb-16 sm:px-10 sm:pt-10 sm:pb-20 lg:px-12 lg:pt-12">
          <div className="lg:col-span-7 flex flex-col gap-8">
            <div className="space-y-5 max-w-[34rem]">
              <h1 className="text-[2.35rem] leading-[1.08] sm:text-[3.4rem] sm:leading-[1.04] font-extrabold tracking-[-0.03em]">
                {biText(
                  lang,
                  'English that grows a whole child.',
                  'Học tiếng Anh, lớn lên trọn vẹn.'
                )}
              </h1>
              <p className="text-base sm:text-lg text-white/75 leading-relaxed">
                {biText(
                  lang,
                  'Schedules, Cambridge CEFR reports, class notes and tuition for every LiLab family, teacher and student, in English and Vietnamese.',
                  'Lịch học, báo cáo Cambridge CEFR, ghi chú lớp và học phí cho phụ huynh, giáo viên và học viên LiLab, bằng tiếng Việt và tiếng Anh.'
                )}
              </p>
              <ul className="flex flex-wrap gap-2 pt-1">
                {[
                  biText(lang, 'International teachers', 'Giáo viên nước ngoài'),
                  biText(lang, 'Max 10 per class', 'Tối đa 10 bé/lớp'),
                  biText(lang, 'Cambridge CEFR reports', 'Báo cáo chuẩn Cambridge'),
                ].map((chip) => (
                  <li key={chip} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 text-[13px] font-semibold">
                    <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-sun" />
                    {chip}
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-3 pt-2">
                <CtaPill onClick={onOpenDemo || onOpenPromo}>{biText(lang, 'Book a free trial', 'Đăng ký học thử miễn phí')}</CtaPill>
                <button
                  type="button"
                  onClick={() => scrollToId('chuong-trinh')}
                  className="inline-flex items-center px-5 py-2.5 rounded-full border-2 border-white/70 text-sm font-bold hover:bg-white hover:text-ink transition-colors cursor-pointer"
                >
                  {biText(lang, 'See programs', 'Xem chương trình học')}
                </button>
              </div>
            </div>

            <div className="mt-auto">
              <HeroReel lang={lang} />
            </div>
          </div>

          {/* Sign-in card */}
          <div id="dang-nhap" className="lg:col-span-5 flex flex-col justify-center scroll-mt-24">
          <div className="bg-white text-ink rounded-[22px] p-5 sm:p-8 space-y-6 shadow-[0_24px_60px_-20px_rgba(10,14,40,0.55)]">
            {pendingVerificationEmail ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-lagoon shrink-0" />
                  <h2 className="text-xl font-bold">
                    {biText(lang, 'Check your inbox', 'Kiểm tra hộp thư')}
                  </h2>
                </div>
                <p className="text-sm text-muted leading-relaxed">
                  {biText(
                    lang,
                    `We sent a verification link to ${pendingVerificationEmail}. Open it, then come back and continue.`,
                    `Chúng tôi đã gửi liên kết xác minh tới ${pendingVerificationEmail}. Mở liên kết rồi quay lại để tiếp tục.`
                  )}
                </p>
                <div className="flex flex-col gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={onRefreshVerification}
                    className="w-full py-3 px-4 rounded-xl bg-lantern hover:bg-lantern-deep text-white text-sm font-bold transition-colors cursor-pointer"
                  >
                    {biText(lang, 'I’ve verified, continue', 'Tôi đã xác minh, tiếp tục')}
                  </button>
                  <button
                    type="button"
                    onClick={() => auth.currentUser && sendEmailVerification(auth.currentUser)}
                    className="w-full py-3 px-4 rounded-xl border border-ink/15 text-ink text-sm font-semibold hover:bg-chalk transition-colors cursor-pointer"
                  >
                    {biText(lang, 'Resend link', 'Gửi lại liên kết')}
                  </button>
                  <button
                    type="button"
                    onClick={onSignOutPending}
                    className="w-full py-2 px-4 text-xs font-semibold text-muted hover:text-ink cursor-pointer"
                  >
                    {biText(lang, 'Use a different account', 'Dùng tài khoản khác')}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <h2 className="text-2xl font-bold">{t.loginTitle}</h2>
                  <p className="text-sm text-muted leading-relaxed">{t.loginSubtitle}</p>
                </div>

                {/* Segmented Mode Switch */}
                <div className="grid grid-cols-2 p-1 bg-chalk rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setErrorMsg(null);
                    }}
                    className={`py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                      mode === 'signin'
                        ? 'bg-white text-ink shadow-[0_0_0_1px_rgba(26,36,98,0.08)]'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    <LogIn className="w-4 h-4" />
                    {t.signInTab}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setErrorMsg(null);
                    }}
                    className={`py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                      mode === 'register'
                        ? 'bg-white text-ink shadow-[0_0_0_1px_rgba(26,36,98,0.08)]'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    <UserPlus className="w-4 h-4" />
                    {t.registerTab}
                  </button>
                </div>

                {/* Primary Google Sign-In CTA */}
                <button
                  type="button"
                  onClick={handleGoogleAuth}
                  disabled={loading}
                  className="w-full py-3 px-4 rounded-xl bg-ink text-white font-bold text-sm hover:bg-ink-soft transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
                >
                  <svg className="w-4 h-4 bg-white rounded-full p-0.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  {t.continueWithGoogle}
                </button>

                <div className="flex items-center gap-3 text-xs text-muted">
                  <div className="h-px flex-1 bg-ink/10" />
                  <span>{t.orUseEmail}</span>
                  <div className="h-px flex-1 bg-ink/10" />
                </div>

                {/* Email / Password Form */}
                <form onSubmit={handleEmailAuth} className="space-y-4">
                  {mode === 'register' && (
                    <>
                      <div>
                        <label className="block text-xs font-bold text-ink mb-1.5">
                          {t.fullNameLabel}
                        </label>
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder={lang === 'vi' ? 'Nguyễn Minh Anh' : 'Minh Anh Nguyen'}
                          className={inputCls}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-ink mb-1.5">
                          {t.registerAsLabel}
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setRegRole('parent')}
                            className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                              regRole === 'parent'
                                ? 'bg-sun/25 border-ink text-ink'
                                : 'border-ink/15 text-muted hover:bg-chalk'
                            }`}
                          >
                            {t.roleParent}
                          </button>
                          <button
                            type="button"
                            onClick={() => setRegRole('student')}
                            className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                              regRole === 'student'
                                ? 'bg-sun/25 border-ink text-ink'
                                : 'border-ink/15 text-muted hover:bg-chalk'
                            }`}
                          >
                            {t.roleStudent}
                          </button>
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-ink mb-1.5">
                      {t.emailLabel}
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between gap-2 mb-1.5">
                      <label htmlFor="lilab-password" className="block text-xs font-bold text-ink">
                        {t.passwordLabel}
                      </label>
                      {mode === 'signin' && (
                        <button
                          type="button"
                          onClick={handleResetPassword}
                          disabled={loading}
                          className="text-xs font-semibold text-ink-soft hover:text-ink underline underline-offset-2 cursor-pointer"
                        >
                          {biText(lang, 'Forgot password?', 'Quên mật khẩu?')}
                        </button>
                      )}
                    </div>
                    <input
                      id="lilab-password"
                      type="password"
                      required
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      minLength={mode === 'register' ? 8 : 6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className={inputCls}
                    />
                  </div>

                  {errorMsg && (
                    <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECDD3] text-xs text-[#BE123C] leading-relaxed">
                      {errorMsg}
                    </div>
                  )}

                  {infoMsg && (
                    <div className="p-3 rounded-xl bg-[#F0FDFA] border border-[#99F6E4] text-xs text-lagoon leading-relaxed">
                      {infoMsg}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 px-4 rounded-xl bg-lantern hover:bg-lantern-deep text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {mode === 'signin' ? t.signInButton : t.registerButton}
                  </button>
                </form>

                <div className="pt-4 border-t border-ink/8 text-xs text-muted">
                  {biText(
                    lang,
                    'Teachers & Admins sign in with their invited academy email.',
                    'Giáo viên & Quản trị đăng nhập bằng email được cấp quyền.'
                  )}
                </div>
              </>
            )}
          </div>
          </div>
        </section>

        <CourseFinder lang={lang} interest={interest} onInterest={setInterest} />
        <ProgramCards lang={lang} interest={interest} onInterest={setInterest} onOpenPromo={onOpenPromo} />
        <ClassroomFilms
          lang={lang}
          heading={
            <SectionHeading
              title={biText(lang, 'Inside a LiLab class', 'Một buổi học ở LiLab')}
              lead={biText(
                lang,
                'Children read, act, make and present. Watch what a week of learning looks like.',
                'Các con đọc, diễn, sáng tạo và tự tin trình bày. Xem một tuần học ở LiLab trông như thế nào.'
              )}
            />
          }
        />
        <WhyLiLab lang={lang} />
        <section id="tuong-lai" className="py-14 sm:py-20 scroll-mt-24">
          <SectionHeading
            title={biText(lang, 'What English opens up for your child', 'Tiếng Anh mở ra gì cho tương lai của con')}
          />
          <ErrorBoundary variant="section" sectionLabel="English and the future">
            <EnglishFuture lang={lang} />
          </ErrorBoundary>
        </section>

        <section id="lo-trinh" className="py-14 sm:py-20 scroll-mt-24" aria-label={biText(lang, '5-year roadmap', 'Lộ trình 5 năm')}>
          <ErrorBoundary variant="section" sectionLabel="5-Year Learning Roadmap">
            <Suspense
              fallback={<PortalLoader label={biText(lang, 'Loading the roadmap…', 'Đang tải lộ trình…')} />}
            >
              <FiveYearTimeline lang={lang} variant="template" />
            </Suspense>
          </ErrorBoundary>
        </section>

        <section id="lien-he" className="pb-14 sm:pb-20 scroll-mt-24" aria-label={biText(lang, 'Contact', 'Liên hệ')}>
          <AcademyContactSection lang={lang} variant="card" />
        </section>
      </main>

      <SiteFooter lang={lang} onOpenPromo={onOpenPromo} />

      {week01ViewerOpen && (
        <Suspense fallback={null}>
          <ReadOnlyMaterialViewer
            lang={lang}
            noteId="note_be_whole_week_01"
            fallbackTitle={biText(lang, 'Week 01 · Kindness (Be Whole)', 'Tuần 01 · Lòng Tốt (Be Whole)')}
            onClose={() => setWeek01ViewerOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
