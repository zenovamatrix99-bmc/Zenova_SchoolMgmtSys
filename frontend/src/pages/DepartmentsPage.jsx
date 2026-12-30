import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Plus,
  Save,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import api from '../api/api';
import { useToast } from '../context/ToastContext';

function DepartmentFormModal({ department, onClose, onSaved }) {
  const { success, error: toastError } = useToast();
  const [form, setForm] = useState(() => ({
    department_name: department?.department_name || '',
    department_code: department?.department_code || '',
    description: department?.description || '',
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    const payload = {
      department_name: form.department_name.trim(),
      department_code: form.department_code.trim().toUpperCase(),
      description: form.description.trim() || null,
    };

    if (!payload.department_name || !payload.department_code) {
      setError('Department name and code are required.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const { data } = department
        ? await api.patch(`/departments/${department.id}`, payload)
        : await api.post('/departments', payload);
      if (data.success) {
        success(department ? 'Department updated.' : 'Department created.');
        onSaved();
        onClose();
      }
    } catch (requestError) {
      const message = requestError.response?.data?.message || 'Failed to save department.';
      setError(message);
      toastError(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={() => !saving && onClose()}>
      <div className="modal" style={{ maxWidth: 520 }} onClick={event => event.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">{department ? 'Edit Faculty Department' : 'Add Faculty Department'}</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: '20px 24px 24px' }}>
          {error && (
            <div role="alert" style={{ padding: '10px 14px', backgroundColor: 'var(--danger-light)', color: 'var(--danger)', borderRadius: 'var(--radius-sm)', fontSize: '0.82rem' }}>
              {error}
            </div>
          )}
          <div className="form-group">
            <label className="form-label" htmlFor="department-name">Department Name *</label>
            <input
              id="department-name"
              className="form-input"
              value={form.department_name}
              onChange={event => setForm(current => ({ ...current, department_name: event.target.value }))}
              maxLength={100}
              required
              autoFocus
              placeholder="e.g. Mathematics"
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="department-code">Department Code *</label>
            <input
              id="department-code"
              className="form-input"
              value={form.department_code}
              onChange={event => setForm(current => ({ ...current, department_code: event.target.value.toUpperCase() }))}
              maxLength={20}
              required
              placeholder="e.g. MATH"
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="department-description">Description</label>
            <textarea
              id="department-description"
              className="form-input"
              value={form.description}
              onChange={event => setForm(current => ({ ...current, description: event.target.value }))}
              rows={3}
              style={{ resize: 'vertical' }}
              placeholder="Optional details about this department"
            />
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', paddingTop: 8, borderTop: '1px solid var(--border)' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              <Save size={14} /> {saving ? 'Saving…' : department ? 'Update Department' : 'Create Department'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function DeleteDepartmentModal({ department, onClose, onDeleted }) {
  const { success, error: toastError } = useToast();
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    setDeleting(true);
    try {
      const { data } = await api.delete(`/departments/${department.id}`);
      if (data.success) {
        success('Department deleted.');
        onDeleted();
        onClose();
      }
    } catch (requestError) {
      toastError(requestError.response?.data?.message || 'Failed to delete department.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={() => !deleting && onClose()}>
      <div className="modal" style={{ maxWidth: 440 }} onClick={event => event.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Delete Department</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div style={{ padding: '18px 24px 24px', display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', gap: 12, padding: 14, backgroundColor: 'var(--warning-light)', borderRadius: 'var(--radius-sm)' }}>
            <AlertTriangle size={20} style={{ color: 'var(--warning)', flexShrink: 0 }} />
            <p>
              Delete <strong>{department.department_name}</strong>? Departments assigned to teachers or courses cannot be deleted.
            </p>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} disabled={deleting}>Cancel</button>
            <button type="button" className="btn btn-sm" onClick={handleDelete} disabled={deleting} style={{ backgroundColor: 'var(--danger)', color: '#fff', border: 'none' }}>
              {deleting ? 'Deleting…' : 'Delete Department'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DepartmentsPage() {
  const { error: toastError } = useToast();
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0 });
  const [formDepartment, setFormDepartment] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleteDepartment, setDeleteDepartment] = useState(null);

  const fetchDepartments = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (search) params.set('search', search);
      const { data } = await api.get(`/departments?${params}`);
      if (data.success) {
        setDepartments(data.data.departments || []);
        setPagination(data.data.pagination || { total: 0, totalPages: 0 });
      }
    } catch (requestError) {
      const message = requestError.response?.data?.message || 'Failed to load faculty departments.';
      setLoadError(message);
      toastError(message);
    } finally {
      setLoading(false);
    }
  }, [page, search, toastError]);

  useEffect(() => {
    fetchDepartments();
  }, [fetchDepartments]);

  function submitSearch(event) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  function handleDeleted() {
    if (departments.length === 1 && page > 1) {
      setPage(current => current - 1);
    } else {
      fetchDepartments();
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {(formOpen || formDepartment) && (
        <DepartmentFormModal
          department={formDepartment}
          onClose={() => { setFormOpen(false); setFormDepartment(null); }}
          onSaved={fetchDepartments}
        />
      )}
      {deleteDepartment && (
        <DeleteDepartmentModal
          department={deleteDepartment}
          onClose={() => setDeleteDepartment(null)}
          onDeleted={handleDeleted}
        />
      )}

      <section className="card" style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', gap: 16 }}>
        <div style={{ width: 48, height: 48, borderRadius: 'var(--radius-md)', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
          <Building2 size={24} />
        </div>
        <div>
          <h2 style={{ fontSize: '1rem', fontWeight: 800 }}>Faculty Department Setup</h2>
          <p style={{ marginTop: 4 }}>Create and maintain departments here, then select one when adding or editing a faculty member.</p>
        </div>
      </section>

      <section className="card" style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <form onSubmit={submitSearch} style={{ display: 'flex', gap: 8, flex: 1, minWidth: 220 }}>
          <div className="search-input-wrapper" style={{ flex: 1 }}>
            <Search size={15} />
            <input
              className="form-input"
              value={searchInput}
              onChange={event => setSearchInput(event.target.value)}
              placeholder="Search departments by name or code"
              aria-label="Search departments"
            />
          </div>
          <button type="submit" className="btn btn-secondary btn-sm">Search</button>
        </form>
        <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Users size={15} /> {pagination.total || 0} department{pagination.total === 1 ? '' : 's'}
        </span>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setFormOpen(true)}>
          <Plus size={15} /> Add Department
        </button>
      </section>

      <section className="card" style={{ overflow: 'hidden' }}>
        {loadError ? (
          <div role="alert" style={{ padding: 24, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <p style={{ color: 'var(--danger)' }}>{loadError}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={fetchDepartments}>Retry</button>
          </div>
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 620 }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
                    <th style={{ padding: '14px 18px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>DEPARTMENT</th>
                    <th style={{ padding: '14px 18px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>CODE</th>
                    <th style={{ padding: '14px 18px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>DESCRIPTION</th>
                    <th style={{ padding: '14px 18px', fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'right' }}>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan="4" style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>Loading departments…</td></tr>
                  ) : departments.length ? departments.map(department => (
                    <tr key={department.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '14px 18px', fontWeight: 700 }}>{department.department_name}</td>
                      <td style={{ padding: '14px 18px' }}>
                        <span className="badge badge-slate">{department.department_code}</span>
                      </td>
                      <td style={{ padding: '14px 18px', color: 'var(--text-secondary)', maxWidth: 420 }}>{department.description || '—'}</td>
                      <td style={{ padding: '14px 18px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 6 }}>
                          <button type="button" className="icon-btn btn-sm" aria-label={`Edit ${department.department_name}`} onClick={() => setFormDepartment(department)}>
                            <Edit2 size={15} />
                          </button>
                          <button type="button" className="icon-btn btn-sm" aria-label={`Delete ${department.department_name}`} onClick={() => setDeleteDepartment(department)} style={{ color: 'var(--danger)' }}>
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan="4" style={{ padding: '36px 20px', textAlign: 'center' }}>
                        <Building2 size={28} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
                        <p style={{ fontWeight: 700 }}>{search ? 'No departments match your search.' : 'No faculty departments have been added yet.'}</p>
                        {!search && <p style={{ marginTop: 4 }}>Add a department to make it available in the teacher form.</p>}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {pagination.totalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 18px', borderTop: '1px solid var(--border)' }}>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>Page {page} of {pagination.totalPages}</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn-secondary btn-sm" disabled={page <= 1 || loading} onClick={() => setPage(current => current - 1)}>
                    <ChevronLeft size={15} /> Previous
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" disabled={page >= pagination.totalPages || loading} onClick={() => setPage(current => current + 1)}>
                    Next <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
