/**
 * Firestore security rules tests: each person reaches only their own data.
 *
 * Runs against the Firestore emulator:
 *   npx firebase-tools@14 emulators:exec --only firestore --project demo-lilab "node --test tests/firestore-rules.test.mjs"
 * (CI runs exactly this; see .github/workflows/ci.yml.)
 */
import { after, before, beforeEach, describe, test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

const PROJECT = 'demo-lilab';
let env;

const people = {
  superAdmin: { uid: 'super1', email: 'nicktrieu@gmail.com' },
  admin: { uid: 'admin1', email: 'office@lilab.example' },
  teacher: { uid: 'teach1', email: 'teacher@lilab.example' },
  parentA: { uid: 'parentA', email: 'a@family.example' },
  parentB: { uid: 'parentB', email: 'b@family.example' },
  pending: { uid: 'pend1', email: 'new@family.example' },
};

const as = (p, { verified = true } = {}) =>
  env.authenticatedContext(p.uid, { email: p.email, email_verified: verified }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

const T = new Date('2026-01-01T00:00:00Z');
const userDoc = (p, role, status = 'active') => ({
  uid: p.uid,
  email: p.email,
  displayName: p.uid,
  role,
  preferredLang: 'vi',
  status,
  createdAt: T,
  updatedAt: T,
});
const student = (parent, teacherEmails = []) => ({
  fullName: `Child of ${parent.uid}`,
  parentName: parent.uid,
  parentEmail: parent.email,
  parentUid: parent.uid,
  age: 8,
  gender: 'girl',
  cefrLevel: 'Pre-A1',
  cefrModifier: 'standard',
  enrolledClassIds: [],
  assignedTeacherEmails: teacherEmails,
  status: 'active',
  adminUids: [],
  createdAt: T,
  updatedAt: T,
});
const invoice = (parent, studentId) => ({
  invoiceNumber: `INV-${parent.uid}`,
  studentId,
  studentName: 'x',
  parentEmail: parent.email,
  parentUid: parent.uid,
  programTitle: 'Foundation',
  amountVnd: 2000000,
  dueDate: '2026-02-01',
  status: 'pending',
  paymentMethod: 'unselected',
  adminUids: [],
  createdAt: T,
  updatedAt: T,
});

before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

after(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', people.admin.uid), userDoc(people.admin, 'admin'));
    await setDoc(doc(db, 'users', people.teacher.uid), userDoc(people.teacher, 'teacher'));
    await setDoc(doc(db, 'users', people.parentA.uid), userDoc(people.parentA, 'parent'));
    await setDoc(doc(db, 'users', people.parentB.uid), userDoc(people.parentB, 'parent'));
    await setDoc(doc(db, 'users', people.pending.uid), userDoc(people.pending, 'parent', 'pending'));
    await setDoc(doc(db, 'students', 'kidA'), student(people.parentA, [people.teacher.email]));
    await setDoc(doc(db, 'students', 'kidB'), student(people.parentB));
    await setDoc(doc(db, 'students', 'kidP'), student(people.pending));
    await setDoc(doc(db, 'invoices', 'invA'), invoice(people.parentA, 'kidA'));
    await setDoc(doc(db, 'invoices', 'invB'), invoice(people.parentB, 'kidB'));
    await setDoc(doc(db, 'crm_contacts', 'c1'), { fullName: 'Lead', createdByEmail: people.admin.email });
    await setDoc(doc(db, 'crm_audit', 'a1'), { action: 'create', collection: 'crm_contacts', byEmail: people.admin.email, at: '2026-01-01' });
  });
});

describe('signed-out visitors', () => {
  test('cannot read any private record', async () => {
    await assertFails(getDoc(doc(anon(), 'users', people.parentA.uid)));
    await assertFails(getDoc(doc(anon(), 'students', 'kidA')));
    await assertFails(getDoc(doc(anon(), 'invoices', 'invA')));
    await assertFails(getDoc(doc(anon(), 'crm_contacts', 'c1')));
  });
  test('cannot write anywhere, including unknown collections', async () => {
    await assertFails(setDoc(doc(anon(), 'anything', 'x'), { a: 1 }));
    await assertFails(setDoc(doc(as(people.parentA), 'anything', 'x'), { a: 1 }));
  });
});

