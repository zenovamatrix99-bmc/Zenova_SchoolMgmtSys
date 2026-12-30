import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowDownToLine,
  BarChart3,
  BookOpenCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  FileText,
  Plus,
  Send,
  Users,
  X,
} from 'lucide-react';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import EmptyState from '../components/EmptyState';
import { TableSkeleton } from '../components/LoadingSkeleton';

const PAGE_SIZE = 20;
const FILE_LIMIT = 10 * 1024 * 1024;
const ALLOWED_FILE_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/plain',
]);

function localDateTimeValue(value) {
  const date = value ? new Date(value) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function isoDateTime(value) {
  return value ? new Date(value).toISOString() : null;
}

function displayDate(value) {
  return value ? new Date(value).toLocaleString() : '—';
}

function statusClass(status) {
  return {
    draft: 'badge-slate',
    scheduled: 'badge-sky',
    published: 'badge-emerald',
    archived: 'badge-red',
    pending: 'badge-amber',
    submitted: 'badge-sky',
    graded: 'badge-emerald',
    revision_requested: 'badge-red',
  }[status] || 'badge-slate';
}

function notifyDelivery(summary, success, toastError) {
  if (!summary) {
    success('Homework saved.');
    return;
  }
  const { sent = 0, failed = 0, skipped = 0 } = summary;
  if (failed || skipped) {
    toastError(`Saved. Notifications: ${sent} sent, ${failed} failed, ${skipped} skipped.`);
  } else {
    success(`Saved. Notifications sent to ${sent} student${sent === 1 ? '' : 's'}.`);
  }
}

function HomeworkFormModal({ open, onClose, onSaved, assignments, editData }) {
  const { success, error: toastError } = useToast();
  const [form, setForm] = useState({
    teacher_assignment_id: '',
    title: '',
    instructions: '',
    submission_type: 'text',
    target_mode: 'class',
    student_ids: [],
    publish_mode: 'draft',
    publish_at: '',
    due_at: localDateTimeValue(),
    max_marks: '100',
    allow_late: false,
    late_until: '',
    late_penalty_percent: '0',
  });
  const [students, setStudents] = useState([]);
  const [files, setFiles] = useState([]);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const hasSubmissions = Number(editData?.submitted_count || 0)
    + Number(editData?.graded_count || 0)
    + Number(editData?.revision_count || 0) > 0;

  useEffect(() => {
    if (!open) return;
    setForm(editData ? {
      teacher_assignment_id: editData.teacher_assignment_id,
      title: editData.title || '',
      instructions: editData.instructions || '',
      submission_type: editData.submission_type || 'text',
      target_mode: editData.target_mode || 'class',
      student_ids: editData.student_ids || [],
      publish_mode: editData.status === 'published' ? 'published' : editData.status === 'scheduled' ? 'scheduled' : 'draft',
      publish_at: editData.status === 'scheduled' ? localDateTimeValue(editData.publish_at) : '',
      due_at: localDateTimeValue(editData.due_at),
      max_marks: String(editData.max_marks ?? 100),
      allow_late: Boolean(editData.allow_late),
      late_until: editData.late_until ? localDateTimeValue(editData.late_until) : '',
      late_penalty_percent: String(editData.late_penalty_percent ?? 0),
    } : {
      teacher_assignment_id: assignments[0]?.id || '',
      title: '',
      instructions: '',
      submission_type: 'text',
      target_mode: 'class',
      student_ids: [],
      publish_mode: 'draft',
      publish_at: '',
      due_at: localDateTimeValue(),
      max_marks: '100',
      allow_late: false,
      late_until: '',
      late_penalty_percent: '0',
    });
    setFiles([]);
    setFormError('');
  }, [assignments, editData, open]);

  useEffect(() => {
    let active = true;
    if (!open || !form.teacher_assignment_id || form.target_mode !== 'selected_students') {
      setStudents([]);
      return () => { active = false; };
    }
    setLoadingRoster(true);
    api.get(`/homework/assignments/${form.teacher_assignment_id}/students`)
      .then(({ data }) => {
        if (!data.success) throw new Error(data.message || 'Could not load the class roster.');
        if (active) setStudents(data.data.students || []);
      })
      .catch((requestError) => {
        if (active) setFormError(requestError.response?.data?.message || requestError.message || 'Could not load the class roster.');
      })
      .finally(() => {
        if (active) setLoadingRoster(false);
      });
    return () => { active = false; };
  }, [form.target_mode, form.teacher_assignment_id, open]);

  function updateField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function toggleStudent(studentId) {
    setForm((current) => ({
      ...current,
      student_ids: current.student_ids.includes(studentId)
        ? current.student_ids.filter((id) => id !== studentId)
        : [...current.student_ids, studentId],
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');
    if (!form.title.trim()) {
      setFormError('Title is required.');
      return;
    }
    if (files.some((file) => !ALLOWED_FILE_TYPES.has(file.type) || file.size > FILE_LIMIT)) {
      setFormError('Attachments must be allowed document/image/text formats and 10 MB or smaller.');
      return;
    }
    if (form.publish_mode === 'scheduled' && !form.publish_at) {
      setFormError('Choose a publication date and time.');
      return;
    }

    const payload = {
      teacher_assignment_id: form.teacher_assignment_id,
      title: form.title.trim(),
      instructions: form.instructions.trim(),
      submission_type: form.submission_type,
      target_mode: form.target_mode,
      student_ids: form.target_mode === 'selected_students' ? form.student_ids : [],
      publish_at: form.publish_mode === 'draft'
        ? null
        : form.publish_mode === 'published'
          ? new Date().toISOString()
          : isoDateTime(form.publish_at),
      due_at: isoDateTime(form.due_at),
      max_marks: Number(form.max_marks),
      allow_late: form.allow_late,
      late_until: form.allow_late && form.late_until ? isoDateTime(form.late_until) : null,
      late_penalty_percent: form.allow_late ? Number(form.late_penalty_percent) : 0,
    };
    if (editData?.status === 'published') delete payload.publish_at;

    setSaving(true);
    try {
      const { data } = editData
        ? await api.patch(`/homework/${editData.id}`, payload)
        : await api.post('/homework', payload);
      if (!data.success) throw new Error(data.message || 'Could not save homework.');
      const homeworkId = data.data.homework.id;
      const uploadErrors = [];
      for (const file of files) {
        try {
          await api.post(`/homework/${homeworkId}/attachments`, file, {
            params: { filename: file.name },
            headers: { 'Content-Type': file.type },
          });
        } catch (uploadError) {
          uploadErrors.push(`${file.name}: ${uploadError.response?.data?.message || uploadError.message}`);
        }
      }
      notifyDelivery(data.data.notifications, success, toastError);
      if (uploadErrors.length > 0) toastError(`Homework saved, but some attachments failed: ${uploadErrors.join('; ')}`);
      onSaved();
      onClose();
    } catch (requestError) {
      const message = requestError.response?.data?.message || requestError.message || 'Could not save homework.';
      setFormError(message);
      toastError(message);
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;
  const assignmentLocked = Boolean(editData);
  return (
    <div className="modal-overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 760, maxHeight: '90vh', overflowY: 'auto' }}>
        <div className="modal-header">
          <h2 className="modal-title">{editData ? 'Edit Homework' : 'Create Homework'}</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: '20px 24px 24px' }}>
          {formError && <p className="login-field-error" role="alert">{formError}</p>}
          <label className="form-group">
            <span className="form-label">Class, section, and subject *</span>
            <select
              className="form-input"
              required
              value={form.teacher_assignment_id}
              disabled={assignmentLocked}
              onChange={(event) => setForm((current) => ({
                ...current,
                teacher_assignment_id: event.target.value,
                student_ids: [],
              }))}
            >
              <option value="">Select an assigned class</option>
              {assignments.map((assignment) => (
                <option key={assignment.id} value={assignment.id}>
                  {assignment.class_name} · {assignment.section_name} · {assignment.subject_name}
                </option>
              ))}
            </select>
          </label>

          <label className="form-group">
            <span className="form-label">Title *</span>
            <input className="form-input" required maxLength={200} value={form.title} onChange={(event) => updateField('title', event.target.value)} />
          </label>

          <label className="form-group">
            <span className="form-label">Instructions</span>
            <textarea className="form-input" rows={5} maxLength={20000} value={form.instructions} onChange={(event) => updateField('instructions', event.target.value)} />
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
            <label className="form-group">
              <span className="form-label">Submission type *</span>
              <select className="form-input" value={form.submission_type} disabled={hasSubmissions} onChange={(event) => updateField('submission_type', event.target.value)}>
                <option value="text">Written response</option>
                <option value="url">Web link</option>
              </select>
            </label>
            <label className="form-group">
              <span className="form-label">Target *</span>
              <select
                className="form-input"
                value={form.target_mode}
                disabled={editData?.status === 'published'}
                onChange={(event) => setForm((current) => ({
                  ...current,
                  target_mode: event.target.value,
                  student_ids: [],
                }))}
              >
                <option value="class">All active students in class</option>
                <option value="selected_students">Selected students</option>
              </select>
            </label>
            <label className="form-group">
              <span className="form-label">Maximum marks *</span>
              <input className="form-input" type="number" min="0.01" max="100000" step="0.01" required value={form.max_marks} onChange={(event) => updateField('max_marks', event.target.value)} />
            </label>
            <label className="form-group">
              <span className="form-label">Due date and time *</span>
              <input className="form-input" type="datetime-local" required value={form.due_at} onChange={(event) => updateField('due_at', event.target.value)} />
            </label>
          </div>

          {form.target_mode === 'selected_students' && (
            <fieldset className="card" style={{ padding: 14, maxHeight: 180, overflowY: 'auto' }}>
              <legend className="form-label">Assign to specific students *</legend>
              {loadingRoster ? <p>Loading students…</p> : students.length === 0 ? <p>No active enrolled students are available.</p> : (
                students.map((student) => (
                  <label key={student.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0' }}>
                    <input type="checkbox" checked={form.student_ids.includes(student.id)} onChange={() => toggleStudent(student.id)} />
                    <span>{student.first_name} {student.last_name} <small>({student.student_id})</small></span>
                  </label>
                ))
              )}
            </fieldset>
          )}

          {editData?.status !== 'published' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
              <label className="form-group">
                <span className="form-label">Publication</span>
                <select className="form-input" value={form.publish_mode} onChange={(event) => updateField('publish_mode', event.target.value)}>
                  <option value="draft">Save as draft</option>
                  <option value="published">Publish now</option>
                  <option value="scheduled">Schedule publication</option>
                </select>
              </label>
              {form.publish_mode === 'scheduled' && (
                <label className="form-group">
                  <span className="form-label">Publish date and time *</span>
                  <input className="form-input" type="datetime-local" required value={form.publish_at} onChange={(event) => updateField('publish_at', event.target.value)} />
                </label>
              )}
            </div>
          )}

          <fieldset className="card" style={{ padding: 14 }}>
            <legend className="form-label">Late submissions</legend>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <input type="checkbox" checked={form.allow_late} onChange={(event) => updateField('allow_late', event.target.checked)} />
              Accept work after the due date
            </label>
            {form.allow_late && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
                <label className="form-group">
                  <span className="form-label">Late cutoff (optional)</span>
                  <input className="form-input" type="datetime-local" value={form.late_until} onChange={(event) => updateField('late_until', event.target.value)} />
                </label>
                <label className="form-group">
                  <span className="form-label">Late mark penalty (%)</span>
                  <input className="form-input" type="number" min="0" max="100" step="0.01" value={form.late_penalty_percent} onChange={(event) => updateField('late_penalty_percent', event.target.value)} />
                </label>
              </div>
            )}
          </fieldset>

          <label className="form-group">
            <span className="form-label">Attachments (10 MB max each)</span>
            <input
              className="form-input"
              type="file"
              multiple
              accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,.txt"
              disabled={hasSubmissions}
              onChange={(event) => setFiles(Array.from(event.target.files || []))}
            />
            {files.length > 0 && <small>{files.map((file) => file.name).join(', ')}</small>}
          </label>

          {hasSubmissions && <p style={{ margin: 0, color: 'var(--text-muted)' }}>Submission type, student targets, and attachments are locked because submissions exist.</p>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving || loadingRoster}>
              <Check size={14} /> {saving ? 'Saving…' : editData ? 'Save changes' : 'Create homework'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function EvaluationModal({ item, onClose, onSaved }) {
  const { success, error: toastError } = useToast();
  const [status, setStatus] = useState('graded');
  const [marks, setMarks] = useState('');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const payload = { status, feedback };
      if (status === 'graded') payload.marks_awarded = Number(marks);
      const { data } = await api.patch(
        `/homework/${item.homeworkId}/submissions/${item.submissionId}`,
        payload
      );
      if (!data.success) throw new Error(data.message || 'Could not evaluate submission.');
      success(status === 'graded' ? 'Submission graded.' : 'Revision requested.');
      onSaved();
    } catch (requestError) {
      const message = requestError.response?.data?.message || requestError.message || 'Could not evaluate submission.';
      setFormError(message);
      toastError(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-overlay">
      <div className="modal" style={{ maxWidth: 520 }}>
        <div className="modal-header">
          <h2 className="modal-title">{item.studentName}</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '20px 24px 24px' }}>
          <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: 0 }}>{item.response}</p>
          {item.wasLate && <span className="badge badge-amber">Late submission</span>}
          <label className="form-group">
            <span className="form-label">Action</span>
            <select className="form-input" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="graded">Grade submission</option>
              <option value="revision_requested">Request revision</option>
            </select>
          </label>
          {status === 'graded' && (
            <label className="form-group">
              <span className="form-label">Marks (maximum {item.maxMarks})</span>
              <input className="form-input" type="number" min="0" max={item.maxMarks} step="0.01" required value={marks} onChange={(event) => setMarks(event.target.value)} />
              {item.wasLate && Number(item.penaltyPercent) > 0 && <small>A {item.penaltyPercent}% late penalty is applied automatically.</small>}
            </label>
          )}
          <label className="form-group">
            <span className="form-label">{status === 'revision_requested' ? 'Revision instructions *' : 'Feedback'}</span>
            <textarea className="form-input" rows={4} maxLength={5000} required={status === 'revision_requested'} value={feedback} onChange={(event) => setFeedback(event.target.value)} />
          </label>
          {formError && <p className="login-field-error" role="alert">{formError}</p>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>{saving ? 'Saving…' : 'Submit evaluation'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function StudentHomeworkView() {
  const { success, error: toastError } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [responses, setResponses] = useState({});
  const [submittingId, setSubmittingId] = useState('');
  const [details, setDetails] = useState({});

  const loadHomework = useCallback(async () => {
    try {
      const { data } = await api.get('/homework/my');
      if (!data.success) throw new Error(data.message || 'Could not load homework.');
      setItems(data.data || []);
    } catch (requestError) {
      toastError(requestError.response?.data?.message || requestError.message || 'Could not load homework.');
    } finally {
      setLoading(false);
    }
  }, [toastError]);

  useEffect(() => { loadHomework(); }, [loadHomework]);

  async function loadDetails(id) {
    if (details[id]) return;
    try {
      const { data } = await api.get(`/homework/${id}`);
      if (!data.success) throw new Error(data.message || 'Could not load homework materials.');
      setDetails((current) => ({ ...current, [id]: data.data }));
    } catch (requestError) {
      toastError(requestError.response?.data?.message || requestError.message || 'Could not load homework materials.');
    }
  }

  async function downloadAttachment(attachment) {
    try {
      const { data } = await api.get(`/homework/attachments/${attachment.id}`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = attachment.file_name;
      link.click();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      toastError(requestError.response?.data?.message || 'Could not download the attachment.');
    }
  }

  async function submit(item) {
    const response = (responses[item.id] ?? item.response ?? '').trim();
    if (!response) {
      toastError(item.submission_type === 'url' ? 'Enter a URL before submitting.' : 'Enter your response before submitting.');
      return;
    }
    setSubmittingId(item.id);
    try {
      const { data } = await api.post(`/homework/${item.id}/submissions`, { response });
      if (!data.success) throw new Error(data.message || 'Could not submit homework.');
      success(data.data.was_late ? 'Homework submitted as late.' : 'Homework submitted.');
      await loadHomework();
    } catch (requestError) {
      toastError(requestError.response?.data?.message || requestError.message || 'Could not submit homework.');
    } finally {
      setSubmittingId('');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h1 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.4rem' }}>My Homework</h1>
        <p style={{ margin: '5px 0 0', color: 'var(--text-secondary)' }}>Assignments for your enrolled classes.</p>
      </div>
      {loading ? <TableSkeleton rows={5} cols={4} /> : items.length === 0 ? (
        <EmptyState icon={BookOpenCheck} title="No homework assigned" description="Published assignments will appear here." />
      ) : items.map((item) => {
        const status = item.submission_status || 'pending';
        const canSubmit = status === 'pending' || status === 'revision_requested';
        return (
          <section className="card" key={item.id} style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-primary)' }}>{item.title}</h2>
                <p style={{ margin: '4px 0', color: 'var(--text-secondary)' }}>
                  {item.class_name} · {item.section_name} · {item.subject_name}
                </p>
              </div>
              <span className={`badge ${statusClass(status)}`}>{status.replaceAll('_', ' ')}</span>
            </div>
            {item.instructions && <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{item.instructions}</p>}
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
              <span>Due {displayDate(item.due_at)}</span>
              <span>Maximum {item.max_marks} marks</span>
              {item.was_late && <span className="badge badge-amber">Submitted late</span>}
              {item.marks_awarded !== null && item.marks_awarded !== undefined && <span>Marks: {item.marks_awarded}</span>}
            </div>
            {item.feedback && <p className="card" style={{ margin: 0, padding: 12 }}><strong>Teacher feedback:</strong> {item.feedback}</p>}
            <div>
              <button type="button" className="btn btn-outline btn-xs" onClick={() => loadDetails(item.id)}>
                <Download size={13} /> {details[item.id] ? 'Refresh materials' : 'View attachments'}
              </button>
              {details[item.id]?.attachments?.length > 0 && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                  {details[item.id].attachments.map((file) => (
                    <button key={file.id} type="button" className="btn btn-ghost btn-xs" onClick={() => downloadAttachment(file)}>
                      <ArrowDownToLine size={13} /> {file.file_name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {canSubmit && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label className="form-label" htmlFor={`homework-response-${item.id}`}>
                  {item.submission_type === 'url' ? 'Submission URL' : 'Your response'}
                </label>
                {item.submission_type === 'url' ? (
                  <input
                    id={`homework-response-${item.id}`}
                    className="form-input"
                    type="url"
                    value={responses[item.id] ?? item.response ?? ''}
                    onChange={(event) => setResponses((current) => ({ ...current, [item.id]: event.target.value }))}
                  />
                ) : (
                  <textarea
                    id={`homework-response-${item.id}`}
                    className="form-input"
                    rows={4}
                    maxLength={20000}
                    value={responses[item.id] ?? item.response ?? ''}
                    onChange={(event) => setResponses((current) => ({ ...current, [item.id]: event.target.value }))}
                  />
                )}
                <button type="button" className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }} disabled={submittingId === item.id} onClick={() => submit(item)}>
                  <Send size={14} /> {submittingId === item.id ? 'Submitting…' : status === 'revision_requested' ? 'Resubmit work' : 'Submit work'}
                </button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

export default function HomeworkPage() {
  const { user } = useAuth();
  if ((user?.role || '').toLowerCase() === 'student') return <StudentHomeworkView />;
  return <TeacherHomeworkView />;
}

function TeacherHomeworkView() {
  const { success, error: toastError } = useToast();
  const [items, setItems] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState(null);
  const [roster, setRoster] = useState([]);
  const [reports, setReports] = useState([]);
  const [reportType, setReportType] = useState('classes');
  const [tab, setTab] = useState('homework');
  const [classFilter, setClassFilter] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [reportFrom, setReportFrom] = useState('');
  const [reportTo, setReportTo] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ totalPages: 0, hasNextPage: false, hasPrevPage: false });
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editData, setEditData] = useState(null);
  const [evaluationTarget, setEvaluationTarget] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [busyAction, setBusyAction] = useState('');

  const classes = useMemo(() => {
    const map = new Map();
    assignments.forEach((assignment) => map.set(assignment.class_id, assignment.class_name));
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [assignments]);
  const subjects = useMemo(() => {
    const map = new Map();
    assignments.forEach((assignment) => map.set(assignment.subject_id, assignment.subject_name));
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [assignments]);

  const loadAssignments = useCallback(async () => {
    try {
      const { data } = await api.get('/teacher-assignments', { params: { page: 1, limit: 100 } });
      if (!data.success) throw new Error(data.message || 'Could not load assigned classes.');
      setAssignments(data.data.assignments || []);
    } catch (requestError) {
      toastError(requestError.response?.data?.message || requestError.message || 'Could not load assigned classes.');
    }
  }, [toastError]);

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/homework', {
        params: {
          page,
          limit: PAGE_SIZE,
          class_id: classFilter || undefined,
          subject_id: subjectFilter || undefined,
          status: statusFilter || undefined,
        },
      });
      if (!data.success) throw new Error(data.message || 'Could not load homework.');
      setItems(data.data.homework || []);
      setPagination(data.data.pagination || {});
      if (selectedId && !(data.data.homework || []).some((item) => item.id === selectedId)) {
        setSelectedId('');
        setDetail(null);
        setRoster([]);
      }
    } catch (requestError) {
      toastError(requestError.response?.data?.message || requestError.message || 'Could not load homework.');
    } finally {
      setLoading(false);
    }
  }, [classFilter, page, selectedId, statusFilter, subjectFilter, toastError]);

  const loadDetail = useCallback(async (id) => {
    if (!id) return;
    setDetailLoading(true);
    try {
      const [detailResponse, rosterResponse] = await Promise.all([
        api.get(`/homework/${id}`),
        api.get(`/homework/${id}/roster`),
      ]);
      if (!detailResponse.data.success || !rosterResponse.data.success) {
        throw new Error('Could not load homework details and student status.');
      }
      setDetail(detailResponse.data.data);
      setRoster(rosterResponse.data.data.students || []);
    } catch (requestError) {
      toastError(requestError.response?.data?.message || requestError.message || 'Could not load homework details.');
    } finally {
      setDetailLoading(false);
    }
  }, [toastError]);

  useEffect(() => { loadAssignments(); }, [loadAssignments]);
  useEffect(() => { loadItems(); }, [loadItems]);
  useEffect(() => { if (selectedId) loadDetail(selectedId); }, [loadDetail, selectedId]);

  const reload = useCallback(async () => {
    await loadItems();
    if (selectedId) await loadDetail(selectedId);
  }, [loadDetail, loadItems, selectedId]);

  async function runAction(action, id) {
    setBusyAction(action);
    try {
      let response;
      if (action === 'publish') response = await api.post(`/homework/${id}/publish`);
      else if (action === 'archive') response = await api.delete(`/homework/${id}`);
      else response = await api.post(`/homework/${id}/reminders`);
      if (!response.data.success) throw new Error(response.data.message || 'Could not complete the action.');
      if (response.data.data?.notifications) notifyDelivery(response.data.data.notifications, success, toastError);
      else if (action === 'reminders') {
        const result = response.data.data;
        success(`Reminders: ${result.sent} sent, ${result.failed} failed, ${result.skipped} skipped.`);
      } else {
        success(response.data.message || 'Homework updated.');
      }
      await reload();
    } catch (requestError) {
      toastError(requestError.response?.data?.message || requestError.message || 'Could not complete the action.');
    } finally {
      setBusyAction('');
    }
  }

  async function loadReport() {
    setReportLoading(true);
    try {
      const endpoint = reportType === 'classes' ? '/homework/reports/classes' : '/homework/reports/students';
      const { data } = await api.get(endpoint, {
        params: {
          class_id: classFilter || undefined,
          subject_id: subjectFilter || undefined,
          from: reportFrom || undefined,
          to: reportTo || undefined,
        },
      });
      if (!data.success) throw new Error(data.message || 'Could not load report.');
      setReports(data.data || []);
    } catch (requestError) {
      toastError(requestError.response?.data?.message || requestError.message || 'Could not load report.');
    } finally {
      setReportLoading(false);
    }
  }

  async function exportReport() {
    try {
      const { data } = await api.get('/homework/reports/export', {
        params: {
          type: reportType,
          class_id: classFilter || undefined,
          subject_id: subjectFilter || undefined,
          from: reportFrom || undefined,
          to: reportTo || undefined,
        },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `homework-${reportType}-report.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      toastError(requestError.response?.data?.message || 'Could not export report.');
    }
  }

  const selected = items.find((item) => item.id === selectedId);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.4rem' }}>Homework Dashboard</h1>
          <p style={{ margin: '5px 0 0', color: 'var(--text-secondary)' }}>Create, publish, review, and report on assignments.</p>
        </div>
        {tab === 'homework' && (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => { setEditData(null); setFormOpen(true); }} disabled={!assignments.length}>
            <Plus size={15} /> Create Homework
          </button>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--border)' }}>
        <button type="button" className={`btn btn-sm ${tab === 'homework' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab('homework')}>
          <ClipboardList size={15} /> Homework
        </button>
        <button type="button" className={`btn btn-sm ${tab === 'reports' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { setTab('reports'); loadReport(); }}>
          <BarChart3 size={15} /> Reports
        </button>
      </div>

      {tab === 'homework' ? (
        <>
          <div className="card" style={{ padding: 14, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <select aria-label="Filter by class" className="form-input" style={{ width: 190 }} value={classFilter} onChange={(event) => { setClassFilter(event.target.value); setPage(1); }}>
              <option value="">All classes</option>
              {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <select aria-label="Filter by subject" className="form-input" style={{ width: 190 }} value={subjectFilter} onChange={(event) => { setSubjectFilter(event.target.value); setPage(1); }}>
              <option value="">All subjects</option>
              {subjects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <select aria-label="Filter by status" className="form-input" style={{ width: 170 }} value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}>
              <option value="">Active statuses</option>
              {['draft', 'scheduled', 'published', 'archived'].map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
            </select>
          </div>

          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            {loading ? <TableSkeleton rows={5} cols={7} /> : items.length === 0 ? (
              <EmptyState icon={ClipboardList} title="No homework found" description="Create an assignment or adjust the filters." />
            ) : (
              <div className="table-container" style={{ border: 'none' }}>
                <table className="custom-table">
                  <thead>
                    <tr><th>Title</th><th>Class / Subject</th><th>Due</th><th>Status</th><th>Submitted</th><th>Pending</th><th>Graded</th></tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.id} onClick={() => setSelectedId(item.id)} style={{ cursor: 'pointer', background: item.id === selectedId ? 'var(--bg-muted)' : undefined }}>
                        <td><strong>{item.title}</strong><div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{item.target_mode === 'class' ? 'Whole class' : 'Selected students'}</div></td>
                        <td>{item.class_name} · {item.section_name}<div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{item.subject_name}</div></td>
                        <td>{displayDate(item.due_at)}</td>
                        <td><span className={`badge ${statusClass(item.status)}`}>{item.status}</span></td>
                        <td>{item.submitted_count}</td><td>{item.pending_count}</td><td>{item.graded_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div style={{ padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border)' }}>
              <small>{pagination.total || 0} assignments · Page {page}{pagination.totalPages ? ` of ${pagination.totalPages}` : ''}</small>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn btn-outline btn-xs" disabled={!pagination.hasPrevPage} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronLeft size={14} /> Previous</button>
                <button type="button" className="btn btn-outline btn-xs" disabled={!pagination.hasNextPage} onClick={() => setPage((value) => value + 1)}>Next <ChevronRight size={14} /></button>
              </div>
            </div>
          </div>

          {selectedId && (
            <section className="card" style={{ padding: 18 }}>
              {detailLoading || !detail ? <TableSkeleton rows={3} cols={4} /> : (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                    <div>
                      <h2 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.1rem' }}>{detail.homework.title}</h2>
                      <p style={{ margin: '5px 0', color: 'var(--text-secondary)' }}>
                        {detail.homework.class_name} · {detail.homework.section_name} · {detail.homework.subject_name}
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {(detail.homework.status === 'draft' || detail.homework.status === 'scheduled') && (
                        <button type="button" className="btn btn-primary btn-xs" disabled={Boolean(busyAction)} onClick={() => runAction('publish', selectedId)}><Send size={13} /> Publish now</button>
                      )}
                      {detail.homework.status !== 'archived' && (
                        <>
                          {detail.homework.status !== 'published' && (
                            <button type="button" className="btn btn-outline btn-xs" onClick={() => { setEditData({ ...detail.homework, ...selected, ...detail }); setFormOpen(true); }}>Edit</button>
                          )}
                          {detail.homework.status === 'published' && (
                            <>
                              <button type="button" className="btn btn-outline btn-xs" disabled={Boolean(busyAction)} onClick={() => runAction('remind', selectedId)}><Send size={13} /> Remind pending</button>
                              <button type="button" className="btn btn-outline btn-xs" onClick={() => { setEditData({ ...detail.homework, ...selected, ...detail }); setFormOpen(true); }}>Edit details</button>
                            </>
                          )}
                          <button type="button" className="btn btn-ghost btn-xs" disabled={Boolean(busyAction)} onClick={() => window.confirm('Archive this homework? It will no longer be visible to students, and submissions will be preserved.') && runAction('archive', selectedId)}>
                            <Archive size={13} /> Archive
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '12px 0' }}>
                    {[
                      ['Assigned', detail.counts?.assigned || 0],
                      ['Pending', detail.counts?.pending || 0],
                      ['Submitted', detail.counts?.submitted || 0],
                      ['Graded', detail.counts?.graded || 0],
                      ['Revision requested', detail.counts?.revision_requested || 0],
                    ].map(([label, count]) => (
                      <div key={label} className="card" style={{ padding: '9px 13px' }}><strong>{count}</strong><span style={{ marginLeft: 6, color: 'var(--text-muted)' }}>{label}</span></div>
                    ))}
                  </div>
                  {detail.attachments?.length > 0 && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                      {detail.attachments.map((file) => (
                        <AttachmentButton key={file.id} file={file} onRemoved={reload} />
                      ))}
                    </div>
                  )}
                  <h3 style={{ margin: '16px 0 8px', fontSize: '0.95rem' }}><Users size={15} style={{ verticalAlign: 'middle' }} /> Student submission status</h3>
                  {roster.length === 0 ? (
                    <p style={{ color: 'var(--text-muted)' }}>No active students were enrolled when this assignment was published.</p>
                  ) : (
                    <div className="table-container" style={{ border: 'none' }}>
                      <table className="custom-table">
                        <thead><tr><th>Student</th><th>Status</th><th>Submitted</th><th>Timing</th><th>Marks</th><th>Review</th></tr></thead>
                        <tbody>
                          {roster.map((student) => (
                            <tr key={student.student_id}>
                              <td>{student.first_name} {student.last_name}<div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{student.student_number}</div></td>
                              <td><span className={`badge ${statusClass(student.submission_status)}`}>{student.submission_status.replaceAll('_', ' ')}</span></td>
                              <td>{displayDate(student.submitted_at)}</td>
                              <td>{student.submission_id ? student.was_late ? <span className="badge badge-amber">Late</span> : <span className="badge badge-emerald">On time</span> : '—'}</td>
                              <td>{student.marks_awarded ?? '—'}</td>
                              <td>
                                {student.submission_status === 'submitted' && (
                                  <button type="button" className="btn btn-outline btn-xs" onClick={() => setEvaluationTarget({
                                    homeworkId: selectedId,
                                    submissionId: student.submission_id,
                                    studentName: `${student.first_name} ${student.last_name}`,
                                    response: student.response,
                                    wasLate: student.was_late,
                                    maxMarks: detail.homework.max_marks,
                                    penaltyPercent: detail.homework.late_penalty_percent,
                                  })}>Review</button>
                                )}
                                {student.submission_type === 'url' && student.response && (
                                  <a className="btn btn-ghost btn-xs" href={student.response} target="_blank" rel="noreferrer">Open link</a>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </section>
          )}
        </>
      ) : (
        <section className="card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end', marginBottom: 16 }}>
            <label className="form-group">
              <span className="form-label">Report</span>
              <select className="form-input" value={reportType} onChange={(event) => setReportType(event.target.value)}>
                <option value="classes">Class submission rates</option>
                <option value="students">Student consistency</option>
              </select>
            </label>
            <label className="form-group">
              <span className="form-label">Class</span>
              <select className="form-input" value={classFilter} onChange={(event) => setClassFilter(event.target.value)}>
                <option value="">All classes</option>
                {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label className="form-group">
              <span className="form-label">Subject</span>
              <select className="form-input" value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)}>
                <option value="">All subjects</option>
                {subjects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label className="form-group"><span className="form-label">From</span><input type="date" className="form-input" value={reportFrom} onChange={(event) => setReportFrom(event.target.value)} /></label>
            <label className="form-group"><span className="form-label">To</span><input type="date" className="form-input" value={reportTo} onChange={(event) => setReportTo(event.target.value)} /></label>
            <button type="button" className="btn btn-primary btn-sm" onClick={loadReport} disabled={reportLoading}><BarChart3 size={14} /> {reportLoading ? 'Loading…' : 'Run report'}</button>
            <button type="button" className="btn btn-outline btn-sm" onClick={exportReport}><Download size={14} /> Export CSV</button>
          </div>
          {reportLoading ? <TableSkeleton rows={4} cols={6} /> : reports.length === 0 ? (
            <EmptyState icon={BarChart3} title="No report data" description="Published homework will appear here." />
          ) : reportType === 'classes' ? (
            <div className="table-container" style={{ border: 'none' }}>
              <table className="custom-table">
                <thead><tr><th>Class / Section</th><th>Subject</th><th>Assignments</th><th>Assigned</th><th>Submitted</th><th>Graded</th><th>Rate</th></tr></thead>
                <tbody>{reports.map((row) => <tr key={`${row.class_id}-${row.section_id}-${row.subject_name}`}><td>{row.class_name} · {row.section_name}</td><td>{row.subject_name}</td><td>{row.homework_count}</td><td>{row.assigned_count}</td><td>{row.submitted_count}</td><td>{row.graded_count}</td><td>{row.submission_rate}%</td></tr>)}</tbody>
              </table>
            </div>
          ) : (
            <div className="table-container" style={{ border: 'none' }}>
              <table className="custom-table">
                <thead><tr><th>Student</th><th>Class / Section</th><th>Assigned</th><th>Submitted</th><th>On time</th><th>Late</th><th>Graded</th><th>Consistency</th></tr></thead>
                <tbody>{reports.map((row) => <tr key={row.student_id}><td>{row.first_name} {row.last_name}<div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{row.student_number}</div></td><td>{row.class_name} · {row.section_name}</td><td>{row.assigned_count}</td><td>{row.submitted_count}</td><td>{row.on_time_count}</td><td>{row.late_count}</td><td>{row.graded_count}</td><td>{row.consistency_rate}%</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <HomeworkFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={reload}
        assignments={assignments}
        editData={editData}
      />
      {evaluationTarget && (
        <EvaluationModal
          item={evaluationTarget}
          onClose={() => setEvaluationTarget(null)}
          onSaved={() => { setEvaluationTarget(null); reload(); }}
        />
      )}
    </div>
  );
}

function AttachmentButton({ file, onRemoved }) {
  const { success, error: toastError } = useToast();

  async function download() {
    try {
      const { data } = await api.get(`/homework/attachments/${file.id}`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.file_name;
      link.click();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      toastError(requestError.response?.data?.message || 'Could not download attachment.');
    }
  }

  async function remove() {
    if (!window.confirm(`Remove "${file.file_name}"?`)) return;
    try {
      const { data } = await api.delete(`/homework/attachments/${file.id}`);
      if (!data.success) throw new Error(data.message || 'Could not remove attachment.');
      success('Attachment removed.');
      onRemoved();
    } catch (requestError) {
      toastError(requestError.response?.data?.message || requestError.message || 'Could not remove attachment.');
    }
  }

  return (
    <span className="card" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 9px' }}>
      <FileText size={14} />
      <button type="button" className="btn btn-ghost btn-xs" onClick={download}>{file.file_name}</button>
      <button type="button" className="btn btn-ghost btn-xs" onClick={remove} aria-label={`Remove ${file.file_name}`}><X size={12} /></button>
    </span>
  );
}
