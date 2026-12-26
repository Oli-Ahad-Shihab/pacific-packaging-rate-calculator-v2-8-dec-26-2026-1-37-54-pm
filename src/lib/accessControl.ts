import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { LIMITS, sanitizeText } from './accountsTypes';

export const SUPER_ADMIN_EMAIL = 'oli.ahad.315@gmail.com';

export interface MemberPermissions {
  rateCalculator: boolean;
  sales: boolean;
  purchase: boolean;
  customers: boolean;
  suppliers: boolean;
  invoices: boolean;
  profitLoss: boolean;
  canDelete: boolean;
}

export type PermissionKey = keyof MemberPermissions;

export const PERMISSION_ITEMS: Array<{
  key: PermissionKey;
  label: string;
  hint: string;
}> = [
  {
    key: 'rateCalculator',
    label: 'Rate Calculator',
    hint: 'Board sizing, costing & quotations',
  },
  {
    key: 'sales',
    label: 'Sales',
    hint: 'View & record sales orders and payments',
  },
  {
    key: 'purchase',
    label: 'Purchase',
    hint: 'View & record purchase bills and payments',
  },
  {
    key: 'customers',
    label: 'Customer',
    hint: 'Add/edit customers & receive direct payments',
  },
  {
    key: 'suppliers',
    label: 'Supplier',
    hint: 'Add/edit suppliers & manage supplier ledger',
  },
  {
    key: 'invoices',
    label: 'Invoices',
    hint: 'Create, view, print & download invoices',
  },
  {
    key: 'profitLoss',
    label: 'Profit / Loss',
    hint: 'View Profit / Loss & cash flow reports',
  },
  {
    key: 'canDelete',
    label: 'Delete Records',
    hint: 'Allow deleting entries in enabled sections',
  },
];

export const ALL_TRUE_PERMISSIONS: MemberPermissions = {
  rateCalculator: true,
  sales: true,
  purchase: true,
  customers: true,
  suppliers: true,
  invoices: true,
  profitLoss: true,
  canDelete: true,
};

export const EMPTY_PERMISSIONS: MemberPermissions = {
  rateCalculator: false,
  sales: false,
  purchase: false,
  customers: false,
  suppliers: false,
  invoices: false,
  profitLoss: false,
  canDelete: false,
};

