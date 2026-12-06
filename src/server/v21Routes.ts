/**
 * LiLab V2.1 server routes: branches, ZaloPay, automated reminders, master files and backups.
 * Registered from server.ts. Every route checks the caller's role from Firestore; the database
 * rules are the second line of defence for anything written from the browser.
 */
import type express from 'express';
import { createHmac, randomUUID } from 'crypto';
import { gzipSync, gunzipSync } from 'zlib';
import { FieldValue, Timestamp, type DocumentData, type Firestore } from 'firebase-admin/firestore';
import { adminBucket, adminDb } from '../lib/firebase-admin.ts';
import { isServerSuperAdmin, requireAuth, type AuthRequest } from '../middleware/auth.ts';

export const HQ = 'hq';
const TZ = 'Asia/Ho_Chi_Minh';

/** Collections whose records belong to a branch (missing branchId = HQ). */
export const BRANCH_SCOPED_COLLECTIONS = [
  'teachers',
  'students',
  'classes',
  'schedules',
  'assessments',
  'invoices',
  'enrollments',
  'crm_contacts',
  'crm_deals',
  'crm_tasks',
  'crm_activities',
] as const;

interface Caller {
  uid: string;
  email: string;
  role: string;
  isSuperAdmin: boolean;
  /** Academy-wide admin (Admin or Super Admin). */
  isAdmin: boolean;
  isBranchAdmin: boolean;
  branchId: string | null;
  name: string;
}

export async function getCaller(req: AuthRequest, db: Firestore = adminDb): Promise<Caller> {
  const uid = req.user?.uid || '';
  const email = (req.user?.email || '').trim().toLowerCase();
  const owner = isServerSuperAdmin(email);
  let role = owner ? 'super_admin' : 'parent';
  let branchId: string | null = null;
  let name = email;
  if (uid) {
    try {
      const snap = await db.collection('users').doc(uid).get();
      if (snap.exists) {
        const status = String(snap.get('status') || '');
        name = String(snap.get('displayName') || email);
        if (!owner && status === 'active') role = String(snap.get('role') || 'parent');
        if (!owner && status === 'locked') role = 'locked';
        branchId = snap.get('branchId') ? String(snap.get('branchId')) : null;
      }
    } catch {
      // least privilege
    }
  }
  const isSuperAdmin = owner || role === 'super_admin';
  const isAdmin = isSuperAdmin || role === 'admin';
  const isBranchAdmin = role === 'branch_admin';
  return { uid, email, role, isSuperAdmin, isAdmin, isBranchAdmin, branchId: isBranchAdmin ? branchId || HQ : null, name };
}

const branchOf = (d: DocumentData | undefined) => (d && typeof d.branchId === 'string' && d.branchId) || HQ;

function canManageBranch(caller: Caller, branchId: string) {
  return caller.isAdmin || (caller.isBranchAdmin && caller.branchId === branchId);
}

// ---------------------------------------------------------------------------------------------
// Dates in Vietnam time
// ---------------------------------------------------------------------------------------------
export function vnDate(offsetDays = 0, from = new Date()): { iso: string; weekday: string } {
  const d = new Date(from.getTime() + offsetDays * 86400000);
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'long' })
    .formatToParts(d)
    .reduce<Record<string, string>>((acc, p) => ({ ...acc, [p.type]: p.value }), {});
  return { iso: `${parts.year}-${parts.month}-${parts.day}`, weekday: parts.weekday };
}

const VI_WEEKDAY: Record<string, string> = {
  Monday: 'Thứ Hai',
  Tuesday: 'Thứ Ba',
  Wednesday: 'Thứ Tư',
  Thursday: 'Thứ Năm',
  Friday: 'Thứ Sáu',
  Saturday: 'Thứ Bảy',
  Sunday: 'Chủ Nhật',
};

// ---------------------------------------------------------------------------------------------
// Delivery: email, Zalo, in-app
// ---------------------------------------------------------------------------------------------
function isSafeHttpsUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    return !(
      h === 'localhost' ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      /^(10|127)\./.test(h) ||
      /^192\.168\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) ||
      /^169\.254\./.test(h)
    );
  } catch {
    return false;
  }
}

export function deliveryChannels() {
  return {
    email: Boolean(process.env.RESEND_API_KEY || (process.env.SMTP_WEBHOOK_URL && isSafeHttpsUrl(process.env.SMTP_WEBHOOK_URL))),
    zalo: Boolean(
      (process.env.ZALO_WEBHOOK_URL && isSafeHttpsUrl(process.env.ZALO_WEBHOOK_URL)) ||
        (process.env.ZALO_OA_ACCESS_TOKEN && process.env.ZALO_ZNS_TEMPLATE_ID)
    ),
    zaloPay: zaloPayConfig() !== null,
    backupsBucket: Boolean(process.env.LILAB_BACKUP_BUCKET || process.env.LILAB_STORAGE_BUCKET),
  };
}

export async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  if (!to || !to.includes('@')) return false;
  try {
    if (process.env.RESEND_API_KEY) {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: process.env.LILAB_EMAIL_FROM || 'LiLab Academy <onboarding@resend.dev>',
          to: [to],
          subject: subject.slice(0, 200),
          text: text.slice(0, 8000),
        }),
      });
      return r.ok;
    }
    const hook = process.env.SMTP_WEBHOOK_URL;
    if (hook && isSafeHttpsUrl(hook)) {
      const r = await fetch(hook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to, subject, text }),
      });
      return r.ok;
    }
  } catch (err) {
    console.warn('email send failed', err);
  }
  return false;
}

function zaloPhone(raw?: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('84')) return digits;
  if (digits.startsWith('0')) return `84${digits.slice(1)}`;
  return digits;
}

/**
 * Zalo delivery. With ZALO_WEBHOOK_URL set, LiLab's own relay (Zapier, Make, n8n…) sends it. With
 * an approved ZNS template (ZALO_OA_ACCESS_TOKEN + ZALO_ZNS_TEMPLATE_ID) it goes through Zalo's
 * template API; the template needs two text params: title and message.
 */
