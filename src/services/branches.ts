import { collection, doc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, getAppCheckHeader } from '../firebase';
import type { Branch, UserProfile } from '../types';

/** Every record without a branchId belongs to HQ. */
export const HQ_BRANCH_ID = 'hq';

export const DEFAULT_HQ_BRANCH: Branch = {
  id: HQ_BRANCH_ID,
  name: 'LiLab HQ · ParcSpring',
  code: 'HQ',
  address: 'C002 Chung cư ParcSpring, 537 Nguyễn Duy Trinh, phường Bình Trưng, TP.HCM.',
  phone: '0707547187',
  zaloPhone: '0707547187',
  isHq: true,
  status: 'active',
};

export function branchOf(record: { branchId?: string } | null | undefined): string {
  return record?.branchId || HQ_BRANCH_ID;
}

export function isBranchAdminProfile(p: Pick<UserProfile, 'role'> | null | undefined): boolean {
  return p?.role === 'branch_admin';
}

/** The branch a Branch Admin manages. Others get null (they see every branch). */
export function scopedBranchFor(p: Pick<UserProfile, 'role' | 'branchId'> | null | undefined): string | null {
  return isBranchAdminProfile(p) ? p?.branchId || HQ_BRANCH_ID : null;
}

/**
 * The branch new records are written to. A Branch Admin always writes to their own branch; a full
 * admin writes to the branch picked in the admin header (HQ when "All branches" is picked).
 */
let activeWriteBranch = HQ_BRANCH_ID;
export function setActiveWriteBranch(id: string | null | undefined) {
  activeWriteBranch = id && id !== 'all' ? id : HQ_BRANCH_ID;
}
export function getActiveWriteBranch(): string {
  return activeWriteBranch;
}
/** Adds the active branch to a new record unless it already names one. */
export function withBranch<T extends Record<string, unknown>>(payload: T): T & { branchId: string } {
  return { ...payload, branchId: (payload.branchId as string) || activeWriteBranch };
}

/** Filters a list to one branch; 'all' keeps everything. */
export function filterByBranch<T extends { branchId?: string }>(rows: T[], branchId: string): T[] {
  if (!branchId || branchId === 'all') return rows;
  return rows.filter((r) => branchOf(r) === branchId);
}

/** Live list of branches, always including HQ even before it's saved. */
export function subscribeBranches(onChange: (rows: Branch[]) => void): () => void {
  return onSnapshot(
    collection(db, 'branches'),
    (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Branch);
      if (!rows.some((b) => b.id === HQ_BRANCH_ID)) rows.unshift(DEFAULT_HQ_BRANCH);
      rows.sort((a, b) => (a.isHq ? -1 : b.isHq ? 1 : a.name.localeCompare(b.name)));
      onChange(rows);
    },
    () => onChange([DEFAULT_HQ_BRANCH])
  );
}

export function slugBranchId(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || `branch-${Date.now().toString(36)}`;
}

export async function saveBranch(branch: Omit<Branch, 'createdAt' | 'updatedAt'>, isNew: boolean): Promise<void> {
  const { id, ...rest } = branch;
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rest)) {
    if (v === undefined || v === '') continue;
    clean[k] = typeof v === 'string' ? v.trim() : v;
  }
  if (isNew) {
    await setDoc(doc(db, 'branches', id), { ...clean, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  } else {
    await updateDoc(doc(db, 'branches', id), { ...clean, updatedAt: serverTimestamp() });
  }
}

/**
 * Super Admin only: stamps branchId 'hq' on every older record that has none, so Branch Admin
 * queries (which filter on branchId) can find them. Safe to run more than once.
 */
export async function backfillBranchIds(): Promise<{ updated: number; viaServer: boolean }> {
  const me = auth.currentUser;
  if (!me) throw new Error('Sign in again to continue.');
  const token = await me.getIdToken();
  const res = await fetch('/api/admin/branches/backfill', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, ...(await getAppCheckHeader()) },
  }).catch(() => null);
  if (!res || !res.headers.get('content-type')?.includes('application/json')) {
    return { updated: 0, viaServer: false };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not update older records.');
  return { updated: Number(data.updated) || 0, viaServer: true };
}
