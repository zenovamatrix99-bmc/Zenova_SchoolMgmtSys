import { useCallback, useEffect, useState } from 'react';
import { BookOpen, CheckSquare, History, Link2, Pencil, Search, X } from 'lucide-react';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import EmptyState from '../components/EmptyState';
import { TableSkeleton } from '../components/LoadingSkeleton';

async function fetchAllPages(path, collectionKey) {
  const firstResponse = await api.get(`${path}?page=1&limit=100`);
  if (!firstResponse.data.success) {
    throw new Error(`Failed to load ${collectionKey}.`);
  }
  const firstPage = firstResponse.data.data;
  const totalPages = firstPage.pagination?.totalPages || 1;
  const remainingResponses = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) => (
      api.get(`${path}?page=${index + 2}&limit=100`)
    ))
  );
  return [
    ...(firstPage[collectionKey] || []),
    ...remainingResponses.flatMap(response => response.data.data?.[collectionKey] || []),
  ];
}

export default function ClassSubjectMappingPage() {
  const { user } = useAuth();
  const { success, error: toastError } = useToast();
  const isAdmin = (user?.role || '').toLowerCase() === 'admin';
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [mappings, setMappings] = useState([]);
  const [classId, setClassId] = useState('');
  const [selectedSubjectIds, setSelectedSubjectIds] = useState([]);
  const [subjectSearch, setSubjectSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editReason, setEditReason] = useState('');
  const [showAuditHistory, setShowAuditHistory] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [loadedClasses, loadedSubjects, mappingResponse] = await Promise.all([
        fetchAllPages('/classes', 'classes'),
        fetchAllPages('/subjects', 'subjects'),
        api.get('/class-subject-mappings'),
      ]);
      if (!mappingResponse.data.success) {
        throw new Error('Failed to load class-subject mappings.');
      }
      setClasses(loadedClasses);
      setSubjects(loadedSubjects);
      const loadedMappings = mappingResponse.data.data.mappings || [];
      setMappings(loadedMappings);
      return loadedMappings;
    } catch (err) {
      toastError(err.response?.data?.message || err.message || 'Failed to load class-subject mappings.');
      return null;
    } finally {
      setLoading(false);
    }
  }, [toastError]);

  useEffect(() => {
    if (isAdmin) loadData();
  }, [isAdmin, loadData]);

  function handleClassChange(nextClassId) {
    setClassId(nextClassId);
    setIsEditing(false);
    setEditReason('');
    setShowAuditHistory(false);
    setAuditLogs([]);
    setAuditError('');
    setSelectedSubjectIds(
      mappings
        .filter(mapping => mapping.class_id === nextClassId)
        .map(mapping => mapping.subject_id)
    );
    setSubjectSearch('');
  }

  function toggleSubject(subjectId) {
    setSelectedSubjectIds(current => (
      current.includes(subjectId)
        ? current.filter(id => id !== subjectId)
        : [...current, subjectId]
    ));
  }

  async function loadAuditHistory(targetClassId = classId) {
    if (!targetClassId) return;
    setAuditLoading(true);
    setAuditError('');
    try {
      const { data } = await api.get('/audit-logs', {
        params: {
          entity_type: 'class_subject_mapping',
          entity_id: targetClassId,
          page: 1,
          limit: 10,
        },
      });
      if (!data.success) throw new Error(data.message || 'Failed to load mapping audit history.');
      setAuditLogs(data.data.logs || []);
    } catch (err) {
      const message = err.response?.data?.message || err.message || 'Failed to load mapping audit history.';
      setAuditError(message);
    } finally {
      setAuditLoading(false);
    }
  }

  async function toggleAuditHistory() {
    const shouldShow = !showAuditHistory;
    setShowAuditHistory(shouldShow);
    if (shouldShow) await loadAuditHistory();
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!classId) {
      toastError('Select a class first.');
      return;
    }

    setSaving(true);
    try {
      const { data } = await api.put(`/class-subject-mappings/${classId}`, {
        subject_ids: selectedSubjectIds,
        reason: editReason,
      });
      if (!data.success) throw new Error(data.message || 'Failed to save subject mappings.');
      const loadedMappings = await loadData();
      if (!loadedMappings) return;
      setSelectedSubjectIds(
        loadedMappings
          .filter(mapping => mapping.class_id === classId)
          .map(mapping => mapping.subject_id)
      );
      setIsEditing(false);
      setEditReason('');
      await loadAuditHistory(classId);
      success(data.data.changed ? 'Subject mappings saved and added to audit history.' : 'Subject mappings are already up to date.');
    } catch (err) {
      toastError(err.response?.data?.message || err.message || 'Failed to save subject mappings.');
    } finally {
      setSaving(false);
    }
  }

  if (!isAdmin) {
    return (
      <div className="page-container">
        <div className="page-header">
          <div>
            <h1 className="page-title">Class &amp; Subject Mapping</h1>
            <p className="page-subtitle">This feature is available to administrators only.</p>
          </div>
        </div>
      </div>
    );
  }

  const normalizedSearch = subjectSearch.trim().toLowerCase();
  const filteredSubjects = subjects.filter(subject => (
    `${subject.subject_name} ${subject.subject_code}`.toLowerCase().includes(normalizedSearch)
  ));
  const currentClassMappings = mappings.filter(mapping => mapping.class_id === classId);

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Class &amp; Subject Mapping</h1>
          <p className="page-subtitle">Choose which subjects are offered to each class.</p>
        </div>
      </div>

      <div className="card" style={{ padding: 20 }}>
        <div className="form-group" style={{ maxWidth: 480 }}>
          <label className="form-label" htmlFor="mapping-class">Select Class *</label>
          <select id="mapping-class" className="form-input" value={classId} onChange={e => handleClassChange(e.target.value)} disabled={saving}>
            <option value="">Select a class</option>
            {classes.map(item => (
              <option key={item.id} value={item.id}>
                {item.class_name}{item.section_names ? ` (${item.section_names})` : ''}
              </option>
            ))}
          </select>
        </div>

        {classId && (
          <section style={{ marginTop: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <div>
                <h2 className="card-title" style={{ margin: 0 }}>{isEditing ? 'Edit Subjects' : 'Mapped Subjects'}</h2>
                <p className="page-subtitle" style={{ marginTop: 4 }}>
                  {isEditing ? 'Changes require a reason and are recorded in the audit history.' : 'These subjects are currently mapped to this class.'}
                </p>
              </div>
              {!isEditing ? (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setSelectedSubjectIds(currentClassMappings.map(mapping => mapping.subject_id));
                    setIsEditing(true);
                  }}
                  disabled={loading}
                >
                  <Pencil size={15} /> {currentClassMappings.length ? 'Edit Mappings' : 'Map Subjects'}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setSelectedSubjectIds(currentClassMappings.map(mapping => mapping.subject_id));
                    setEditReason('');
                    setSubjectSearch('');
                    setIsEditing(false);
                  }}
                  disabled={saving}
                >
                  <X size={15} /> Cancel
                </button>
              )}
            </div>

            {!isEditing ? (
              currentClassMappings.length ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                  {currentClassMappings.map(mapping => (
                    <div
                      key={mapping.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: '12px 14px',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-surface)',
                      }}
                    >
                      <BookOpen size={17} color="var(--primary)" />
                      <span>
                        <span style={{ display: 'block', fontWeight: 600, color: 'var(--text-primary)' }}>{mapping.subject_name}</span>
                        <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)' }}>{mapping.subject_code}</span>
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="page-subtitle">No subjects are mapped to this class yet.</p>
              )
            ) : (
              <form onSubmit={handleSave}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                  <p className="page-subtitle">Choose the subjects to map to this class.</p>
                  <span className="badge badge-primary">{selectedSubjectIds.length} selected</span>
                </div>

                <div style={{ position: 'relative', marginBottom: 14 }}>
                  <Search size={16} style={{ position: 'absolute', top: '50%', left: 12, transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    type="search"
                    className="form-input"
                    aria-label="Search subjects"
                    placeholder="Search by subject name or code..."
                    value={subjectSearch}
                    onChange={e => setSubjectSearch(e.target.value)}
                    style={{ paddingLeft: 38 }}
                  />
                </div>

                {loading ? <TableSkeleton rows={5} columns={2} /> : subjects.length === 0 ? (
                  <EmptyState icon={BookOpen} title="No subjects available" description="Create subjects before mapping them to a class." />
                ) : filteredSubjects.length === 0 ? (
                  <EmptyState icon={Search} title="No matching subjects" description="Try a different search term." />
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
                    {filteredSubjects.map(subject => {
                      const checked = selectedSubjectIds.includes(subject.id);
                      return (
                        <label
                          key={subject.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 12,
                            padding: '12px 14px',
                            border: `1px solid ${checked ? 'var(--primary)' : 'var(--border)'}`,
                            borderRadius: 'var(--radius-sm)',
                            background: checked ? 'var(--primary-light)' : 'var(--bg-surface)',
                            cursor: saving ? 'wait' : 'pointer',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={saving}
                            onChange={() => toggleSubject(subject.id)}
                          />
                          <span style={{ flex: 1 }}>
                            <span style={{ display: 'block', fontWeight: 600, color: 'var(--text-primary)' }}>{subject.subject_name}</span>
                            <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)' }}>{subject.subject_code}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}

                <div className="form-group" style={{ marginTop: 16 }}>
                  <label className="form-label" htmlFor="mapping-edit-reason">Reason for change *</label>
                  <textarea
                    id="mapping-edit-reason"
                    className="form-input"
                    rows={3}
                    minLength={5}
                    maxLength={500}
                    required
                    value={editReason}
                    onChange={e => setEditReason(e.target.value)}
                    placeholder="Explain why these class-subject mappings are changing."
                    disabled={saving}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 18, marginTop: 18, borderTop: '1px solid var(--border)' }}>
                  <button type="submit" className="btn btn-primary" disabled={saving || loading}>
                    <Link2 size={16} /> {saving ? 'Saving…' : 'Save Mappings'}
                  </button>
                </div>
              </form>
            )}

            <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={toggleAuditHistory}>
                <History size={15} /> {showAuditHistory ? 'Hide Audit History' : 'View Audit History'}
              </button>
              {showAuditHistory && (
                <div style={{ display: 'grid', gap: 12, marginTop: 14 }}>
                  {auditLoading ? <TableSkeleton rows={2} columns={2} /> : auditError ? (
                    <p role="alert" style={{ color: 'var(--danger)' }}>{auditError}</p>
                  ) : auditLogs.length === 0 ? (
                    <p className="page-subtitle">No mapping changes have been recorded for this class.</p>
                  ) : auditLogs.map(log => (
                    <article key={log.id} style={{ padding: 14, border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
                        <strong>{log.user_name || 'Administrator'}</strong>
                        <span className="page-subtitle">{new Date(log.created_at).toLocaleString()}</span>
                      </div>
                      <p style={{ marginTop: 6 }}><strong>Reason:</strong> {log.reason || 'Not provided'}</p>
                      <p className="page-subtitle" style={{ marginTop: 6 }}>
                        <strong>Before:</strong> {log.old_values?.subjects?.map(subject => subject.subject_name).join(', ') || 'No subjects'}
                      </p>
                      <p className="page-subtitle" style={{ marginTop: 3 }}>
                        <strong>After:</strong> {log.new_values?.subjects?.map(subject => subject.subject_name).join(', ') || 'No subjects'}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
        {!classId && !loading && (
          <EmptyState icon={CheckSquare} title="Choose a class to begin" description="The subject checklist will appear after you select a class." />
        )}
        {loading && !classId && (
          <div style={{ marginTop: 16 }}>
            <TableSkeleton rows={4} columns={2} />
          </div>
        )}
      </div>
    </div>
  );
}