export async function sendZalo(phone: string, title: string, message: string): Promise<boolean> {
  const to = zaloPhone(phone);
  if (!to) return false;
  try {
    const hook = process.env.ZALO_WEBHOOK_URL;
    if (hook && isSafeHttpsUrl(hook)) {
      const r = await fetch(hook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'zalo', to, title, text: message }),
      });
      return r.ok;
    }
    const token = process.env.ZALO_OA_ACCESS_TOKEN;
    const templateId = process.env.ZALO_ZNS_TEMPLATE_ID;
    if (token && templateId) {
      const r = await fetch('https://business.openapi.zalo.me/message/template', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', access_token: token },
        body: JSON.stringify({
          phone: to,
          template_id: templateId,
          template_data: { title: title.slice(0, 100), message: message.slice(0, 400) },
          tracking_id: randomUUID(),
        }),
      });
      const data = (await r.json().catch(() => ({}))) as { error?: number };
      return r.ok && (data.error === 0 || data.error === undefined);
    }
  } catch (err) {
    console.warn('zalo send failed', err);
  }
  return false;
}

interface Recipient {
  uid?: string;
  email?: string;
  phone?: string;
  name?: string;
}

interface Prefs {
  classReminders: boolean;
  homeworkReminders: boolean;
  promotions: boolean;
  channelZalo: boolean;
  channelEmail: boolean;
}

const DEFAULT_PREFS: Prefs = { classReminders: true, homeworkReminders: true, promotions: true, channelZalo: true, channelEmail: true };

async function loadPrefs(db: Firestore): Promise<Map<string, Prefs>> {
  const map = new Map<string, Prefs>();
  const snap = await db.collection('notification_prefs').get().catch(() => null);
  snap?.docs.forEach((d) => map.set(d.id, { ...DEFAULT_PREFS, ...(d.data() as Partial<Prefs>) }));
  return map;
}

type NotifyKind = 'class' | 'homework' | 'promo' | 'payment' | 'system';

/**
 * Sends one notification once: the dedupe key makes a re-run of the daily job a no-op for
 * anything already sent.
 */
export async function deliver(
  db: Firestore,
  prefs: Map<string, Prefs>,
  r: Recipient,
  msg: { kind: NotifyKind; dedupeKey: string; titleVi: string; titleEn?: string; bodyVi: string; bodyEn?: string; link?: string; branchId?: string }
): Promise<{ sent: boolean; channels: string[] }> {
  const logRef = db.collection('notification_log').doc(msg.dedupeKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 300));
  const already = await logRef.get();
  if (already.exists) return { sent: false, channels: [] };
  const p = (r.uid && prefs.get(r.uid)) || DEFAULT_PREFS;
  if (msg.kind === 'class' && !p.classReminders) return { sent: false, channels: [] };
  if (msg.kind === 'homework' && !p.homeworkReminders) return { sent: false, channels: [] };
  if (msg.kind === 'promo' && !p.promotions) return { sent: false, channels: [] };

  const channels: string[] = [];
  if (r.uid) {
    await db.collection('notifications').add({
      recipientUid: r.uid,
      kind: msg.kind,
      titleVi: msg.titleVi,
      titleEn: msg.titleEn || msg.titleVi,
      bodyVi: msg.bodyVi,
      bodyEn: msg.bodyEn || msg.bodyVi,
      ...(msg.link ? { link: msg.link } : {}),
      createdAt: new Date().toISOString(),
    });
    channels.push('app');
  }
  const text = `${msg.bodyVi}${msg.bodyEn ? `\n\n${msg.bodyEn}` : ''}\n\nLiLab Academy · Hotline/Zalo 0707 547 187`;
  if (p.channelEmail && r.email && (await sendEmail(r.email, `[LiLab] ${msg.titleVi}`, text))) channels.push('email');
  if (p.channelZalo && r.phone && (await sendZalo(r.phone, msg.titleVi, msg.bodyVi))) channels.push('zalo');

  await logRef.set({
    kind: msg.kind,
    recipientUid: r.uid || null,
    recipientEmail: r.email || null,
    channels,
    titleVi: msg.titleVi,
    branchId: msg.branchId || HQ,
    at: new Date().toISOString(),
  });
  return { sent: channels.length > 0, channels };
}

async function inBatches<T>(items: T[], size: number, fn: (item: T) => Promise<unknown>) {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map((it) => fn(it).catch((e) => console.warn('batch item failed', e))));
  }
}

