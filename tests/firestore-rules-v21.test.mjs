/**
 * V2.1 rules tests: branches and Branch Admins, demo sign-ups, teacher reviews, homework,
 * notifications, master files and backups.
 * Runs in the same emulator session as tests/firestore-rules.test.mjs (see package.json test:rules).
 */
import { after, before, beforeEach, describe, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';

let env;
const T = new Date('2026-01-01T00:00:00Z');
const people = {
  owner: { uid: 'owner1', email: 'nicktrieu@gmail.com' },
  admin: { uid: 'admin1', email: 'office@lilab.example' },
  baHq: { uid: 'baHq', email: 'hq.manager@lilab.example' },
  baTd: { uid: 'baTd', email: 'td.manager@lilab.example' },
  teacher: { uid: 'teach1', email: 'teacher@lilab.example' },
  parentA: { uid: 'parentA', email: 'a@family.example' },
};
const as = (p) => env.authenticatedContext(p.uid, { email: p.email, email_verified: true }).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const userDoc = (p, role, extra = {}) => ({ uid: p.uid, email: p.email, displayName: p.uid, role, preferredLang: 'vi', status: 'active', createdAt: T, updatedAt: T, ...extra });
const student = (parent, branchId) => ({
  fullName: `Child of ${parent.uid}`,
  parentName: parent.uid,
  parentEmail: parent.email,
  parentUid: parent.uid,
  age: 8,
  gender: 'girl',
  cefrLevel: 'A1 Movers',
  cefrModifier: 'standard',
  enrolledClassIds: [],
  assignedTeacherEmails: [],
  status: 'active',
  adminUids: [],
  ...(branchId ? { branchId } : {}),
  createdAt: T,
  updatedAt: T,
});
const demo = (extra = {}) => ({
  studentName: 'Bé An',
  parentName: 'Chị Lan',
  parentEmail: 'lan@family.example',
  parentPhone: '0907123456',
  courseDate: '2026-12-20',
  branchId: 'hq',
  status: 'new',
  createdAt: serverTimestamp(),
  ...extra,
});

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-lilab-v21', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
after(async () => env?.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', people.admin.uid), userDoc(people.admin, 'admin'));
    await setDoc(doc(db, 'users', people.baHq.uid), userDoc(people.baHq, 'branch_admin', { branchId: 'hq' }));
    await setDoc(doc(db, 'users', people.baTd.uid), userDoc(people.baTd, 'branch_admin', { branchId: 'thaodien' }));
    await setDoc(doc(db, 'users', people.teacher.uid), userDoc(people.teacher, 'teacher'));
    await setDoc(doc(db, 'users', people.parentA.uid), userDoc(people.parentA, 'parent'));
    await setDoc(doc(db, 'branches', 'hq'), { name: 'HQ', status: 'active', isHq: true });
    await setDoc(doc(db, 'branches', 'thaodien'), { name: 'Thảo Điền', status: 'active' });
    await setDoc(doc(db, 'students', 'kidHq'), student(people.parentA, 'hq'));
    await setDoc(doc(db, 'students', 'kidTd'), student(people.parentA, 'thaodien'));
    await setDoc(doc(db, 'students', 'kidLegacy'), student(people.parentA));
    await setDoc(doc(db, 'backup_runs', 'b1'), { startedAt: '2026-01-01', status: 'ok', trigger: 'schedule' });
    await setDoc(doc(db, 'notifications', 'n1'), { recipientUid: people.parentA.uid, kind: 'class', titleVi: 'x', bodyVi: 'y' });
    await setDoc(doc(db, 'teacher_reviews', 'r1'), {
      teacherId: 't1', teacherEmail: people.teacher.email, teacherName: 'T', reviewDate: '2026-01-01', scores: { punctuality: 5 }, overall: 4,
      sharedWithTeacher: true, reviewerUid: people.admin.uid, reviewerEmail: people.admin.email, branchId: 'hq', createdAt: T, updatedAt: T,
    });
    await setDoc(doc(db, 'master_files', 'f1'), {
      title: 'Contract', folder: 'contracts', storageKey: 'master-files/f1/a.pdf', fileName: 'a.pdf', mimeType: 'application/pdf', sizeBytes: 10,
      branchId: 'thaodien', visibleToTeachers: false, uploadedByUid: people.admin.uid, createdAt: T, updatedAt: T,
    });
  });
});