export interface TeamMemberRecord {
  email: string;
  displayName: string;
  active: boolean;
  isAdmin: boolean;
  permissions: MemberPermissions;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserAccess {
  email: string;
  displayName: string;
  authorized: boolean;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  active: boolean;
  permissions: MemberPermissions;
}

export function normalizeEmail(raw: string): string {
  return String(raw ?? '').trim().toLowerCase();
}

export function isValidEmailAddress(email: string): boolean {
  const norm = normalizeEmail(email);
  return (
    norm.length >= 5 &&
    norm.length <= LIMITS.EMAIL &&
    /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(norm)
  );
}

function normalizePermissions(raw?: Partial<MemberPermissions>): MemberPermissions {
  return {
    rateCalculator: Boolean(raw?.rateCalculator),
    sales: Boolean(raw?.sales),
    purchase: Boolean(raw?.purchase),
    customers: Boolean(raw?.customers),
    suppliers: Boolean(raw?.suppliers),
    invoices: Boolean(raw?.invoices),
    profitLoss: Boolean(raw?.profitLoss),
    canDelete: Boolean(raw?.canDelete),
  };
}

export function hasAccountsAccess(access: UserAccess): boolean {
  if (!access.authorized) return false;
  if (access.isAdmin) return true;
  const p = access.permissions;
  return (
    p.sales ||
    p.purchase ||
    p.customers ||
    p.suppliers ||
    p.invoices ||
    p.profitLoss
  );
}

export async function resolveUserAccess(user: User): Promise<UserAccess> {
  const email = normalizeEmail(user.email || '');
  const fallbackName = user.displayName || email;

  if (email && email === SUPER_ADMIN_EMAIL && user.emailVerified) {
    return {
      email,
      displayName: fallbackName,
      authorized: true,
      isSuperAdmin: true,
      isAdmin: true,
      active: true,
      permissions: { ...ALL_TRUE_PERMISSIONS },
    };
  }

  if (!email || !user.emailVerified || !isValidEmailAddress(email)) {
    return {
      email,
      displayName: fallbackName,
      authorized: false,
      isSuperAdmin: false,
      isAdmin: false,
      active: false,
      permissions: { ...EMPTY_PERMISSIONS },
    };
  }

  try {
    const snap = await getDoc(doc(db, 'teamMembers', email));
    if (!snap.exists()) {
      return {
        email,
        displayName: fallbackName,
        authorized: false,
        isSuperAdmin: false,
        isAdmin: false,
        active: false,
        permissions: { ...EMPTY_PERMISSIONS },
      };
    }

    const data = snap.data() as Partial<TeamMemberRecord>;
    const active = Boolean(data.active);
    const isAdmin = active && Boolean(data.isAdmin);
    const permissions = isAdmin
      ? { ...ALL_TRUE_PERMISSIONS }
      : active
      ? normalizePermissions(data.permissions)
      : { ...EMPTY_PERMISSIONS };

    return {
      email,
      displayName: data.displayName || fallbackName,
      authorized: active,
      isSuperAdmin: false,
      isAdmin,
      active,
      permissions,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `teamMembers/${email}`);
  }
}

export async function listTeamMembers(): Promise<TeamMemberRecord[]> {
  try {
    const q = query(collection(db, 'teamMembers'), limit(200));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => {
      const data = d.data() as Partial<TeamMemberRecord>;
      return {
        email: data.email || d.id,
        displayName: data.displayName || '',
        active: Boolean(data.active),
        isAdmin: Boolean(data.isAdmin),
        permissions: normalizePermissions(data.permissions),
        createdBy: data.createdBy || '',
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    });
    rows.sort((a, b) => a.email.localeCompare(b.email));
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'teamMembers');
  }
}

export interface SaveTeamMemberInput {
  email: string;
  displayName: string;
  active: boolean;
  isAdmin: boolean;
  permissions: MemberPermissions;
}

export async function createTeamMember(input: SaveTeamMemberInput): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first.');
  const email = normalizeEmail(input.email);
  if (!isValidEmailAddress(email)) {
    throw new Error('Please enter a valid Google email address.');
  }
  const ref = doc(db, 'teamMembers', email);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      throw new Error('A user with this email already exists. Click Edit to update access.');
    }
    const cleanPermissions = input.isAdmin
      ? { ...ALL_TRUE_PERMISSIONS }
      : normalizePermissions(input.permissions);
    await setDoc(ref, {
      email,
      displayName: sanitizeText(input.displayName, LIMITS.NAME),
      active: Boolean(input.active),
      isAdmin: Boolean(input.isAdmin),
      permissions: cleanPermissions,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('already exists')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `teamMembers/${email}`);
  }
}

export async function updateTeamMember(input: SaveTeamMemberInput): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first.');
  const email = normalizeEmail(input.email);
  if (!isValidEmailAddress(email)) {
    throw new Error('Invalid email address.');
  }
  const cleanPermissions = input.isAdmin
    ? { ...ALL_TRUE_PERMISSIONS }
    : normalizePermissions(input.permissions);
  try {
    await updateDoc(doc(db, 'teamMembers', email), {
      displayName: sanitizeText(input.displayName, LIMITS.NAME),
      active: Boolean(input.active),
      isAdmin: Boolean(input.isAdmin),
      permissions: cleanPermissions,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `teamMembers/${email}`);
  }
}

export async function deleteTeamMember(emailRaw: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first.');
  const email = normalizeEmail(emailRaw);
  if (email === SUPER_ADMIN_EMAIL) {
    throw new Error('The primary admin account cannot be removed.');
  }
  try {
    await deleteDoc(doc(db, 'teamMembers', email));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `teamMembers/${email}`);
  }
}
