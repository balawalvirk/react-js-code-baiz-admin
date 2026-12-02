import { collection, doc, getDocs, updateDoc, deleteDoc, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Lead, LeadBodyField, LeadStatus } from '@/types';

const LEADS_COLLECTION = 'contactSubmissions';

// ─── HTML body parsing ─────────────────────────────────────────
// The website's contact forms email an HTML body like
//   <h3>Contact Information:</h3><ul><li><strong>Name:</strong> John</li>…</ul>
//   <h3>Project Details:</h3><p>…</p>
// and the backend stores it as `body`. We turn that into label/value pairs.

/** Fields that may hold the HTML email body, in priority order. */
const BODY_FIELDS = ['body', 'html', 'emailBody', 'message', 'content'];

const HTML_RE = /<\/?[a-z][^>]*>/i;

export const isHtml = (value: unknown): boolean => typeof value === 'string' && HTML_RE.test(value);

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&');
}

/** Strips tags, keeping line breaks between block elements. */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/[ \t]+/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
}

const cleanLabel = (s: string) => htmlToText(s).replace(/\s*:\s*$/, '').trim();

export function parseBodyHtml(html: string): LeadBodyField[] {
  const fields: LeadBodyField[] = [];
  const add = (label: string, value: string, items?: string[]) => {
    const v = value.trim();
    if (label && v && v !== 'undefined' && v !== 'null') fields.push({ label, value: v, ...(items ? { items } : {}) });
  };

  // Split into sections at each heading.
  for (const part of html.split(/(?=<h[1-6][^>]*>)/i)) {
    const heading = part.match(/^<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/i);
    const headingText = heading ? cleanLabel(heading[2]) : '';
    let rest = heading ? part.slice(heading[0].length) : part;

    // "<strong>Label:</strong> value" pairs (also <b>).
    let hadPairs = false;
    rest = rest.replace(
      /<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>([\s\S]*?)(?=<(?:strong|b)\b[^>]*>|<\/li>|<\/p>|<br\s*\/?>|$)/gi,
      (_m, _tag, label: string, value: string) => {
        hadPairs = true;
        add(cleanLabel(label), htmlToText(value).replace(/^:\s*/, ''));
        return '';
      }
    );

    // Whatever is left in the section (e.g. a <p> of project details or a plain <li> list).
    const remaining = htmlToText(rest);
    if (!remaining) continue;
    const label = headingText || (hadPairs ? 'Other' : 'Message');
    if (/<li\b/i.test(rest)) {
      const items = remaining.split('\n');
      add(label, items.join(', '), items);
    } else {
      add(label, remaining);
    }
  }
  return fields;
}

// ─── Plain-text body parsing ───────────────────────────────────
// The backend also stores a plain-text copy (`bodyText`) shaped like:
//   New Contact Form Submission
//   Contact Information:
//   Name: Katherine Flores
//   Email: k@example.com
//   Project Details:
//   Free text, possibly several paragraphs…

const LABEL = "[A-Za-z][A-Za-z0-9 ()/&'.-]{0,40}?";
const PAIR_RE = new RegExp(`^(${LABEL})\\s*:\\s*(\\S.*)$`);
const HEADING_RE = new RegExp(`^(${LABEL})\\s*:$`);
const BULLET_RE = /^[-•*]\s+/;
const isLabel = (l: string) => l.trim().split(/\s+/).length <= 4 && !/https?/i.test(l);

/** Trims blank lines at both ends and collapses runs of blank lines to one. */
function tidyLines(lines: string[]): string[] {
  const out: string[] = [];
  for (const line of lines) {
    if (!line && (!out.length || !out[out.length - 1])) continue;
    out.push(line);
  }
  while (out.length && !out[out.length - 1]) out.pop();
  return out;
}