describe('branch admins', () => {
  test('see their own branch only', async () => {
    await assertSucceeds(getDoc(doc(as(people.baTd), 'students', 'kidTd')));
    await assertFails(getDoc(doc(as(people.baTd), 'students', 'kidHq')));
    await assertFails(getDoc(doc(as(people.baTd), 'students', 'kidLegacy')));
    // a record with no branch belongs to HQ
    await assertSucceeds(getDoc(doc(as(people.baHq), 'students', 'kidLegacy')));
  });
  test('list only with a filter on their branch', async () => {
    const db = as(people.baTd);
    await assertSucceeds(getDocs(query(collection(db, 'students'), where('branchId', '==', 'thaodien'))));
    await assertFails(getDocs(query(collection(db, 'students'), where('branchId', '==', 'hq'))));
    await assertFails(getDocs(collection(db, 'students')));
  });
  test('create records in their branch, never in another', async () => {
    const db = as(people.baTd);
    const base = { ...student(people.parentA), createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
    await assertSucceeds(setDoc(doc(db, 'students', 'newTd'), { ...base, branchId: 'thaodien' }));
    await assertFails(setDoc(doc(db, 'students', 'newHq'), { ...base, branchId: 'hq' }));
    await assertFails(setDoc(doc(db, 'students', 'newNone'), base));
  });
  test('cannot move a record out of their branch', async () => {
    await assertFails(updateDoc(doc(as(people.baTd), 'students', 'kidTd'), { branchId: 'hq', updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(as(people.baTd), 'students', 'kidTd'), { activitiesNote: 'ok', updatedAt: serverTimestamp() }));
  });
  test('cannot grant admin roles, edit branches or read backups', async () => {
    await assertFails(updateDoc(doc(as(people.baTd), 'users', people.teacher.uid), { role: 'admin', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(people.baTd), 'users', people.baTd.uid), { branchId: 'hq', updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as(people.baTd), 'branches', 'x'), { name: 'X', status: 'active' }));
    await assertFails(getDocs(collection(as(people.baTd), 'backup_runs')));
    await assertFails(getDocs(collection(as(people.baTd), 'payables')));
  });
  test('an ordinary admin cannot make someone a branch admin; a super admin can', async () => {
    await assertFails(updateDoc(doc(as(people.admin), 'users', people.teacher.uid), { role: 'branch_admin', branchId: 'hq', updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(as(people.owner), 'users', people.teacher.uid), { role: 'branch_admin', branchId: 'hq', updatedAt: serverTimestamp() }));
  });
  test('a branch admin profile must name a branch', async () => {
    await assertFails(updateDoc(doc(as(people.owner), 'users', people.teacher.uid), { role: 'branch_admin', updatedAt: serverTimestamp() }));
  });
});

describe('branches', () => {
  test('anyone can read branch names; only a super admin edits them', async () => {
    await assertSucceeds(getDocs(collection(anon(), 'branches')));
    await assertFails(setDoc(doc(as(people.admin), 'branches', 'q1'), { name: 'Q1', status: 'active' }));
    await assertSucceeds(setDoc(doc(as(people.owner), 'branches', 'q1'), { name: 'Q1', status: 'active' }));
    await assertFails(deleteDoc(doc(as(people.owner), 'branches', 'hq')));
  });
});

describe('demo class sign-ups', () => {
  test('a visitor can book a demo with valid details', async () => {
    await assertSucceeds(setDoc(doc(anon(), 'demo_requests', 'd1'), demo()));
  });
  test('bad or forged sign-ups are refused', async () => {
    await assertFails(setDoc(doc(anon(), 'demo_requests', 'd2'), demo({ parentEmail: 'not-an-email' })));
    await assertFails(setDoc(doc(anon(), 'demo_requests', 'd3'), demo({ status: 'enrolled' })));
    await assertFails(setDoc(doc(anon(), 'demo_requests', 'd4'), demo({ branchId: 'nowhere' })));
    await assertFails(setDoc(doc(anon(), 'demo_requests', 'd5'), demo({ courseDate: 'next week' })));
  });
  test('visitors cannot read sign-ups; the branch admin can', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'demo_requests', 'd6'), { ...demo(), createdAt: T }));
    await assertFails(getDoc(doc(anon(), 'demo_requests', 'd6')));
    await assertFails(getDoc(doc(as(people.parentA), 'demo_requests', 'd6')));
    await assertSucceeds(getDoc(doc(as(people.baHq), 'demo_requests', 'd6')));
    await assertFails(getDoc(doc(as(people.baTd), 'demo_requests', 'd6')));
  });
});