describe('user profiles', () => {
  test('a parent reads their own profile but not another parent’s', async () => {
    await assertSucceeds(getDoc(doc(as(people.parentA), 'users', people.parentA.uid)));
    await assertFails(getDoc(doc(as(people.parentA), 'users', people.parentB.uid)));
  });
  test('only admins can list profiles', async () => {
    await assertFails(getDocs(collection(as(people.parentA), 'users')));
    await assertFails(getDocs(collection(as(people.teacher), 'users')));
    await assertSucceeds(getDocs(collection(as(people.admin), 'users')));
  });
  test('a parent can change their name and phone', async () => {
    await assertSucceeds(
      updateDoc(doc(as(people.parentA), 'users', people.parentA.uid), {
        displayName: 'Lan',
        phone: '0907000000',
        updatedAt: serverTimestamp(),
      })
    );
  });
  test('nobody can promote themselves or approve their own account', async () => {
    await assertFails(updateDoc(doc(as(people.parentA), 'users', people.parentA.uid), { role: 'admin', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(people.pending), 'users', people.pending.uid), { status: 'active', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(people.teacher), 'users', people.teacher.uid), { role: 'super_admin', updatedAt: serverTimestamp() }));
  });
  test('self-registration starts as a pending parent or student, never staff', async () => {
    const newbie = { uid: 'newbie', email: 'newbie@family.example' };
    const base = { ...userDoc(newbie, 'parent', 'pending'), createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
    await assertFails(setDoc(doc(as(newbie), 'users', newbie.uid), { ...base, status: 'active' }));
    await assertFails(setDoc(doc(as(newbie), 'users', newbie.uid), { ...base, role: 'admin' }));
    await assertFails(setDoc(doc(as(newbie), 'users', 'someone-else'), { ...base, uid: 'someone-else' }));
    await assertFails(setDoc(doc(as(newbie, { verified: false }), 'users', newbie.uid), base));
    await assertSucceeds(setDoc(doc(as(newbie), 'users', newbie.uid), base));
  });
});

describe('children (students)', () => {
  test('a parent sees their own child only', async () => {
    await assertSucceeds(getDoc(doc(as(people.parentA), 'students', 'kidA')));
    await assertFails(getDoc(doc(as(people.parentA), 'students', 'kidB')));
  });
  test('a parent can list their own children but not the whole roster', async () => {
    const db = as(people.parentA);
    await assertSucceeds(getDocs(query(collection(db, 'students'), where('parentEmail', '==', people.parentA.email))));
    await assertFails(getDocs(collection(db, 'students')));
  });
  test('a teacher sees assigned children only', async () => {
    await assertSucceeds(getDoc(doc(as(people.teacher), 'students', 'kidA')));
    await assertFails(getDoc(doc(as(people.teacher), 'students', 'kidB')));
  });
  test('an account waiting for approval cannot read academy data yet', async () => {
    await assertFails(getDoc(doc(as(people.pending), 'students', 'kidP')));
  });
  test('an unverified email cannot read a child record', async () => {
    await assertFails(getDoc(doc(as(people.parentA, { verified: false }), 'students', 'kidA')));
  });
  test('a parent cannot reassign teachers or move a child to another family', async () => {
    const db = as(people.parentA);
    await assertFails(updateDoc(doc(db, 'students', 'kidA'), { assignedTeacherEmails: ['x@y.z'], updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, 'students', 'kidA'), { parentEmail: people.parentB.email, updatedAt: serverTimestamp() }));
  });
});

describe('tuition invoices', () => {
  test('a parent sees their own invoices only', async () => {
    await assertSucceeds(getDoc(doc(as(people.parentA), 'invoices', 'invA')));
    await assertFails(getDoc(doc(as(people.parentA), 'invoices', 'invB')));
    await assertFails(getDoc(doc(as(people.teacher), 'invoices', 'invA')));
  });
  test('a parent cannot change the amount they owe', async () => {
    await assertFails(
      updateDoc(doc(as(people.parentA), 'invoices', 'invA'), {
        amountVnd: 1,
        status: 'paid',
        paymentMethod: 'qr_transfer',
        paymentReference: 'FT123456',
        parentUid: people.parentA.uid,
        updatedAt: serverTimestamp(),
      })
    );
  });
});

describe('CRM', () => {
  test('parents and teachers cannot see CRM data', async () => {
    await assertFails(getDoc(doc(as(people.parentA), 'crm_contacts', 'c1')));
    await assertFails(getDoc(doc(as(people.teacher), 'crm_contacts', 'c1')));
    await assertFails(getDocs(collection(as(people.parentA), 'crm_audit')));
  });
  test('admins can read CRM data', async () => {
    await assertSucceeds(getDoc(doc(as(people.admin), 'crm_contacts', 'c1')));
  });
  test('the activity log is append-only and signed by the writer', async () => {
    const db = as(people.admin);
    await assertSucceeds(
      setDoc(doc(db, 'crm_audit', 'a2'), { action: 'update', collection: 'crm_contacts', byEmail: people.admin.email, at: '2026-01-02' })
    );
    await assertFails(
      setDoc(doc(db, 'crm_audit', 'a3'), { action: 'update', collection: 'crm_contacts', byEmail: 'someone@else.example', at: '2026-01-02' })
    );
    await assertFails(updateDoc(doc(db, 'crm_audit', 'a1'), { action: 'delete' }));
    await assertFails(addDoc(collection(as(people.parentA), 'crm_audit'), { action: 'create', collection: 'x', byEmail: people.parentA.email, at: 'x' }));
  });
});

describe('LiLab official bank account & QR', () => {
  const bank = () => ({
    bankName: 'MB Bank (MB)',
    bankCode: 'MB',
    accountNumber: '80086866868',
    accountHolder: 'LILAB CREATIVE EDU.JSC',
    useDynamicVietQr: true,
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  const delegate = { uid: 'super2', email: 'owner2@lilab.example' };

  test('any signed-in user can read it', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'academy_banking', 'lilab_primary'), { ...bank(), createdAt: T, updatedAt: T });
    });
    await assertSucceeds(getDoc(doc(as(people.parentA), 'academy_banking', 'lilab_primary')));
    await assertFails(getDoc(doc(anon(), 'academy_banking', 'lilab_primary')));
  });
  test('admins, teachers and parents cannot change it', async () => {
    await assertFails(setDoc(doc(as(people.admin), 'academy_banking', 'lilab_primary'), bank()));
    await assertFails(setDoc(doc(as(people.teacher), 'academy_banking', 'lilab_primary'), bank()));
    await assertFails(setDoc(doc(as(people.parentA), 'academy_banking', 'lilab_primary'), bank()));
  });
  test('a super admin can change it', async () => {
    await assertSucceeds(setDoc(doc(as(people.superAdmin), 'academy_banking', 'lilab_primary'), bank()));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users', delegate.uid), userDoc(delegate, 'super_admin'));
    });
    await assertSucceeds(setDoc(doc(as(delegate), 'academy_banking', 'lilab_primary'), bank()));
    await assertFails(setDoc(doc(as(delegate, { verified: false }), 'academy_banking', 'lilab_primary'), bank()));
  });
});

