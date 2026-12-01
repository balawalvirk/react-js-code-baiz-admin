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
} from '@/lib/leads';
import { Lead, LeadStatus } from '@/types';
import ConfirmDialog from '@/components/shared/ConfirmDialog';
import toast from 'react-hot-toast';
import { Trash2, Mail, Phone, Eye, X, Search, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react';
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
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Message</th>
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
                  const subject = getLeadSubject(lead);
                  const message = getLeadMessage(lead);
                  return (
                    <tr key={lead.id} className={`hover:bg-gray-50 transition-colors ${lead.status === 'new' ? 'bg-primary-50/30' : ''}`}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-gray-900">{getLeadName(lead) || '—'}</p>
                        {company && <p className="text-xs text-gray-500">{company}</p>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          {email && <a href={`mailto:${email}`} className="inline-flex items-center gap-1 text-gray-600 hover:text-primary-600 text-xs"><Mail size={11} />{email}</a>}
                          {phone && <a href={`tel:${phone}`} className="inline-flex items-center gap-1 text-gray-600 hover:text-primary-600 text-xs"><Phone size={11} />{phone}</a>}
                          {!email && !phone && <span className="text-xs text-gray-400">—</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {subject && <p className="text-xs font-medium text-gray-700 max-w-xs truncate">{subject}</p>}
                        {message
                          ? <p className="text-xs text-gray-600 max-w-xs truncate" title={message}>{message}</p>
                          : !subject && <span className="text-xs text-gray-400">—</span>}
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
              const message = getLeadMessage(lead);
              return (
                <div key={lead.id} className="bg-white border border-gray-200 rounded-lg p-4">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <p className="font-medium text-gray-900">{getLeadName(lead) || '—'}</p>
                      {company && <p className="text-xs text-gray-500">{company}</p>}
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button onClick={() => setViewTarget(lead)} className="p-1.5 rounded text-gray-400 hover:bg-gray-100 transition-colors"><Eye size={14} /></button>
                      <button onClick={() => setDeleteTarget(lead)} className="p-1.5 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"><Trash2 size={14} /></button>
                    </div>
                  </div>
                  <div className="space-y-1.5 mb-3">
                    {email && <a href={`mailto:${email}`} className="flex items-center gap-1.5 text-xs text-gray-600 hover:text-primary-600"><Mail size={12} />{email}</a>}
                    {phone && <a href={`tel:${phone}`} className="flex items-center gap-1.5 text-xs text-gray-600 hover:text-primary-600"><Phone size={12} />{phone}</a>}
                  </div>
                  {message && <p className="text-xs text-gray-500 line-clamp-2 mb-3">{message}</p>}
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

// ─── Detail modal: shows every field in the submission ─────────

const HIDDEN_FIELDS = new Set(['id', 'status']);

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

function LeadDetailModal({ lead, onClose, statusSelect }: { lead: Lead; onClose: () => void; statusSelect: React.ReactNode }) {
  const entries = Object.entries(lead)
    .filter(([k]) => !HIDDEN_FIELDS.has(k))
    .sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-lg shadow-lg max-w-lg w-full mx-4 max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
          <div>
            <h3 className="text-base font-semibold text-gray-900">{getLeadName(lead) || 'Lead details'}</h3>
            <p className="text-xs text-gray-500">{formatDate(lead, 'MMM d, yyyy · h:mm a')}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-md text-gray-500 hover:bg-gray-100 transition-colors"><X size={18} /></button>
        </div>
        <div className="px-5 py-4 overflow-y-auto">
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm text-gray-600">Status</span>
            {statusSelect}
          </div>
          <dl className="space-y-3">
            {entries.map(([key, value]) => (
              <div key={key}>
                <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">{humanize(key)}</dt>
                <dd className="text-sm text-gray-900 whitespace-pre-wrap break-words mt-0.5">{renderValue(value)}</dd>
              </div>
            ))}
          </dl>
        </div>
        {getLeadEmail(lead) && (
          <div className="px-5 py-3 border-t border-gray-200 flex justify-end">
            <a
              href={`mailto:${getLeadEmail(lead)}`}
              className="inline-flex items-center gap-2 bg-primary-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-primary-700 transition-colors"
            >
              <Mail size={14} /> Reply by email
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