describe('teacher reviews', () => {
  test('a teacher reads reviews shared with them; parents cannot', async () => {
    await assertSucceeds(getDoc(doc(as(people.teacher), 'teacher_reviews', 'r1')));
    await assertSucceeds(
      getDocs(query(collection(as(people.teacher), 'teacher_reviews'), where('teacherEmail', '==', people.teacher.email), where('sharedWithTeacher', '==', true)))
    );
    await assertFails(getDoc(doc(as(people.parentA), 'teacher_reviews', 'r1')));
  });
  test('a teacher cannot write a review', async () => {
    await assertFails(
      setDoc(doc(as(people.teacher), 'teacher_reviews', 'r2'), {
        teacherId: 't1', teacherEmail: people.teacher.email, teacherName: 'T', reviewDate: '2026-01-02', scores: {}, overall: 5,
        reviewerUid: people.teacher.uid, reviewerEmail: people.teacher.email, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });
});

describe('notifications', () => {
  test('only the recipient reads and marks read; nobody writes one from the app', async () => {
    await assertSucceeds(getDoc(doc(as(people.parentA), 'notifications', 'n1')));
    await assertFails(getDoc(doc(as(people.teacher), 'notifications', 'n1')));
    await assertSucceeds(updateDoc(doc(as(people.parentA), 'notifications', 'n1'), { readAt: '2026-12-06T10:00:00Z' }));
    await assertFails(updateDoc(doc(as(people.parentA), 'notifications', 'n1'), { titleVi: 'hacked' }));
    await assertFails(setDoc(doc(as(people.admin), 'notifications', 'n2'), { recipientUid: people.parentA.uid }));
  });
});

describe('master files', () => {
  test('visible to admins and the owning branch, not other branches or teachers', async () => {
    await assertSucceeds(getDoc(doc(as(people.admin), 'master_files', 'f1')));
    await assertSucceeds(getDoc(doc(as(people.baTd), 'master_files', 'f1')));
    await assertFails(getDoc(doc(as(people.baHq), 'master_files', 'f1')));
    await assertFails(getDoc(doc(as(people.teacher), 'master_files', 'f1')));
  });
});

describe('backups', () => {
  test('only a super admin can see backup runs', async () => {
    await assertSucceeds(getDocs(collection(as(people.owner), 'backup_runs')));
    await assertFails(getDocs(collection(as(people.admin), 'backup_runs')));
    await assertFails(setDoc(doc(as(people.owner), 'backup_runs', 'b2'), { status: 'ok' }));
  });
});

describe('student learning tools (enabledModules)', () => {
  test('admin and own-branch admin can choose tools; parent cannot', async () => {
    await assertSucceeds(updateDoc(doc(as(people.admin), 'students', 'kidHq'), { enabledModules: ['speaking', 'vocabulary'], updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(as(people.baHq), 'students', 'kidHq'), { enabledModules: [], updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(people.baTd), 'students', 'kidHq'), { enabledModules: ['studio'], updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(people.parentA), 'students', 'kidHq'), { enabledModules: ['studio'], updatedAt: serverTimestamp() }));
  });
  test('rejects an oversized or wrong-type list', async () => {
    await assertFails(updateDoc(doc(as(people.admin), 'students', 'kidHq'), { enabledModules: 'studio', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(people.admin), 'students', 'kidHq'), { enabledModules: Array.from({ length: 13 }, (_, i) => `m${i}`), updatedAt: serverTimestamp() }));
  });
});
