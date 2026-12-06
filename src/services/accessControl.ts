import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc, deleteField } from 'firebase/firestore';
import { auth, db, getAppCheckHeader } from '../firebase';
import { isSuperAdminEmail } from './seedData';
import type { UserProfile } from '../types';

export type AdminLevel = 'admin' | 'super_admin' | 'branch_admin';
export type NonAdminRole = 'teacher' | 'parent' | 'student';

export interface LockResult {
  /** True when the server also turned off sign-in and ended open sessions. */
  signInUpdated: boolean;
  sessionsEnded: boolean;
  /** False when the server could not be reached and only the profile was locked. */
  viaServer: boolean;
}

function makeId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Locks or unlocks an account. The server marks the profile, turns sign-in off or on and ends
 * open sessions. If the server can't be reached, the profile is still locked directly: the
 * database rules then refuse every request from that account.
 */
export async function setAccountLock(target: UserProfile, lock: boolean, reason = ''): Promise<LockResult> {
  if (isSuperAdminEmail(target.email)) throw new Error('Owner accounts cannot be locked.');
  const me = auth.currentUser;
  if (!me) throw new Error('Sign in again to continue.');
  if (me.uid === target.uid) throw new Error('You cannot lock your own account.');

  let serverReply: Response | null = null;
  try {
    const token = await me.getIdToken();
    serverReply = await fetch(`/api/admin/users/${encodeURIComponent(target.uid)}/${lock ? 'lock' : 'unlock'}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(await getAppCheckHeader()),
      },
      body: JSON.stringify({ reason: reason.slice(0, 300) }),
    });
  } catch {
    serverReply = null;
  }

  const isJson = serverReply?.headers.get('content-type')?.includes('application/json');
  if (serverReply && isJson) {
    const data = await serverReply.json().catch(() => ({}));
    if (!serverReply.ok) throw new Error(data.error || 'Could not change this account. Try again.');
    return { signInUpdated: Boolean(data.signInUpdated), sessionsEnded: Boolean(data.sessionsEnded), viaServer: true };
  }

  // No server (offline or preview build): lock the profile directly.
  await updateDoc(
    doc(db, 'users', target.uid),
    lock
      ? {
          status: 'locked',
          lockedAt: new Date().toISOString(),
          lockedByEmail: (me.email || '').slice(0, 160),
          lockReason: reason.trim() ? reason.trim().slice(0, 300) : deleteField(),
          updatedAt: serverTimestamp(),
        }
      : {
          status: 'active',
          lockedAt: deleteField(),
          lockedByEmail: deleteField(),
          lockReason: deleteField(),
          updatedAt: serverTimestamp(),
        }
  );
  return { signInUpdated: false, sessionsEnded: false, viaServer: false };
}

/**
 * Gives an existing account Admin, Super Admin or Branch Admin access. A Branch Admin needs a
 * branch; they are not listed in /admins (that list means academy-wide admin).
 */
export async function grantAdminLevel(target: UserProfile, level: AdminLevel, branchId?: string): Promise<void> {
  if (level === 'branch_admin') {
    if (!branchId) throw new Error('Pick a branch for this Branch Admin.');
    await updateDoc(doc(db, 'users', target.uid), { role: 'branch_admin', branchId, updatedAt: serverTimestamp() });
    await deleteDoc(doc(db, 'admins', target.uid)).catch(() => {});
    return;
  }
  await updateDoc(doc(db, 'users', target.uid), { role: level, updatedAt: serverTimestamp() });
  await setDoc(doc(db, 'admins', target.uid), {
    uid: target.uid,
    email: (target.email || '').toLowerCase(),
    displayName: target.displayName || target.email,
    level,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

/** Removes admin access; the person keeps their account with an ordinary role. */
export async function revokeAdminLevel(target: UserProfile, nextRole: NonAdminRole): Promise<void> {
  if (isSuperAdminEmail(target.email)) throw new Error('Owner accounts keep Super Admin access.');
  await deleteDoc(doc(db, 'admins', target.uid)).catch(() => {});
  await updateDoc(doc(db, 'users', target.uid), { role: nextRole, updatedAt: serverTimestamp() });
}

/** Invites someone who hasn't signed up yet; they get the role when they sign in with this email. */
export async function inviteAdmin(params: {
  email: string;
  displayName: string;
  level: AdminLevel;
  createdByUid: string;
  branchId?: string;
}): Promise<void> {
  if (params.level === 'branch_admin' && !params.branchId) throw new Error('Pick a branch for this Branch Admin.');
  const id = makeId('inv');
  await setDoc(doc(db, 'user_invites', id), {
    ...(params.level === 'branch_admin' ? { branchId: params.branchId } : {}),
    email: params.email.trim().toLowerCase(),
    displayName: params.displayName.trim(),
    role: params.level,
    status: 'pending',
    createdByUid: params.createdByUid,
    adminUids: [params.createdByUid],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}