// ---------------------------------------------------------------------------------------------
// Branch backfill
// ---------------------------------------------------------------------------------------------
export async function backfillBranchIds(db: Firestore = adminDb): Promise<number> {
  let updated = 0;
  const studentBranch = new Map<string, string>();
  const classBranch = new Map<string, string>();
  const order = ['students', 'classes', ...BRANCH_SCOPED_COLLECTIONS.filter((c) => c !== 'students' && c !== 'classes')];
  for (const col of order) {
    const snap = await db.collection(col).get().catch(() => null);
    if (!snap) continue;
    let batch = db.batch();
    let n = 0;
    for (const d of snap.docs) {
      const data = d.data();
      if (col === 'students') studentBranch.set(d.id, branchOf(data));
      if (col === 'classes') classBranch.set(d.id, branchOf(data));
      if (typeof data.branchId === 'string' && data.branchId) continue;
      const inherited =
        (data.studentId && studentBranch.get(String(data.studentId))) ||
        (data.classId && classBranch.get(String(data.classId))) ||
        HQ;
      batch.update(d.ref, { branchId: inherited });
      n += 1;
      updated += 1;
      if (n >= 400) {
        await batch.commit();
        batch = db.batch();
        n = 0;
      }
    }
    if (n > 0) await batch.commit();
  }
  const hq = db.collection('branches').doc(HQ);
  if (!(await hq.get()).exists) {
    await hq.set({
      name: 'LiLab HQ · ParcSpring',
      code: 'HQ',
      address: 'C002 Chung cư ParcSpring, 537 Nguyễn Duy Trinh, phường Bình Trưng, TP.HCM.',
      phone: '0707547187',
      zaloPhone: '0707547187',
      isHq: true,
      status: 'active',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }
  return updated;
}

// ---------------------------------------------------------------------------------------------
// Daily reminders
// ---------------------------------------------------------------------------------------------
interface People {
  usersByEmail: Map<string, { uid: string; email: string; phone?: string; displayName?: string }>;
  students: Array<{ id: string } & DocumentData>;
}

async function loadPeople(db: Firestore): Promise<People> {
  const [usersSnap, studentsSnap] = await Promise.all([db.collection('users').get(), db.collection('students').get()]);
  const usersByEmail = new Map<string, { uid: string; email: string; phone?: string; displayName?: string }>();
  usersSnap.docs.forEach((d) => {
    const u = d.data();
    if (u.status === 'locked' || !u.email) return;
    usersByEmail.set(String(u.email).toLowerCase(), { uid: d.id, email: String(u.email).toLowerCase(), phone: u.phone, displayName: u.displayName });
  });
  return { usersByEmail, students: studentsSnap.docs.map((d) => ({ id: d.id, ...d.data() })) };
}

function familyOf(people: People, s: DocumentData): Recipient[] {
  const out: Recipient[] = [];
  const parentEmail = String(s.parentEmail || '').toLowerCase();
  const parentUser = parentEmail ? people.usersByEmail.get(parentEmail) : undefined;
  if (parentEmail) out.push({ uid: parentUser?.uid, email: parentEmail, phone: s.parentPhone || parentUser?.phone, name: s.parentName });
  const studentEmail = String(s.studentEmail || '').toLowerCase();
  const studentUser = studentEmail && studentEmail !== parentEmail ? people.usersByEmail.get(studentEmail) : undefined;
  // A child gets the in-app note only; email and Zalo go to the parent.
  if (studentUser) out.push({ uid: studentUser.uid, name: s.fullName });
  return out;
}

function studentsInClass(people: People, classDoc: DocumentData | undefined, classId: string) {
  const ids = new Set<string>(Array.isArray(classDoc?.studentIds) ? classDoc!.studentIds : []);
  return people.students.filter(
    (s) => s.status !== 'graduated' && (ids.has(s.id) || (Array.isArray(s.enrolledClassIds) && s.enrolledClassIds.includes(classId)))
  );
}

export async function runClassReminders(db: Firestore = adminDb, now = new Date()) {
  const tomorrow = vnDate(1, now);
  const [schedSnap, classSnap, people, prefs] = await Promise.all([
    db.collection('schedules').where('dayOfWeek', '==', tomorrow.weekday).get(),
    db.collection('classes').get(),
    loadPeople(db),
    loadPrefs(db),
  ]);
  const classes = new Map(classSnap.docs.map((d) => [d.id, d.data()]));
  let sent = 0;
  const jobs: Array<() => Promise<void>> = [];
  for (const sd of schedSnap.docs) {
    const s = sd.data();
    if (s.status === 'cancelled') continue;
    const cls = classes.get(String(s.classId));
    if (cls && cls.status === 'completed') continue;
    for (const st of studentsInClass(people, cls, String(s.classId))) {
      for (const r of familyOf(people, st)) {
        jobs.push(async () => {
          const res = await deliver(db, prefs, r, {
            kind: 'class',
            dedupeKey: `class_${tomorrow.iso}_${sd.id}_${st.id}_${r.uid || r.email}`,
            titleVi: `Nhắc lịch học ngày mai · ${s.className || 'LiLab'}`,
            titleEn: `Class tomorrow · ${s.className || 'LiLab'}`,
            bodyVi: `${st.fullName} có buổi học ${s.className || ''} vào ${VI_WEEKDAY[tomorrow.weekday] || tomorrow.weekday} (${tomorrow.iso}), ${s.startTime}–${s.endTime} tại phòng ${s.room || 'LiLab'}.${s.topicVi ? ` Chủ đề: ${s.topicVi}.` : ''}`,
            bodyEn: `${st.fullName} has ${s.className || 'class'} tomorrow (${tomorrow.weekday} ${tomorrow.iso}), ${s.startTime}–${s.endTime}, room ${s.room || 'LiLab'}.${s.topicEn ? ` Topic: ${s.topicEn}.` : ''}`,
            branchId: branchOf(s),
          });
          if (res.sent) sent += 1;
        });
      }
    }
  }
  await inBatches(jobs, 10, (j) => j());
  return { date: tomorrow.iso, sessions: schedSnap.size, sent };
}

export async function runHomeworkReminders(db: Firestore = adminDb, now = new Date()) {
  const tomorrow = vnDate(1, now);
  const [hwSnap, classSnap, people, prefs] = await Promise.all([
    db.collection('homework').where('dueDate', '==', tomorrow.iso).get(),
    db.collection('classes').get(),
    loadPeople(db),
    loadPrefs(db),
  ]);
  const classes = new Map(classSnap.docs.map((d) => [d.id, d.data()]));
  let sent = 0;
  const jobs: Array<() => Promise<void>> = [];
  for (const hd of hwSnap.docs) {
    const h = hd.data();
    if (h.status === 'closed') continue;
    for (const st of studentsInClass(people, classes.get(String(h.classId)), String(h.classId))) {
      for (const r of familyOf(people, st)) {
        jobs.push(async () => {
          const res = await deliver(db, prefs, r, {
            kind: 'homework',
            dedupeKey: `hw_${hd.id}_${st.id}_${r.uid || r.email}`,
            titleVi: `Bài tập về nhà hạn ngày mai: ${h.titleVi}`,
            titleEn: `Homework due tomorrow: ${h.titleEn}`,
            bodyVi: `${st.fullName} có bài tập "${h.titleVi}" (lớp ${h.className}) cần nộp trước ${tomorrow.iso}.${h.detailsVi ? ` ${String(h.detailsVi).slice(0, 300)}` : ''}`,
            bodyEn: `${st.fullName} has homework "${h.titleEn}" (${h.className}) due ${tomorrow.iso}.${h.detailsEn ? ` ${String(h.detailsEn).slice(0, 300)}` : ''}`,
            branchId: branchOf(h),
          });
          if (res.sent) sent += 1;
        });
      }
    }
  }
  await inBatches(jobs, 10, (j) => j());
  return { date: tomorrow.iso, homework: hwSnap.size, sent };
}

async function promoRecipients(db: Firestore, people: People, promo: DocumentData): Promise<Recipient[]> {
  const branch = promo.branchId ? String(promo.branchId) : null;
  const inBranch = (d: DocumentData) => !branch || branchOf(d) === branch;
  const seen = new Set<string>();
  const out: Recipient[] = [];
  const add = (r: Recipient) => {
    const key = (r.email || r.phone || r.uid || '').toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push(r);
  };
  if (promo.audience === 'all_parents' || promo.audience === 'active_parents') {
    for (const s of people.students) {
      if (!inBranch(s)) continue;
      if (promo.audience === 'active_parents' && s.status !== 'active') continue;
      const email = String(s.parentEmail || '').toLowerCase();
      const u = email ? people.usersByEmail.get(email) : undefined;
      if (email) add({ uid: u?.uid, email, phone: s.parentPhone || u?.phone, name: s.parentName });
    }
  }
  if (promo.audience === 'leads') {
    const snap = await db.collection('crm_contacts').get();
    snap.docs.forEach((d) => {
      const c = d.data();
      if (!inBranch(c) || c.marketingOk === false || c.lifecycleStage === 'customer') return;
      add({ email: c.email, phone: c.phone || c.zalo, name: c.fullName });
    });
  }
  if (promo.audience === 'demo_requests') {
    const snap = await db.collection('demo_requests').get();
    snap.docs.forEach((d) => {
      const r = d.data();
      if (!inBranch(r) || r.status === 'enrolled' || r.status === 'cancelled') return;
      const u = people.usersByEmail.get(String(r.parentEmail || '').toLowerCase());
      add({ uid: u?.uid, email: r.parentEmail, phone: r.parentPhone, name: r.parentName });
    });
  }
  return out;
}

export async function sendPromo(db: Firestore, promoId: string): Promise<{ sent: number; recipients: number }> {
  const ref = db.collection('promo_campaigns').doc(promoId);
  const snap = await ref.get();
  if (!snap.exists) throw new Error('Campaign not found.');
  const promo = snap.data()!;
  if (promo.status === 'sent' || promo.status === 'cancelled') return { sent: 0, recipients: 0 };
  await ref.update({ status: 'sending', updatedAt: FieldValue.serverTimestamp() });
  const [people, prefs] = await Promise.all([loadPeople(db), loadPrefs(db)]);
  const recipients = await promoRecipients(db, people, promo);
  let sent = 0;
  await inBatches(recipients, 10, async (r) => {
    const res = await deliver(db, prefs, r, {
      kind: 'promo',
      dedupeKey: `promo_${promoId}_${(r.email || r.phone || r.uid || '').toLowerCase()}`,
      titleVi: promo.titleVi,
      titleEn: promo.titleEn,
      bodyVi: `${promo.messageVi}${promo.link ? `\n${promo.link}` : ''}\n\n(Không muốn nhận khuyến mãi? Tắt trong Cài đặt tài khoản hoặc nhắn LiLab qua Zalo.)`,
      bodyEn: promo.messageEn ? `${promo.messageEn}${promo.link ? `\n${promo.link}` : ''}` : undefined,
      link: promo.link,
      branchId: promo.branchId,
    });
    if (res.sent) sent += 1;
  });
  await ref.update({ status: 'sent', sentCount: sent, sentAt: new Date().toISOString(), updatedAt: FieldValue.serverTimestamp() });
  return { sent, recipients: recipients.length };
}

export async function runScheduledPromos(db: Firestore = adminDb, now = new Date()) {
  const today = vnDate(0, now).iso;
  const snap = await db.collection('promo_campaigns').where('status', '==', 'scheduled').get();
  const due = snap.docs.filter((d) => !d.get('sendDate') || String(d.get('sendDate')) <= today);
  let sent = 0;
  for (const d of due) sent += (await sendPromo(db, d.id)).sent;
  return { campaigns: due.length, sent };
}

/** New demo sign-ups become CRM contacts + a "Demo booked" deal, once. */
export async function syncDemoRequestsToCrm(db: Firestore = adminDb) {
  const snap = await db.collection('demo_requests').where('status', '==', 'new').get();
  let created = 0;
  for (const d of snap.docs) {
    const r = d.data();
    if (r.crmContactId) continue;
    const contactId = await createCrmLeadFromDemo(db, d.id, r);
    if (contactId) created += 1;
  }
  return { created };
}

export async function createCrmLeadFromDemo(db: Firestore, demoId: string, r: DocumentData, byEmail = 'system'): Promise<string | null> {
  const email = String(r.parentEmail || '').toLowerCase();
  const existing = email ? await db.collection('crm_contacts').where('email', '==', email).limit(1).get() : null;
  let contactId: string;
  if (existing && !existing.empty) {
    contactId = existing.docs[0].id;
  } else {
    contactId = `ct_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    await db.collection('crm_contacts').doc(contactId).set({
      fullName: String(r.parentName || '').slice(0, 160),
      email,
      phone: String(r.parentPhone || ''),
      contactType: 'lead',
      lifecycleStage: 'lead',
      leadSource: 'website',
      tags: ['demo'],
      childNames: String(r.studentName || ''),
      ...(r.studentAge ? { childAge: String(r.studentAge) } : {}),
      ...(r.programTitle ? { interest: String(r.programTitle).slice(0, 200) } : {}),
      nextStep: `Demo class ${r.courseDate}`,
      nextStepDate: String(r.courseDate || ''),
      marketingOk: true,
      branchId: branchOf(r),
      notes: `Demo class requested for ${r.courseDate}${r.programTitle ? ` · ${r.programTitle}` : ''}${r.notes ? `\n${r.notes}` : ''}`.slice(0, 4000),
      createdByEmail: byEmail,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }
  await db.collection('crm_deals').doc(`dl_${demoId}`).set(
    {
      title: `Học thử · ${r.studentName}`.slice(0, 200),
      contactId,
      contactName: String(r.parentName || '').slice(0, 160),
      ...(r.programId ? { programId: String(r.programId) } : {}),
      ...(r.programTitle ? { programTitle: String(r.programTitle) } : {}),
      stage: 'trial_booked',
      amountVnd: 0,
      participants: 1,
      branchId: branchOf(r),
      nextStep: `Demo class ${r.courseDate}`,
      expectedCloseDate: String(r.courseDate || ''),
      createdByEmail: byEmail,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
  await db.collection('demo_requests').doc(demoId).update({ crmContactId: contactId, handledByEmail: byEmail, updatedAt: FieldValue.serverTimestamp() });
  return contactId;
}

// ---------------------------------------------------------------------------------------------
// Backups (Super Admin only)
// ---------------------------------------------------------------------------------------------
function backupBucket() {
  const name = process.env.LILAB_BACKUP_BUCKET;
  return name ? adminBucket().storage.bucket(name) : adminBucket();
}

function serialize(value: unknown): unknown {
  if (value instanceof Timestamp) return { __ts: value.toDate().toISOString() };
  if (Array.isArray(value)) return value.map(serialize);
  if (value && typeof value === 'object') {
    const v = value as Record<string, unknown> & { constructor?: { name?: string } };
    if (v.constructor?.name === 'DocumentReference') return { __ref: (value as { path: string }).path };
    if (v.constructor?.name === 'GeoPoint') return value;
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) out[k] = serialize(x);
    return out;
  }
  return value;
}

function deserialize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(deserialize);
  if (value && typeof value === 'object') {
    const v = value as Record<string, unknown>;
    if (typeof v.__ts === 'string' && Object.keys(v).length === 1) return Timestamp.fromDate(new Date(v.__ts));
    if (typeof v.__ref === 'string' && Object.keys(v).length === 1) return adminDb.doc(v.__ref);
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) out[k] = deserialize(x);
    return out;
  }
  return value;
}

const NOT_BACKED_UP = new Set(['backup_runs', 'notification_log', 'notifications']);
const BACKUP_KEEP_DAYS = 30;

export async function runBackup(db: Firestore = adminDb, trigger: 'schedule' | 'manual' = 'schedule', byEmail?: string) {
  const startedAt = new Date().toISOString();
  const runRef = db.collection('backup_runs').doc(`bk_${startedAt.replace(/[^0-9]/g, '').slice(0, 14)}_${trigger}`);
  await runRef.set({ startedAt, status: 'running', trigger, ...(byEmail ? { byEmail } : {}) });
  try {
    const cols = await db.listCollections();
    const dump: Record<string, Record<string, unknown>> = {};
    let docCount = 0;
    for (const c of cols) {
      if (NOT_BACKED_UP.has(c.id)) continue;
      const snap = await c.get();
      dump[c.id] = {};
      snap.docs.forEach((d) => {
        dump[c.id][d.id] = serialize(d.data());
        docCount += 1;
      });
    }
    const body = gzipSync(Buffer.from(JSON.stringify({ format: 'lilab-backup-1', createdAt: startedAt, collections: dump })));
    const objectKey = `backups/lilab-${startedAt.slice(0, 19).replace(/[:T]/g, '-')}.json.gz`;
    await backupBucket().file(objectKey).save(body, { contentType: 'application/gzip', resumable: false, metadata: { cacheControl: 'private, no-store' } });
    await runRef.update({ status: 'ok', finishedAt: new Date().toISOString(), objectKey, sizeBytes: body.length, docCount, collections: Object.keys(dump).length });
    await pruneBackups(db);
    return { ok: true, objectKey, docCount, sizeBytes: body.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await runRef.update({ status: 'failed', finishedAt: new Date().toISOString(), error: message.slice(0, 500) });
    return { ok: false, error: message };
  }
}

async function pruneBackups(db: Firestore) {
  const cutoff = new Date(Date.now() - BACKUP_KEEP_DAYS * 86400000).toISOString();
  const old = await db.collection('backup_runs').where('startedAt', '<', cutoff).get();
  for (const d of old.docs) {
    const key = d.get('objectKey');
    if (key) await backupBucket().file(String(key)).delete({ ignoreNotFound: true }).catch(() => {});
    await d.ref.delete();
  }
}

async function restoreBackup(db: Firestore, objectKey: string) {
  const [buf] = await backupBucket().file(objectKey).download();
  const parsed = JSON.parse(gunzipSync(buf).toString('utf-8')) as { format?: string; collections: Record<string, Record<string, unknown>> };
  if (parsed.format !== 'lilab-backup-1') throw new Error('Not a LiLab backup file.');
  let restored = 0;
  for (const [col, docs] of Object.entries(parsed.collections)) {
    if (NOT_BACKED_UP.has(col)) continue;
    let batch = db.batch();
    let n = 0;
    for (const [id, data] of Object.entries(docs)) {
      batch.set(db.collection(col).doc(id), deserialize(data) as DocumentData);
      n += 1;
      restored += 1;
      if (n >= 400) {
        await batch.commit();
        batch = db.batch();
        n = 0;
      }
    }
    if (n > 0) await batch.commit();
  }
  return restored;
}

// ---------------------------------------------------------------------------------------------
// ZaloPay (Gateway v2)
// ---------------------------------------------------------------------------------------------
function zaloPayConfig() {
  const appId = process.env.ZALOPAY_APP_ID;
  const key1 = process.env.ZALOPAY_KEY1;
  const key2 = process.env.ZALOPAY_KEY2;
  if (!appId || !key1 || !key2) return null;
  const base = (process.env.ZALOPAY_ENDPOINT || 'https://sb-openapi.zalopay.vn').replace(/\/+$/, '');
  return { appId, key1, key2, base, sandbox: base.includes('sb-openapi') };
}

const hmac = (key: string, data: string) => createHmac('sha256', key).update(data).digest('hex');

async function markInvoicePaidByZaloPay(db: Firestore, invoiceId: string, zpTransId: string, amount: number) {
  const ref = db.collection('invoices').doc(invoiceId);
  const snap = await ref.get();
  if (!snap.exists) return false;
  const inv = snap.data()!;
  if (inv.status === 'paid') return true;
  if (Number(inv.amountVnd) !== Number(amount)) {
    console.warn(`ZaloPay amount mismatch for ${invoiceId}: ${amount} vs ${inv.amountVnd}`);
    return false;
  }
  await ref.update({
    status: 'paid',
    paymentMethod: 'zalopay',
    paymentReference: `ZP-${zpTransId}`.slice(0, 80),
    zaloPayTransId: String(zpTransId).slice(0, 80),
    paidAt: new Date().toISOString(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  const prefs = await loadPrefs(db);
  const parentUid = inv.parentUid ? String(inv.parentUid) : undefined;
  await deliver(db, prefs, { uid: parentUid, email: inv.parentEmail }, {
    kind: 'payment',
    dedupeKey: `paid_${invoiceId}`,
    titleVi: `Đã nhận học phí ${inv.invoiceNumber}`,
    titleEn: `Payment received ${inv.invoiceNumber}`,
    bodyVi: `LiLab đã nhận ${new Intl.NumberFormat('vi-VN').format(amount)} đ qua ZaloPay cho ${inv.studentName} (${inv.programTitle}). Cảm ơn quý phụ huynh!`,
    bodyEn: `LiLab received ${new Intl.NumberFormat('vi-VN').format(amount)} VND via ZaloPay for ${inv.studentName} (${inv.programTitle}). Thank you!`,
    branchId: branchOf(inv),
  });
  return true;
}

// ---------------------------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------------------------
function cronAuthorized(req: express.Request) {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret) && req.header('authorization') === `Bearer ${secret}`;
}

const VALID_ID = /^[a-zA-Z0-9_-]{1,128}$/;
const FILE_FOLDERS = ['contracts', 'curriculum', 'policies', 'marketing', 'finance', 'hr', 'forms', 'other'];

export function registerV21Routes(app: express.Express, appUrl: () => string) {
  // Which optional services are set up (shown on admin screens; no secrets).
  app.get('/api/v21/status', requireAuth, async (req: AuthRequest, res) => {
    const caller = await getCaller(req);
    if (!caller.isAdmin && !caller.isBranchAdmin) return res.status(403).json({ error: 'Admins only.' });
    const zp = zaloPayConfig();
    res.json({ ...deliveryChannels(), zaloPaySandbox: zp?.sandbox ?? null, cron: Boolean(process.env.CRON_SECRET) });
  });

  // ---- Branches ----
  app.post('/api/admin/branches/backfill', requireAuth, async (req: AuthRequest, res) => {
    try {
      const caller = await getCaller(req);
      if (!caller.isSuperAdmin) return res.status(403).json({ error: 'Only a Super Admin can do this.' });
      const updated = await backfillBranchIds();
      res.json({ ok: true, updated });
    } catch (err) {
      console.error('backfill failed', err);
      res.status(500).json({ error: 'Could not update older records.' });
    }
  });

  // ---- Demo requests -> CRM ----
  app.post('/api/admin/demo-requests/:id/to-crm', requireAuth, async (req: AuthRequest, res) => {
    try {
      const caller = await getCaller(req);
      const id = String(req.params.id || '');
      if (!VALID_ID.test(id)) return res.status(400).json({ error: 'Unknown request.' });
      const snap = await adminDb.collection('demo_requests').doc(id).get();
      if (!snap.exists) return res.status(404).json({ error: 'Not found.' });
      if (!canManageBranch(caller, branchOf(snap.data()))) return res.status(403).json({ error: 'Not your branch.' });
      const contactId = await createCrmLeadFromDemo(adminDb, id, snap.data()!, caller.email);
      res.json({ ok: true, contactId });
    } catch (err) {
      console.error('demo to crm failed', err);
      res.status(500).json({ error: 'Could not add this family to the CRM.' });
    }
  });

  // ---- ZaloPay ----
  app.get('/api/payments/zalopay/enabled', (_req, res) => {
    const zp = zaloPayConfig();
    res.json({ enabled: Boolean(zp), sandbox: zp?.sandbox ?? false });
  });

  app.post('/api/payments/zalopay/create', requireAuth, async (req: AuthRequest, res) => {
    try {
      const zp = zaloPayConfig();
      if (!zp) return res.status(503).json({ error: 'ZaloPay is not set up yet. Please pay by bank QR.' });
      const caller = await getCaller(req);
      const invoiceId = String(req.body?.invoiceId || '');
      if (!VALID_ID.test(invoiceId)) return res.status(400).json({ error: 'Unknown invoice.' });
      const ref = adminDb.collection('invoices').doc(invoiceId);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ error: 'Invoice not found.' });
      const inv = snap.data()!;
      const isPayer =
        String(inv.parentEmail || '').toLowerCase() === caller.email || (inv.parentUid && inv.parentUid === caller.uid);
      if (!isPayer && !canManageBranch(caller, branchOf(inv))) return res.status(403).json({ error: 'This invoice is not yours.' });
      if (inv.status === 'paid') return res.status(400).json({ error: 'This invoice is already paid.' });
      const amount = Math.round(Number(inv.amountVnd) || 0);
      if (amount < 1000) return res.status(400).json({ error: 'Invalid amount.' });

      const ymd = vnDate(0).iso.slice(2).replace(/-/g, '');
      const appTransId = `${ymd}_${invoiceId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20)}${Date.now().toString().slice(-6)}`;
      const appTime = Date.now();
      const appUser = (caller.uid || 'lilab').slice(0, 50);
      const embedData = JSON.stringify({ redirecturl: `${appUrl()}/?zalopay=return&invoice=${encodeURIComponent(invoiceId)}`, invoiceId });
      const item = JSON.stringify([{ itemid: invoiceId, itemname: String(inv.programTitle || 'LiLab tuition').slice(0, 100), itemprice: amount, itemquantity: 1 }]);
      const params: Record<string, string | number> = {
        app_id: Number(zp.appId),
        app_user: appUser,
        app_trans_id: appTransId,
        app_time: appTime,
        amount,
        item,
        embed_data: embedData,
        description: `LiLab - Hoc phi ${inv.invoiceNumber} - ${String(inv.studentName || '').slice(0, 40)}`,
        bank_code: '',
        callback_url: `${appUrl()}/api/payments/zalopay/callback`,
      };
      params.mac = hmac(zp.key1, [zp.appId, appTransId, appUser, amount, appTime, embedData, item].join('|'));
      const r = await fetch(`${zp.base}/v2/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString(),
      });
      const data = (await r.json().catch(() => ({}))) as { return_code?: number; order_url?: string; return_message?: string; sub_return_message?: string };
      if (data.return_code !== 1 || !data.order_url) {
        console.warn('ZaloPay create failed', data);
        return res.status(502).json({ error: 'ZaloPay could not create the payment. Try again or pay by bank QR.' });
      }
      await ref.update({ zaloPayAppTransId: appTransId, updatedAt: FieldValue.serverTimestamp() });
      res.json({ ok: true, orderUrl: data.order_url, appTransId, sandbox: zp.sandbox });
    } catch (err) {
      console.error('zalopay create error', err);
      res.status(500).json({ error: 'Could not start ZaloPay.' });
    }
  });

  // ZaloPay calls this when a payment succeeds. Verified with key2; no sign-in.
  app.post('/api/payments/zalopay/callback', async (req, res) => {
    const zp = zaloPayConfig();
    if (!zp) return res.json({ return_code: 0, return_message: 'not configured' });
    try {
      const dataStr = String(req.body?.data || '');
      const mac = String(req.body?.mac || '');
      if (!dataStr || hmac(zp.key2, dataStr) !== mac) return res.json({ return_code: -1, return_message: 'mac not equal' });
      const data = JSON.parse(dataStr) as { app_trans_id: string; zp_trans_id: number | string; amount: number; embed_data?: string };
      let invoiceId = '';
      try {
        invoiceId = String(JSON.parse(data.embed_data || '{}').invoiceId || '');
      } catch {
        invoiceId = '';
      }
      if (!VALID_ID.test(invoiceId)) {
        const q = await adminDb.collection('invoices').where('zaloPayAppTransId', '==', data.app_trans_id).limit(1).get();
        invoiceId = q.empty ? '' : q.docs[0].id;
      }
      if (!invoiceId) return res.json({ return_code: 0, return_message: 'invoice not found' });
      const ok = await markInvoicePaidByZaloPay(adminDb, invoiceId, String(data.zp_trans_id), Number(data.amount));
      res.json({ return_code: ok ? 1 : 0, return_message: ok ? 'success' : 'not updated' });
    } catch (err) {
      console.error('zalopay callback error', err);
      // 0 = ZaloPay retries the callback later
      res.json({ return_code: 0, return_message: 'error' });
    }
  });

  // Checks a payment directly with ZaloPay (if the callback was missed) and records it.
  app.post('/api/payments/zalopay/status', requireAuth, async (req: AuthRequest, res) => {
    try {
      const zp = zaloPayConfig();
      if (!zp) return res.status(503).json({ error: 'ZaloPay is not set up.' });
      const caller = await getCaller(req);
      const invoiceId = String(req.body?.invoiceId || '');
      if (!VALID_ID.test(invoiceId)) return res.status(400).json({ error: 'Unknown invoice.' });
      const snap = await adminDb.collection('invoices').doc(invoiceId).get();
      if (!snap.exists) return res.status(404).json({ error: 'Invoice not found.' });
      const inv = snap.data()!;
      const isPayer = String(inv.parentEmail || '').toLowerCase() === caller.email || inv.parentUid === caller.uid;
      if (!isPayer && !canManageBranch(caller, branchOf(inv))) return res.status(403).json({ error: 'This invoice is not yours.' });
      if (inv.status === 'paid') return res.json({ status: 'paid' });
      if (!inv.zaloPayAppTransId) return res.json({ status: 'not_started' });
      const appTransId = String(inv.zaloPayAppTransId);
      const r = await fetch(`${zp.base}/v2/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ app_id: zp.appId, app_trans_id: appTransId, mac: hmac(zp.key1, `${zp.appId}|${appTransId}|${zp.key1}`) }).toString(),
      });
      const data = (await r.json().catch(() => ({}))) as { return_code?: number; zp_trans_id?: number; amount?: number };
      if (data.return_code === 1) {
        await markInvoicePaidByZaloPay(adminDb, invoiceId, String(data.zp_trans_id || ''), Number(data.amount || inv.amountVnd));
        return res.json({ status: 'paid' });
      }
      res.json({ status: data.return_code === 3 ? 'processing' : 'unpaid' });
    } catch (err) {
      console.error('zalopay status error', err);
      res.status(500).json({ error: 'Could not check the payment.' });
    }
  });

  // ---- Automations ----
  // Vercel Cron calls this with "Authorization: Bearer $CRON_SECRET".
  app.get('/api/cron/daily', async (req, res) => {
    if (!cronAuthorized(req)) return res.status(401).json({ error: 'Unauthorized.' });
    const task = String(req.query.task || 'all');
    const out: Record<string, unknown> = {};
    const step = async (name: string, fn: () => Promise<unknown>) => {
      try {
        out[name] = await fn();
      } catch (err) {
        console.error(`cron ${name} failed`, err);
        out[name] = { error: err instanceof Error ? err.message : String(err) };
      }
    };
    if (task === 'all' || task === 'reminders') {
      await step('branches', () => backfillBranchIds());
      await step('demoToCrm', () => syncDemoRequestsToCrm());
      await step('classReminders', () => runClassReminders());
      await step('homeworkReminders', () => runHomeworkReminders());
      await step('promos', () => runScheduledPromos());
    }
    if (task === 'all' || task === 'backup') {
      await step('backup', () => runBackup(adminDb, 'schedule'));
    }
    res.json({ ok: true, task, ...out });
  });

  app.post('/api/admin/automation/run', requireAuth, async (req: AuthRequest, res) => {
    try {
      const caller = await getCaller(req);
      if (!caller.isAdmin) return res.status(403).json({ error: 'Admins only.' });
      const which = String(req.body?.task || '');
      if (which === 'class') return res.json(await runClassReminders());
      if (which === 'homework') return res.json(await runHomeworkReminders());
      if (which === 'promos') return res.json(await runScheduledPromos());
      if (which === 'demo') return res.json(await syncDemoRequestsToCrm());
      return res.status(400).json({ error: 'Unknown task.' });
    } catch (err) {
      console.error('automation run failed', err);
      res.status(500).json({ error: 'The run failed. Check the server log.' });
    }
  });

  app.post('/api/admin/promos/:id/send', requireAuth, async (req: AuthRequest, res) => {
    try {
      const caller = await getCaller(req);
      const id = String(req.params.id || '');
      if (!VALID_ID.test(id)) return res.status(400).json({ error: 'Unknown campaign.' });
      const snap = await adminDb.collection('promo_campaigns').doc(id).get();
      if (!snap.exists) return res.status(404).json({ error: 'Not found.' });
      const promoBranch = snap.get('branchId') ? String(snap.get('branchId')) : null;
      if (!(caller.isAdmin || (caller.isBranchAdmin && promoBranch === caller.branchId))) {
        return res.status(403).json({ error: 'Not your branch.' });
      }
      res.json({ ok: true, ...(await sendPromo(adminDb, id)) });
    } catch (err) {
      console.error('promo send failed', err);
      res.status(500).json({ error: 'Could not send this campaign.' });
    }
  });

  // ---- Backups (Super Admin only) ----
  app.post('/api/admin/backups/run', requireAuth, async (req: AuthRequest, res) => {
    const caller = await getCaller(req);
    if (!caller.isSuperAdmin) return res.status(403).json({ error: 'Only a Super Admin can run backups.' });
    const result = await runBackup(adminDb, 'manual', caller.email);
    if (!result.ok) return res.status(500).json({ error: 'The backup failed. Check that the storage bucket exists.' });
    res.json(result);
  });

  app.get('/api/admin/backups/:id/download', requireAuth, async (req: AuthRequest, res) => {
    try {
      const caller = await getCaller(req);
      if (!caller.isSuperAdmin) return res.status(403).json({ error: 'Only a Super Admin can download backups.' });
      const id = String(req.params.id || '');
      if (!VALID_ID.test(id)) return res.status(400).json({ error: 'Unknown backup.' });
      const run = await adminDb.collection('backup_runs').doc(id).get();
      const key = run.exists ? String(run.get('objectKey') || '') : '';
      if (!key) return res.status(404).json({ error: 'Backup file not found.' });
      const [buf] = await backupBucket().file(key).download();
      res.setHeader('Content-Type', 'application/gzip');
      res.setHeader('Content-Disposition', `attachment; filename="${key.split('/').pop()}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(buf);
    } catch (err) {
      console.error('backup download failed', err);
      res.status(500).json({ error: 'Could not download this backup.' });
    }
  });

  app.post('/api/admin/backups/:id/restore', requireAuth, async (req: AuthRequest, res) => {
    try {
      const caller = await getCaller(req);
      if (!caller.isSuperAdmin) return res.status(403).json({ error: 'Only a Super Admin can restore backups.' });
      if (req.body?.confirm !== 'RESTORE') return res.status(400).json({ error: 'Type RESTORE to confirm.' });
      const id = String(req.params.id || '');
      if (!VALID_ID.test(id)) return res.status(400).json({ error: 'Unknown backup.' });
      const run = await adminDb.collection('backup_runs').doc(id).get();
      const key = run.exists ? String(run.get('objectKey') || '') : '';
      if (!key) return res.status(404).json({ error: 'Backup file not found.' });
      // A safety copy of today's data first, so a restore can itself be undone.
      const safety = await runBackup(adminDb, 'manual', `${caller.email} (before restore)`);
      if (!safety.ok) return res.status(500).json({ error: 'Could not take a safety backup first, so nothing was restored.' });
      const restored = await restoreBackup(adminDb, key);
      await adminDb.collection('security_audit').add({
        action: 'backup_restore',
        byUid: caller.uid,
        byEmail: caller.email,
        reason: `Restored ${key} (${restored} records). Safety copy: ${safety.objectKey}`,
        at: new Date().toISOString(),
      });
      res.json({ ok: true, restored, safetyBackup: safety.objectKey });
    } catch (err) {
      console.error('restore failed', err);
      res.status(500).json({ error: 'The restore failed. Your safety backup is in the list.' });
    }
  });

  // ---- Master files ----
  app.post('/api/files/upload', requireAuth, async (req: AuthRequest, res) => {
    try {
      const caller = await getCaller(req);
      if (!caller.isAdmin && !caller.isBranchAdmin) return res.status(403).json({ error: 'Admins only.' });
      const b = req.body ?? {};
      const title = String(b.title || '').trim().slice(0, 200);
      const folder = FILE_FOLDERS.includes(b.folder) ? String(b.folder) : 'other';
      const fileName = String(b.fileName || 'file').replace(/[^\w.\- ()]/g, '_').slice(0, 200);
      const mimeType = String(b.mimeType || 'application/octet-stream').slice(0, 120);
      let branchId = String(b.branchId || HQ);
      if (caller.isBranchAdmin) branchId = caller.branchId || HQ;
      if (branchId !== 'all' && !VALID_ID.test(branchId)) return res.status(400).json({ error: 'Unknown branch.' });
      if (!title) return res.status(400).json({ error: 'Add a title.' });
      const buf = Buffer.from(String(b.contentBase64 || ''), 'base64');
      if (!buf.length) return res.status(400).json({ error: 'The file is empty.' });
      if (buf.length > 10 * 1024 * 1024) return res.status(413).json({ error: 'Files up to 10 MB.' });
      const id = `mf_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
      const storageKey = `master-files/${id}/${fileName}`;
      await adminBucket().file(storageKey).save(buf, { contentType: mimeType, resumable: false, metadata: { cacheControl: 'private, no-store' } });
      const docData = {
        title,
        folder,
        ...(b.description ? { description: String(b.description).slice(0, 1000) } : {}),
        storageKey,
        fileName,
        mimeType,
        sizeBytes: buf.length,
        branchId,
        visibleToTeachers: Boolean(b.visibleToTeachers),
        tags: Array.isArray(b.tags) ? b.tags.slice(0, 10).map((t: unknown) => String(t).slice(0, 40)) : [],
        uploadedByUid: caller.uid,
        uploadedByEmail: caller.email,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };
      await adminDb.collection('master_files').doc(id).set(docData);
      res.json({ ok: true, id });
    } catch (err) {
      console.error('file upload failed', err);
      res.status(500).json({ error: 'Could not upload this file.' });
    }
  });

  const canSeeFile = (caller: Caller, f: DocumentData) =>
    caller.isAdmin ||
    (caller.isBranchAdmin && (f.branchId === 'all' || f.branchId === caller.branchId)) ||
    ((caller.role === 'teacher' || caller.isBranchAdmin) && f.visibleToTeachers === true);

  app.get('/api/files/:id/download', requireAuth, async (req: AuthRequest, res) => {
    try {
      const caller = await getCaller(req);
      const id = String(req.params.id || '');
      if (!VALID_ID.test(id)) return res.status(400).json({ error: 'Unknown file.' });
      const snap = await adminDb.collection('master_files').doc(id).get();
      if (!snap.exists) return res.status(404).json({ error: 'File not found.' });
      const f = snap.data()!;
      if (!canSeeFile(caller, f)) return res.status(403).json({ error: 'You can’t open this file.' });
      const [buf] = await adminBucket().file(String(f.storageKey)).download();
      res.setHeader('Content-Type', String(f.mimeType || 'application/octet-stream'));
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(String(f.fileName || 'file'))}`);
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(buf);
    } catch (err) {
      console.error('file download failed', err);
      res.status(500).json({ error: 'Could not download this file.' });
    }
  });

  app.delete('/api/files/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const caller = await getCaller(req);
      const id = String(req.params.id || '');
      if (!VALID_ID.test(id)) return res.status(400).json({ error: 'Unknown file.' });
      const ref = adminDb.collection('master_files').doc(id);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ error: 'File not found.' });
      const f = snap.data()!;
      if (!(caller.isAdmin || (caller.isBranchAdmin && f.branchId === caller.branchId))) return res.status(403).json({ error: 'Not your branch.' });
      await adminBucket().file(String(f.storageKey)).delete({ ignoreNotFound: true }).catch(() => {});
      await ref.delete();
      res.json({ ok: true });
    } catch (err) {
      console.error('file delete failed', err);
      res.status(500).json({ error: 'Could not delete this file.' });
    }
  });
}