export function parseBodyText(text: string): LeadBodyField[] {
  const fields: LeadBodyField[] = [];
  const add = (label: string, value: string, items?: string[]) => {
    const v = value.trim();
    if (label && v && v !== 'undefined' && v !== 'null') fields.push({ label, value: v, ...(items ? { items } : {}) });
  };

  const preamble: string[] = [];
  // A heading ("Project Details:") opens a section. Once a section has a line
  // that isn't "Label: value", it becomes free text until the next heading.
  let section: { label: string; lines: string[]; freeText: boolean } | null = null;

  const flush = () => {
    if (!section) return;
    const lines = tidyLines(section.lines);
    if (lines.length) {
      if (lines.every((l) => !l || BULLET_RE.test(l)) || /additional info/i.test(section.label)) {
        const items = lines.filter(Boolean).map((l) => l.replace(BULLET_RE, ''));
        add(section.label, items.join(', '), items);
      } else {
        add(section.label, lines.join('\n'));
      }
    }
    section = null;
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const heading = line.match(HEADING_RE);
    if (heading && isLabel(heading[1])) {
      flush();
      section = { label: heading[1].trim(), lines: [], freeText: false };
      continue;
    }
    if (section?.freeText) { section.lines.push(line); continue; }
    if (!line) { section?.lines.push(''); continue; }
    const pair = line.match(PAIR_RE);
    if (pair && isLabel(pair[1])) { add(pair[1].trim(), pair[2]); continue; }
    if (section) { section.freeText = true; section.lines.push(line); } else preamble.push(line);
  }
  flush();

  // No structure found at all: show the whole text as the message.
  if (!fields.length && preamble.length) add('Message', preamble.join('\n'));
  return fields;
}

/** Field names that may hold the submission body (plain text or HTML). */
const BODY_KEY_RE = /body|html|message|content|text/i;

/**
 * Finds the field holding the email body and parses it. A plain-text body is
 * preferred, then HTML; a field counts only if it yields a Name or Email.
 */
function findBody(data: Record<string, unknown>): { key: string; fields: LeadBodyField[] } | null {
  const candidates = [...BODY_FIELDS, ...Object.keys(data)].filter(
    (k, i, all) => all.indexOf(k) === i && BODY_KEY_RE.test(k) && typeof data[k] === 'string'
  );
  const hasContact = (fields: LeadBodyField[]) => fields.some((f) => /^(name|full name|email)$/i.test(f.label));

  for (const key of candidates.filter((k) => !isHtml(data[k]))) {
    const fields = parseBodyText(data[key] as string);
    if (hasContact(fields)) return { key, fields };
  }
  for (const key of candidates.filter((k) => isHtml(data[k]))) {
    const fields = parseBodyHtml(data[key] as string);
    if (hasContact(fields)) return { key, fields };
  }
  return null;
}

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

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Returns the first non-empty value among the given field names. Fields parsed
 * from the HTML body win over top-level Firestore fields, because the top-level
 * `email` is the address the form was sent *to*, not the lead's own email.
 */
export function pickField(lead: Lead, fields: string[]): string {
  const wanted = fields.map(norm);
  for (const w of wanted) {
    const match = lead.bodyFields?.find((f) => norm(f.label) === w);
    if (match) return match.value;
  }
  for (const field of fields) {
    const v = lead[field];
    if (typeof v === 'string' && v.trim() && !isHtml(v)) return v.trim();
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
  pickField(lead, ['service', 'services', 'projectType', 'interest', 'estimatedBudget', 'budget', 'subject']);
export const getLeadMessage = (lead: Lead) =>
  pickField(lead, ['message', 'details', 'description', 'projectDetails', 'comments']);

export async function getLeads(): Promise<Lead[]> {
  // Fetch everything and sort client-side so documents without a
  // `createdAt` field (or using a different date field) are not dropped.
  const snapshot = await getDocs(collection(db, LEADS_COLLECTION));
  const leads = snapshot.docs.map((d) => {
    const data = d.data();
    const body = findBody(data);
    return {
      ...data,
      id: d.id,
      status: (data.status as LeadStatus) || 'new',
      bodyKey: body?.key,
      bodyFields: body?.fields,
    } as Lead;
  });
  return leads.sort((a, b) => (getLeadDate(b)?.getTime() ?? 0) - (getLeadDate(a)?.getTime() ?? 0));
}

export async function updateLeadStatus(id: string, status: LeadStatus): Promise<void> {
  await updateDoc(doc(db, LEADS_COLLECTION, id), { status });
}

export async function deleteLead(id: string): Promise<void> {
  await deleteDoc(doc(db, LEADS_COLLECTION, id));
}
