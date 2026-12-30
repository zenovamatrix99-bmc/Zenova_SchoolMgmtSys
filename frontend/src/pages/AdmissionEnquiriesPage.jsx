import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PlusCircle, Search, UserRound, X } from 'lucide-react';
import api from '../api/api';
import { useToast } from '../context/ToastContext';
import EmptyState from '../components/EmptyState';
import { TableSkeleton } from '../components/LoadingSkeleton';

const STATUSES = ['new', 'contacted', 'admitted', 'closed'];

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function AdmissionEnquiriesPage() {
  const [searchParams] = useSearchParams();
  const { success, error: toastError } = useToast();
  const [enquiries, setEnquiries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({});
  const [form, setForm] = useState({
    student_name: '',
    guardian_name: '',
    phone: '',
    email: '',
    class_sought: '',
    enquiry_date: localDateString(),
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  const fetchEnquiries = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page, limit: 20 });
      if (status) params.set('status', status);
      if (search) params.set('search', search);
      const fromDate = searchParams.get('from_date');
      const toDate = searchParams.get('to_date');
      if (fromDate) params.set('from_date', fromDate);
      if (toDate) params.set('to_date', toDate);
      const { data } = await api.get(`/admission-enquiries?${params}`);
      if (!data.success) throw new Error(data.message || 'Failed to load enquiries.');
      setEnquiries(data.data.enquiries || []);
      setPagination(data.data.pagination || {});
    } catch (err) {
      toastError(err.response?.data?.message || err.message || 'Failed to load enquiries.');
    } finally {
      setLoading(false);
    }
  }, [page, search, status, searchParams, toastError]);

  useEffect(() => {
    fetchEnquiries();
  }, [fetchEnquiries]);

  async function createEnquiry(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.post('/admission-enquiries', form);
      if (!data.success) throw new Error(data.message || 'Could not save enquiry.');
      success('Admission enquiry created.');
      setForm({
        student_name: '',
        guardian_name: '',
        phone: '',
        email: '',
        class_sought: '',
        enquiry_date: localDateString(),
        notes: '',
      });
      setCreateOpen(false);
      setPage(1);
      fetchEnquiries();
    } catch (err) {
      toastError(err.response?.data?.message || err.message || 'Could not save enquiry.');
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(enquiry, nextStatus) {
    try {
      const { data } = await api.patch(`/admission-enquiries/${enquiry.id}/status`, { status: nextStatus });
      if (!data.success) throw new Error(data.message || 'Could not update enquiry.');
      success('Enquiry status updated.');
      fetchEnquiries();
    } catch (err) {
      toastError(err.response?.data?.message || err.message || 'Could not update enquiry.');
    }
  }

  const totalPages = Math.max(1, pagination.totalPages || 1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {createOpen && (
        <div className="modal-overlay" onClick={() => setCreateOpen(false)}>
          <div className="modal-content" style={{ maxWidth: 620 }} onClick={event => event.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>New Admission Enquiry</h2>
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => setCreateOpen(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={createEnquiry} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
              {[
                ['student_name', 'Student name', true],
                ['guardian_name', 'Guardian name', true],
                ['phone', 'Phone', true],
                ['email', 'Email', false],
                ['class_sought', 'Class sought', true],
              ].map(([field, label, required]) => (
                <div className="form-group" key={field}>
                  <label className="form-label" htmlFor={`enquiry-${field}`}>{label}{required ? ' *' : ''}</label>
                  <input
                    id={`enquiry-${field}`}
                    className="form-input"
                    type={field === 'email' ? 'email' : 'text'}
                    value={form[field]}
                    onChange={event => setForm(current => ({ ...current, [field]: event.target.value }))}
                    required={required}
                  />
                </div>
              ))}
              <div className="form-group">
                <label className="form-label" htmlFor="enquiry-date">Enquiry date *</label>
                <input id="enquiry-date" className="form-input" type="date" value={form.enquiry_date} onChange={event => setForm(current => ({ ...current, enquiry_date: event.target.value }))} required />
              </div>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label className="form-label" htmlFor="enquiry-notes">Notes</label>
                <textarea id="enquiry-notes" className="form-input" rows={3} value={form.notes} onChange={event => setForm(current => ({ ...current, notes: event.target.value }))} />
              </div>
              <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button className="btn btn-outline btn-sm" type="button" onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</button>
                <button className="btn btn-primary btn-sm" type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Enquiry'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)' }}>Admission Enquiries</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Track prospective students and follow their admission progress.</p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setCreateOpen(true)}><PlusCircle size={15} /> New Enquiry</button>
      </div>

      <div className="card" style={{ padding: 14, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 220 }}>
          <Search size={16} color="var(--text-muted)" />
          <input className="form-input" value={search} placeholder="Search student, guardian, phone or class" onChange={event => { setSearch(event.target.value); setPage(1); }} />
        </div>
        <select className="form-select" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }} style={{ width: 170 }}>
          <option value="">All statuses</option>
          {STATUSES.map(item => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
        </select>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? <TableSkeleton rows={5} cols={6} /> : enquiries.length === 0 ? (
          <EmptyState icon={UserRound} title="No enquiries found" description="Create an admission enquiry to start tracking prospective students." />
        ) : (
          <div className="table-container" style={{ border: 'none' }}>
            <table className="custom-table">
              <thead><tr><th>Student / Guardian</th><th>Contact</th><th>Class sought</th><th>Enquiry date</th><th>Status</th><th>Notes</th></tr></thead>
              <tbody>
                {enquiries.map(enquiry => (
                  <tr key={enquiry.id}>
                    <td><strong>{enquiry.student_name}</strong><div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{enquiry.guardian_name}</div></td>
                    <td>{enquiry.phone}{enquiry.email && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{enquiry.email}</div>}</td>
                    <td>{enquiry.class_sought}</td>
                    <td>{String(enquiry.enquiry_date).slice(0, 10)}</td>
                    <td>
                      <select className="form-select" value={enquiry.status} onChange={event => updateStatus(enquiry, event.target.value)} aria-label={`Status for ${enquiry.student_name}`} style={{ minWidth: 120 }}>
                        {STATUSES.map(item => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
                      </select>
                    </td>
                    <td style={{ maxWidth: 240, whiteSpace: 'normal' }}>{enquiry.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>Page {page} of {totalPages}</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => setPage(current => current - 1)}>Previous</button>
            <button className="btn btn-outline btn-sm" disabled={page >= totalPages} onClick={() => setPage(current => current + 1)}>Next</button>
          </div>
        </div>
      )}
    </div>
  );
}