describe('admin roles: only super admins grant them', () => {
  const invite = (by, role) => ({
    email: 'new.person@lilab.example',
    displayName: 'New person',
    role,
    status: 'pending',
    createdByUid: by.uid,
    adminUids: [by.uid],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  test('an admin cannot make someone an admin or super admin', async () => {
    const db = as(people.admin);
    await assertFails(updateDoc(doc(db, 'users', people.teacher.uid), { role: 'admin', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, 'users', people.teacher.uid), { role: 'super_admin', updatedAt: serverTimestamp() }));
    await assertFails(
      setDoc(doc(db, 'admins', people.teacher.uid), { uid: people.teacher.uid, email: people.teacher.email, displayName: 't', level: 'admin', createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
    );
    await assertFails(setDoc(doc(db, 'user_invites', 'inv_a'), invite(people.admin, 'admin')));
    await assertFails(setDoc(doc(db, 'user_invites', 'inv_s'), invite(people.admin, 'super_admin')));
  });
  test('an admin can still invite teachers and parents and edit ordinary accounts', async () => {
    const db = as(people.admin);
    await assertSucceeds(setDoc(doc(db, 'user_invites', 'inv_t'), invite(people.admin, 'teacher')));
    await assertSucceeds(updateDoc(doc(db, 'users', people.parentA.uid), { displayName: 'Lan N.', updatedAt: serverTimestamp() }));
  });
  test('a super admin can grant admin and super admin', async () => {
    const db = as(people.superAdmin);
    await assertSucceeds(updateDoc(doc(db, 'users', people.teacher.uid), { role: 'admin', updatedAt: serverTimestamp() }));
    await assertSucceeds(
      setDoc(doc(db, 'admins', people.teacher.uid), { uid: people.teacher.uid, email: people.teacher.email, displayName: 't', level: 'admin', createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
    );
    await assertSucceeds(setDoc(doc(db, 'user_invites', 'inv_s2'), invite(people.superAdmin, 'super_admin')));
  });
});

describe('locking accounts', () => {
  const owner2 = { uid: 'owner2', email: 'lilabvietnam@gmail.com' };
  const delegate = { uid: 'super3', email: 'deputy@lilab.example' };
  const lockFields = () => ({ status: 'locked', lockedAt: '2026-12-06T00:00:00Z', lockedByEmail: 'x@lilab.example', updatedAt: serverTimestamp() });

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users', owner2.uid), userDoc(owner2, 'super_admin'));
      await setDoc(doc(db, 'users', delegate.uid), userDoc(delegate, 'super_admin'));
      await setDoc(doc(db, 'classes', 'cls1'), { name: 'Class 1' });
    });
  });

  test('only a super admin can lock or unlock', async () => {
    await assertFails(updateDoc(doc(as(people.admin), 'users', people.teacher.uid), lockFields()));
    await assertSucceeds(updateDoc(doc(as(people.superAdmin), 'users', people.teacher.uid), lockFields()));
    await assertFails(updateDoc(doc(as(people.admin), 'users', people.teacher.uid), { status: 'active', updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(as(delegate), 'users', people.teacher.uid), { status: 'active', updatedAt: serverTimestamp() }));
  });
  test('owners cannot be locked, and nobody can lock themselves', async () => {
    await assertFails(updateDoc(doc(as(people.superAdmin), 'users', owner2.uid), lockFields()));
    await assertFails(updateDoc(doc(as(delegate), 'users', owner2.uid), { role: 'admin', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(delegate), 'users', delegate.uid), lockFields()));
  });
  test('a locked teacher loses all access but can read their own profile', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'users', people.teacher.uid), { status: 'locked' });
    });
    const db = as(people.teacher);
    await assertFails(getDoc(doc(db, 'students', 'kidA')));
    await assertFails(getDoc(doc(db, 'classes', 'cls1')));
    await assertSucceeds(getDoc(doc(db, 'users', people.teacher.uid)));
    await assertFails(updateDoc(doc(db, 'users', people.teacher.uid), { displayName: 'still here', updatedAt: serverTimestamp() }));
  });
  test('a locked admin is no longer an admin', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'users', people.admin.uid), { status: 'locked' });
    });
    await assertFails(getDocs(collection(as(people.admin), 'users')));
    await assertFails(getDoc(doc(as(people.admin), 'crm_contacts', 'c1')));
  });
  test('a locked super admin cannot grant roles', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'users', delegate.uid), { status: 'locked' });
    });
    await assertFails(updateDoc(doc(as(delegate), 'users', people.teacher.uid), { role: 'admin', updatedAt: serverTimestamp() }));
  });
});
