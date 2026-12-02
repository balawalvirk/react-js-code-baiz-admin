'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  getLeads,
  updateLeadStatus,
  deleteLead,
  getLeadDate,
  getLeadName,
  getLeadEmail,
  getLeadPhone,
  getLeadCompany,
  getLeadSubject,
  getLeadMessage,
  toDate,
  isHtml,
} from '@/lib/leads';
import { Lead, LeadStatus } from '@/types';
import ConfirmDialog from '@/components/shared/ConfirmDialog';
import toast from 'react-hot-toast';
import { Trash2, Mail, Phone, Eye, X, Search, RefreshCw, ChevronLeft, ChevronRight, Building2 } from 'lucide-react';
import { format } from 'date-fns';

const STATUS_OPTIONS: { value: LeadStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
];

const PAGE_SIZE = 20;

const FILTERS = ['all', ...STATUS_OPTIONS.map((s) => s.value)] as const;
type Filter = (typeof FILTERS)[number];

const formatDate = (lead: Lead, pattern = 'MMM d, yyyy') => {
  const d = getLeadDate(lead);
  return d ? format(d, pattern) : '—';
};

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [viewTarget, setViewTarget] = useState<Lead | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Lead | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const loadLeads = async () => {
    setLoading(true);
    try {
      setLeads(await getLeads());
    } catch (err) {
      console.error(err);
      toast.error('Failed to load leads');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadLeads(); }, []);

  const handleStatusChange = async (leadId: string, status: LeadStatus) => {
    setActionLoading(leadId);
    try {
      await updateLeadStatus(leadId, status);
      setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, status } : l)));
      setViewTarget((prev) => (prev && prev.id === leadId ? { ...prev, status } : prev));
      toast.success('Status updated');
    } catch {
      toast.error('Failed to update status');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setActionLoading(id);
    try {
      await deleteLead(id);
      setLeads((prev) => prev.filter((l) => l.id !== id));
      if (viewTarget?.id === id) setViewTarget(null);
      toast.success('Lead deleted');
    } catch {
      toast.error('Failed to delete lead');
    } finally {
      setActionLoading(null);
      setDeleteTarget(null);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (filter !== 'all' && l.status !== filter) return false;
      if (!q) return true;
      return [getLeadName(l), getLeadEmail(l), getLeadPhone(l), getLeadCompany(l), getLeadSubject(l), getLeadMessage(l)]
        .some((v) => v.toLowerCase().includes(q));
    });
  }, [leads, filter, search]);

  // Go back to the first page whenever the filter or search changes.
  useEffect(() => { setPage(1); }, [filter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  // Clamp in case a delete or status change empties the last page.
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * PAGE_SIZE;
  const paged = filtered.slice(pageStart, pageStart + PAGE_SIZE);

  const StatusSelect = ({ lead }: { lead: Lead }) => (
    <select
      value={lead.status}
      onChange={(e) => handleStatusChange(lead.id, e.target.value as LeadStatus)}
      disabled={actionLoading === lead.id}
      className="border border-gray-200 rounded px-2 py-1 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-primary-500 disabled:opacity-50"
    >
      {STATUS_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
    </select>
  );

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6 gap-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Leads</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {leads.filter((l) => l.status === 'new').length} new · {leads.length} total contact submissions
          </p>
        </div>
        <button
          onClick={loadLeads}
          disabled={loading}
          className="inline-flex items-center gap-2 bg-white border border-gray-300 text-gray-700 px-3 py-2 rounded-md text-sm font-medium hover:bg-gray-50 transition-colors disabled:opacity-50"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {/* Search + filters */}
      <div className="flex flex-col md:flex-row md:items-center gap-3 mb-4">
        <div className="flex gap-1 overflow-x-auto pb-1 flex-1">
          {FILTERS.map((s) => {
            const count = s === 'all' ? leads.length : leads.filter((l) => l.status === s).length;
            return (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className={`px-3 py-1.5 text-sm rounded-md transition-colors capitalize whitespace-nowrap ${
                  filter === s ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {s} ({count})
              </button>
            );
          })}
        </div>
        <div className="relative md:w-64">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search leads…"
            className="w-full pl-8 pr-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-primary-500"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-6 h-6 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 bg-white border border-gray-200 rounded-lg">
          <p className="text-gray-500">No leads found</p>
        </div>
      ) : (
        <>
          {/* ── Desktop table ── */}
          <div className="hidden lg:block bg-white border border-gray-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50">
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Name</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Contact</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Status</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Received</th>
                  <th className="text-right px-4 py-3 font-medium text-gray-600">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {paged.map((lead) => {
                  const email = getLeadEmail(lead);
                  const phone = getLeadPhone(lead);
                  const company = getLeadCompany(lead);
                  return (
                    <tr key={lead.id} className={`hover:bg-gray-50 transition-colors ${lead.status === 'new' ? 'bg-primary-50/30' : ''}`}>
                      <td className="px-4 py-3">
                        <button onClick={() => setViewTarget(lead)} className="font-medium text-gray-900 hover:text-primary-600 text-left">
                          {getLeadName(lead) || email || '—'}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          {company && <span className="inline-flex items-center gap-1 text-gray-700 text-xs font-medium"><Building2 size={11} />{company}</span>}
                          {email && <a href={`mailto:${email}`} className="inline-flex items-center gap-1 text-gray-600 hover:text-primary-600 text-xs"><Mail size={11} />{email}</a>}
                          {phone && <a href={`tel:${phone}`} className="inline-flex items-center gap-1 text-gray-600 hover:text-primary-600 text-xs"><Phone size={11} />{phone}</a>}
                          {!company && !email && !phone && <span className="text-xs text-gray-400">—</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3"><StatusSelect lead={lead} /></td>
                      <td className="px-4 py-3 text-gray-500 text-xs whitespace-nowrap">{formatDate(lead)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => setViewTarget(lead)} title="View details" className="p-1.5 rounded text-gray-500 hover:bg-gray-100 transition-colors"><Eye size={14} /></button>
                          <button onClick={() => setDeleteTarget(lead)} title="Delete" className="p-1.5 rounded text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors"><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* ── Mobile / tablet cards ── */}
          <div className="lg:hidden space-y-3">
            {paged.map((lead) => {
              const email = getLeadEmail(lead);
              const phone = getLeadPhone(lead);
              const company = getLeadCompany(lead);
              return (
                <div key={lead.id} className="bg-white border border-gray-200 rounded-lg p-4">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <p className="font-medium text-gray-900">{getLeadName(lead) || email || '—'}</p>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button onClick={() => setViewTarget(lead)} className="p-1.5 rounded text-gray-400 hover:bg-gray-100 transition-colors"><Eye size={14} /></button>
                      <button onClick={() => setDeleteTarget(lead)} className="p-1.5 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"><Trash2 size={14} /></button>
                    </div>
                  </div>
                  <div className="space-y-1.5 mb-3">
                    {company && <span className="flex items-center gap-1.5 text-xs text-gray-700 font-medium"><Building2 size={12} />{company}</span>}
                    {email && <a href={`mailto:${email}`} className="flex items-center gap-1.5 text-xs text-gray-600 hover:text-primary-600"><Mail size={12} />{email}</a>}
                    {phone && <a href={`tel:${phone}`} className="flex items-center gap-1.5 text-xs text-gray-600 hover:text-primary-600"><Phone size={12} />{phone}</a>}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-gray-400">{formatDate(lead)}</span>
                    <StatusSelect lead={lead} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* ── Pagination ── */}
          <div className="flex items-center justify-between gap-3 mt-4">
            <p className="text-sm text-gray-500">
              Showing {pageStart + 1}–{pageStart + paged.length} of {filtered.length}
            </p>
            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-sm border border-gray-300 rounded-md text-gray-700 bg-white hover:bg-gray-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft size={14} />
                  <span className="hidden sm:inline">Previous</span>
                </button>
                <span className="text-sm text-gray-600 whitespace-nowrap">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  onClick={() => setPage(currentPage + 1)}
                  disabled={currentPage === totalPages}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-sm border border-gray-300 rounded-md text-gray-700 bg-white hover:bg-gray-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <span className="hidden sm:inline">Next</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {viewTarget && (
        <LeadDetailModal
          lead={viewTarget}
          onClose={() => setViewTarget(null)}
          onDelete={() => setDeleteTarget(viewTarget)}
          statusSelect={<StatusSelect lead={viewTarget} />}
        />
      )}

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Delete Lead"
        message={`Delete the submission from "${deleteTarget ? getLeadName(deleteTarget) || getLeadEmail(deleteTarget) || 'this contact' : ''}"? This cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

// ─── Detail modal ──────────────────────────────────────────────

const HIDDEN_FIELDS = new Set(['id', 'status', 'bodyFields', 'bodyKey']);
const DATE_KEYS = new Set(['createdAt', 'submittedAt', 'timestamp', 'date', 'created_at', 'updatedAt']);

function humanize(key: string) {
  return key
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase());
}

function renderValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  const asDate = typeof value === 'object' ? toDate(value) : null;
  if (asDate) return format(asDate, 'MMM d, yyyy · h:mm a');
  if (Array.isArray(value)) return value.map((v) => renderValue(v)).join(', ');
  if (typeof value === 'object') return JSON.stringify(value, null, 2);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
}

type DetailField = { label: string; value: string; items?: string[] };

const isLong = (f: DetailField) => !f.items && (f.value.length > 60 || f.value.includes('\n'));

function LeadDetailModal({
  lead,
  onClose,
  onDelete,
  statusSelect,
}: {
  lead: Lead;
  onClose: () => void;
  onDelete: () => void;
  statusSelect: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const name = getLeadName(lead);
  const email = getLeadEmail(lead);
  const phone = getLeadPhone(lead);
  const company = getLeadCompany(lead);
  const hasBody = (lead.bodyFields?.length ?? 0) > 0;

  // Top-level Firestore fields, minus internals, dates and any raw HTML.
  const topLevel = Object.entries(lead).filter(
    ([k, v]) => !HIDDEN_FIELDS.has(k) && !DATE_KEYS.has(k) && k !== lead.bodyKey && !isHtml(v) && v !== '' && v != null
  );

  // The lead's own details: parsed from the email body, or the top-level fields if there's no body.
  const details: DetailField[] = hasBody
    ? lead.bodyFields!
    : topLevel.map(([k, v]) => ({ label: humanize(k), value: renderValue(v) }));

  // Metadata about the submission itself (only when the details came from the body).
  const meta: DetailField[] = hasBody
    ? topLevel.map(([k, v]) => ({ label: k === 'email' || k === 'to' ? 'Sent to' : humanize(k), value: renderValue(v) }))
    : [];

  const shortFields = details.filter((f) => !isLong(f) && !f.items);
  const longFields = details.filter(isLong);
  const listFields = details.filter((f) => f.items);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-gray-100">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center font-semibold flex-shrink-0">
              {initials(name || email)}
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-lg font-semibold text-gray-900 truncate">{name || email || 'Unknown contact'}</h3>
              <p className="text-sm text-gray-500 truncate">
                {[company, `Received ${formatDate(lead, 'MMM d, yyyy · h:mm a')}`].filter(Boolean).join(' · ')}
              </p>
            </div>
            <button onClick={onClose} className="p-1.5 -mr-1.5 rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors">
              <X size={18} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 mt-4">
            {email && (
              <a href={`mailto:${email}`} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-100 text-xs text-gray-700 hover:bg-primary-50 hover:text-primary-700 transition-colors">
                <Mail size={12} />{email}
              </a>
            )}
            {phone && (
              <a href={`tel:${phone}`} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-100 text-xs text-gray-700 hover:bg-primary-50 hover:text-primary-700 transition-colors">
                <Phone size={12} />{phone}
              </a>
            )}
            <div className="ml-auto flex items-center gap-2">
              <span className="text-xs text-gray-500">Status</span>
              {statusSelect}
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="px-6 py-5 overflow-y-auto space-y-6">
          {shortFields.length > 0 && (
            <section>
              <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Details</h4>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
                {shortFields.map((f, i) => (
                  <div key={`${f.label}-${i}`} className="min-w-0">
                    <dt className="text-xs text-gray-500">{f.label}</dt>
                    <dd className="text-sm text-gray-900 font-medium break-words mt-0.5">{f.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {longFields.map((f, i) => (
            <section key={`${f.label}-${i}`}>
              <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">{f.label}</h4>
              <div className="rounded-lg bg-gray-50 border border-gray-100 px-4 py-3 text-sm text-gray-800 leading-relaxed whitespace-pre-wrap break-words">
                {f.value}
              </div>
            </section>
          ))}

          {listFields.map((f, i) => (
            <section key={`${f.label}-${i}`}>
              <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">{f.label}</h4>
              <div className="flex flex-wrap gap-2">
                {f.items!.map((item) => (
                  <span key={item} className="px-2.5 py-1 rounded-md bg-primary-50 text-primary-700 text-xs font-medium">{item}</span>
                ))}
              </div>
            </section>
          ))}

          {details.length === 0 && <p className="text-sm text-gray-500">This submission has no details.</p>}

          {meta.length > 0 && (
            <section className="pt-4 border-t border-gray-100">
              <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Submission info</h4>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                {meta.map((f) => (
                  <div key={f.label} className="min-w-0">
                    <dt className="text-xs text-gray-400">{f.label}</dt>
                    <dd className="text-xs text-gray-600 break-words mt-0.5">{f.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-gray-100 bg-gray-50 flex items-center justify-between">
          <button onClick={onDelete} className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-red-600 transition-colors">
            <Trash2 size={14} /> Delete
          </button>
          {email && (
            <a
              href={`mailto:${email}`}
              className="inline-flex items-center gap-2 bg-primary-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-primary-700 transition-colors"
            >
              <Mail size={14} /> Reply by email
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
