import { collection, doc, getDocs, updateDoc, deleteDoc, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Lead, LeadStatus } from '@/types';

const LEADS_COLLECTION = 'contactSubmissions';

/** Field names the website may use for the submission time, in priority order. */
const DATE_FIELDS = ['createdAt', 'submittedAt', 'timestamp', 'date', 'created_at'];

/** Best-effort conversion of a Firestore value to a Date. */
export function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toDate();
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    return new Date((value as { seconds: number }).seconds * 1000);
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function getLeadDate(lead: Lead): Date | null {
  for (const field of DATE_FIELDS) {
    const d = toDate(lead[field]);
    if (d) return d;
  }
  return null;
}

/** Returns the first non-empty string value among the given field names. */
export function pickField(lead: Lead, fields: string[]): string {
  for (const field of fields) {
    const v = lead[field];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number') return String(v);
  }
  return '';
}

export function getLeadName(lead: Lead): string {
  const full = pickField(lead, ['name', 'fullName', 'full_name']);
  if (full) return full;
  return [pickField(lead, ['firstName', 'first_name']), pickField(lead, ['lastName', 'last_name'])]
    .filter(Boolean)
    .join(' ');
}

export const getLeadEmail = (lead: Lead) => pickField(lead, ['email', 'emailAddress']);
export const getLeadPhone = (lead: Lead) => pickField(lead, ['phone', 'phoneNumber', 'mobile', 'contactNumber']);
export const getLeadCompany = (lead: Lead) => pickField(lead, ['company', 'companyName', 'organization']);
export const getLeadSubject = (lead: Lead) =>
  pickField(lead, ['service', 'services', 'subject', 'projectType', 'interest', 'budget']);
export const getLeadMessage = (lead: Lead) =>
  pickField(lead, ['message', 'details', 'description', 'projectDetails', 'comments']);

export async function getLeads(): Promise<Lead[]> {
  // Fetch everything and sort client-side so documents without a
  // `createdAt` field (or using a different date field) are not dropped.
  const snapshot = await getDocs(collection(db, LEADS_COLLECTION));
  const leads = snapshot.docs.map((d) => {
    const data = d.data();
    return { ...data, id: d.id, status: (data.status as LeadStatus) || 'new' } as Lead;
  });
  return leads.sort((a, b) => (getLeadDate(b)?.getTime() ?? 0) - (getLeadDate(a)?.getTime() ?? 0));
}

export async function updateLeadStatus(id: string, status: LeadStatus): Promise<void> {
  await updateDoc(doc(db, LEADS_COLLECTION, id), { status });
}

export async function deleteLead(id: string): Promise<void> {
  await deleteDoc(doc(db, LEADS_COLLECTION, id));
}
