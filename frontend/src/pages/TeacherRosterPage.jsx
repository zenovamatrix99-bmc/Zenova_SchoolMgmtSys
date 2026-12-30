import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarDays,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import api from '../api/api';
import { useToast } from '../context/ToastContext';

const WEEKDAYS = [
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
  { value: 7, label: 'Sunday' },
];

const SUBSTITUTE_STATUSES = ['assigned', 'active', 'completed', 'cancelled'];

function listFromResponse(data, key) {
  const payload = data?.data;
  if (Array.isArray(payload)) return payload;
  return payload?.[key] || payload?.items || [];
}

function localDateString() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function teacherLabel(teacher) {
  return `${teacher.first_name} ${teacher.last_name}${teacher.employee_id ? ` (${teacher.employee_id})` : ''}`;
}

function SelectField({ label, value, onChange, children, disabled = false, required = true }) {
  return (
    <label className="form-group">
      <span className="form-label">{label}{required ? ' *' : ''}</span>
      <select className="form-input" value={value} onChange={onChange} required={required} disabled={disabled}>
        {children}
      </select>
    </label>
  );
}

export default function TeacherRosterPage() {
  const { success, error: toastError } = useToast();
  const [tab, setTab] = useState('class-teachers');
  const [loadingMetadata, setLoadingMetadata] = useState(true);
  const [saving, setSaving] = useState(false);
  const [teachers, setTeachers] = useState([]);
  const [classes, setClasses] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [terms, setTerms] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [classSubjectMappings, setClassSubjectMappings] = useState([]);
  const [academicYearId, setAcademicYearId] = useState('');
  const [termId, setTermId] = useState('');
  const [classTeacherRows, setClassTeacherRows] = useState([]);
  const [fixedSlots, setFixedSlots] = useState([]);
  const [substitutes, setSubstitutes] = useState([]);

  const [classTeacherSections, setClassTeacherSections] = useState([]);
  const [fixedSections, setFixedSections] = useState([]);
  const [adhocSections, setAdhocSections] = useState([]);

  const [classTeacherForm, setClassTeacherForm] = useState({ teacher_id: '', class_id: '', section_id: '' });
  const [fixedForm, setFixedForm] = useState({
    teacher_id: '',
    class_id: '',
    section_id: '',
    subject_id: '',
    day_of_week: '1',
    period_number: '1',
    start_time: '09:00',
    end_time: '09:45',
  });
  const [adhocForm, setAdhocForm] = useState({
    original_teacher_id: '',
    substitute_teacher_id: '',
    class_id: '',
    section_id: '',
    subject_id: '',
    start_date: localDateString(),
    end_date: localDateString(),
    reason: '',
    notes: '',
  });

  const loadClassTeachers = useCallback(async () => {
    if (!academicYearId) {
      setClassTeacherRows([]);
      return;
    }
    try {
      const { data } = await api.get('/teacher-rosters/class-teachers', {
        params: { academic_year_id: academicYearId },
      });
      if (!data.success) throw new Error(data.message || 'Could not load class teacher assignments.');
      setClassTeacherRows(data.data.classTeachers || []);
    } catch (err) {
      toastError(err.response?.data?.message || err.message || 'Could not load class teacher assignments.');
    }
  }, [academicYearId, toastError]);

  const loadFixedSlots = useCallback(async () => {
    if (!academicYearId || !termId) {
      setFixedSlots([]);
      return;
    }
    try {
      const { data } = await api.get('/teacher-rosters/fixed', {
        params: { academic_year_id: academicYearId, term_id: termId },
      });
      if (!data.success) throw new Error(data.message || 'Could not load the fixed roster.');
      setFixedSlots(data.data.slots || []);
    } catch (err) {
      toastError(err.response?.data?.message || err.message || 'Could not load the fixed roster.');
    }
  }, [academicYearId, termId, toastError]);

  const loadSubstitutes = useCallback(async () => {
    if (!academicYearId) {
      setSubstitutes([]);
      return;
    }
    try {
      const { data } = await api.get('/substitutes', {
        params: { page: 1, limit: 100, academic_year_id: academicYearId },
      });
      if (!data.success) throw new Error(data.message || 'Could not load ad-hoc teacher assignments.');
      setSubstitutes(data.data.substitutes || []);
    } catch (err) {
      toastError(err.response?.data?.message || err.message || 'Could not load ad-hoc teacher assignments.');
    }
  }, [academicYearId, toastError]);

  useEffect(() => {
    let active = true;
    async function loadMetadata() {
      setLoadingMetadata(true);
      try {
        const [teacherRes, classRes, yearRes, subjectRes, mappingRes, termRes] = await Promise.all([
          api.get('/teachers', { params: { page: 1, limit: 100 } }),
          api.get('/classes', { params: { page: 1, limit: 100 } }),
          api.get('/academic-years', { params: { page: 1, limit: 100 } }),
          api.get('/subjects', { params: { page: 1, limit: 100 } }),
          api.get('/class-subject-mappings'),
          api.get('/terms', { params: { page: 1, limit: 100 } }),
        ]);
        if (![teacherRes, classRes, yearRes, subjectRes, mappingRes, termRes].every((response) => response.data?.success)) {
          throw new Error('Some roster setup data could not be loaded.');
        }

        const loadedTeachers = listFromResponse(teacherRes.data, 'teachers').filter((teacher) => teacher.status === 'active');
        const loadedYears = listFromResponse(yearRes.data, 'academicYears');
        const loadedClasses = listFromResponse(classRes.data, 'classes');
        const loadedTerms = listFromResponse(termRes.data, 'terms');
        if (!active) return;
        setTeachers(loadedTeachers);
        setClasses(loadedClasses);
        setAcademicYears(loadedYears);
        setTerms(loadedTerms);
        setSubjects(listFromResponse(subjectRes.data, 'subjects'));
        setClassSubjectMappings(mappingRes.data.data?.mappings || []);

        const currentYear = loadedYears.find((year) => year.status === 'active' || year.is_current) || loadedYears[0];
        if (currentYear) {
          setAcademicYearId(currentYear.id);
          setTermId(loadedTerms.find((term) => term.academic_year_id === currentYear.id)?.id || '');
        }
      } catch (err) {
        if (active) toastError(err.response?.data?.message || err.message || 'Could not load roster setup data.');
      } finally {
        if (active) setLoadingMetadata(false);
      }
    }
    loadMetadata();
    return () => { active = false; };
  }, [toastError]);

  useEffect(() => { loadClassTeachers(); }, [loadClassTeachers]);
  useEffect(() => { loadFixedSlots(); }, [loadFixedSlots]);
  useEffect(() => { loadSubstitutes(); }, [loadSubstitutes]);

  useEffect(() => {
    let active = true;
    if (!classTeacherForm.class_id) {
      setClassTeacherSections([]);
      return () => { active = false; };
    }
    api.get('/sections', { params: { class_id: classTeacherForm.class_id, page: 1, limit: 100 } })
      .then(({ data }) => {
        if (!data.success) throw new Error(data.message || 'Could not load class sections.');
        if (active) setClassTeacherSections(listFromResponse(data, 'sections'));
      })
      .catch((err) => {
        if (active) toastError(err.response?.data?.message || err.message || 'Could not load class sections.');
      });
    return () => { active = false; };
  }, [classTeacherForm.class_id, toastError]);

  useEffect(() => {
    let active = true;
    if (!fixedForm.class_id) {
      setFixedSections([]);
      return () => { active = false; };
    }
    api.get('/sections', { params: { class_id: fixedForm.class_id, page: 1, limit: 100 } })
      .then(({ data }) => {
        if (!data.success) throw new Error(data.message || 'Could not load class sections.');
        if (active) setFixedSections(listFromResponse(data, 'sections'));
      })
      .catch((err) => {
        if (active) toastError(err.response?.data?.message || err.message || 'Could not load class sections.');
      });
    return () => { active = false; };
  }, [fixedForm.class_id, toastError]);

  useEffect(() => {
    let active = true;
    if (!adhocForm.class_id) {
      setAdhocSections([]);
      return () => { active = false; };
    }
    api.get('/sections', { params: { class_id: adhocForm.class_id, page: 1, limit: 100 } })
      .then(({ data }) => {
        if (!data.success) throw new Error(data.message || 'Could not load class sections.');
        if (active) setAdhocSections(listFromResponse(data, 'sections'));
      })
      .catch((err) => {
        if (active) toastError(err.response?.data?.message || err.message || 'Could not load class sections.');
      });
    return () => { active = false; };
  }, [adhocForm.class_id, toastError]);

  const termsForYear = useMemo(
    () => terms.filter((term) => term.academic_year_id === academicYearId),
    [terms, academicYearId],
  );

  function changeAcademicYear(nextYearId) {
    setAcademicYearId(nextYearId);
    setTermId(terms.find((term) => term.academic_year_id === nextYearId)?.id || '');
  }

  function mappedSubjects(classId) {
    const mappedIds = new Set(
      classSubjectMappings.filter((mapping) => mapping.class_id === classId).map((mapping) => mapping.subject_id),
    );
    return subjects.filter((subject) => mappedIds.has(subject.id));
  }

  async function submitClassTeacher(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.post('/teacher-rosters/class-teachers', {
        ...classTeacherForm,
        academic_year_id: academicYearId,
      });
      if (!data.success) throw new Error(data.message || 'Could not assign class teacher.');
      success(data.data.changed ? 'Class teacher assigned and audit logged.' : 'This teacher is already assigned to that section.');
      await loadClassTeachers();
    } catch (err) {
      toastError(err.response?.data?.message || err.message || 'Could not assign class teacher.');
    } finally {
      setSaving(false);
    }
  }

  async function submitFixedSlot(event) {
    event.preventDefault();
    if (!academicYearId || !termId) {
      toastError('Select an academic year with a term before creating a fixed roster slot.');
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.post('/teacher-rosters/fixed', {
        ...fixedForm,
        academic_year_id: academicYearId,
        term_id: termId,
        day_of_week: Number(fixedForm.day_of_week),
        period_number: Number(fixedForm.period_number),
      });
      if (!data.success) throw new Error(data.message || 'Could not create fixed roster slot.');
      success('Fixed weekly roster slot created and audited.');
      setFixedForm((current) => ({ ...current, subject_id: '' }));
      await loadFixedSlots();
    } catch (err) {
      toastError(err.response?.data?.message || err.message || 'Could not create fixed roster slot.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteFixedSlot(id) {
    if (!window.confirm('Remove this fixed weekly roster slot? This action will be recorded in the audit log.')) return;
    try {
      await api.delete(`/teacher-rosters/fixed/${id}`);
      success('Roster slot removed.');
      await loadFixedSlots();
    } catch (err) {
      toastError(err.response?.data?.message || err.message || 'Could not remove roster slot.');
    }
  }

  async function submitAdhoc(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.post('/substitutes/assign', {
        ...adhocForm,
        academic_year_id: academicYearId,
      });
      if (!data.success) throw new Error(data.message || 'Could not create ad-hoc coverage.');
      success('Ad-hoc teacher coverage created and audited.');
      setAdhocForm((current) => ({
        ...current,
        original_teacher_id: '',
        substitute_teacher_id: '',
        subject_id: '',
        start_date: localDateString(),
        end_date: localDateString(),
        reason: '',
        notes: '',
      }));
      await loadSubstitutes();
    } catch (err) {
      toastError(err.response?.data?.message || err.message || 'Could not create ad-hoc coverage.');
    } finally {
      setSaving(false);
    }
  }

  async function updateSubstituteStatus(id, status) {
    try {
      await api.patch(`/substitutes/${id}/status`, { status });
      success('Ad-hoc coverage status updated.');
      await loadSubstitutes();
    } catch (err) {
      toastError(err.response?.data?.message || err.message || 'Could not update coverage status.');
    }
  }

  const tabs = [
    { id: 'class-teachers', label: 'Class Teachers', icon: ShieldCheck },
    { id: 'fixed', label: 'Fixed Weekly Roster', icon: CalendarDays },
    { id: 'adhoc', label: 'Ad-hoc Coverage', icon: ArrowLeftRight },
  ];

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Teacher &amp; Class Rosters</h1>
          <p className="page-subtitle">Assign class teachers, schedule recurring weekly lessons, and manage temporary coverage by class.</p>
        </div>
        <div className="form-group" style={{ minWidth: 220 }}>
          <label className="form-label" htmlFor="roster-academic-year">Academic Year *</label>
          <select
            id="roster-academic-year"
            className="form-input"
            value={academicYearId}
            onChange={(event) => changeAcademicYear(event.target.value)}
            disabled={loadingMetadata}
          >
            <option value="">Select academic year</option>
            {academicYears.map((year) => <option key={year.id} value={year.id}>{year.year_name}</option>)}
          </select>
        </div>
      </div>

      <div className="card" style={{ padding: 8, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`btn btn-sm ${tab === id ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab(id)}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {tab === 'class-teachers' && (
        <div style={{ display: 'grid', gap: 18 }}>
          <form className="card" style={{ padding: 20 }} onSubmit={submitClassTeacher}>
            <h2 className="card-title">Assign Class Teacher</h2>
            <p className="page-subtitle" style={{ margin: '4px 0 16px' }}>One class teacher is assigned per section for the selected academic year.</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
              <SelectField label="Class" value={classTeacherForm.class_id} onChange={(event) => setClassTeacherForm((current) => ({ ...current, class_id: event.target.value, section_id: '' }))} disabled={loadingMetadata}>
                <option value="">Select class</option>
                {classes.map((item) => <option key={item.id} value={item.id}>{item.class_name}</option>)}
              </SelectField>
              <SelectField label="Section" value={classTeacherForm.section_id} onChange={(event) => setClassTeacherForm((current) => ({ ...current, section_id: event.target.value }))} disabled={!classTeacherForm.class_id}>
                <option value="">Select section</option>
                {classTeacherSections.map((section) => <option key={section.id} value={section.id}>{section.section_name}</option>)}
              </SelectField>
              <SelectField label="Class Teacher" value={classTeacherForm.teacher_id} onChange={(event) => setClassTeacherForm((current) => ({ ...current, teacher_id: event.target.value }))} disabled={loadingMetadata}>
                <option value="">Select teacher</option>
                {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacherLabel(teacher)}</option>)}
              </SelectField>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
              <button className="btn btn-primary btn-sm" disabled={saving || !academicYearId || !teachers.length}>
                <Plus size={15} /> {saving ? 'Saving...' : 'Save Class Teacher'}
              </button>
            </div>
          </form>

          <div className="card" style={{ padding: 20 }}>
            <h2 className="card-title" style={{ marginBottom: 14 }}>Class Teacher Assignments</h2>
            {classTeacherRows.length === 0 ? (
              <p className="page-subtitle">No class teachers assigned for this academic year yet.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead><tr><th>Class</th><th>Section</th><th>Teacher</th><th>Employee ID</th><th>Academic Year</th></tr></thead>
                  <tbody>
                    {classTeacherRows.map((row) => (
                      <tr key={row.id}>
                        <td>{row.class_name}</td><td>{row.section_name}</td><td>{row.teacher_name}</td>
                        <td>{row.employee_id}</td><td>{row.year_name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'fixed' && (
        <div style={{ display: 'grid', gap: 18 }}>
          <form className="card" style={{ padding: 20 }} onSubmit={submitFixedSlot}>
            <h2 className="card-title">Create Fixed Weekly Slot</h2>
            <p className="page-subtitle" style={{ margin: '4px 0 16px' }}>Fixed slots recur weekly during the selected term. Time overlaps for a teacher or class section are rejected.</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
              <SelectField label="Term" value={termId} onChange={(event) => setTermId(event.target.value)} disabled={!academicYearId}>
                <option value="">Select term</option>
                {termsForYear.map((term) => <option key={term.id} value={term.id}>{term.term_name}</option>)}
              </SelectField>
              <SelectField label="Class" value={fixedForm.class_id} onChange={(event) => setFixedForm((current) => ({ ...current, class_id: event.target.value, section_id: '', subject_id: '' }))} disabled={loadingMetadata}>
                <option value="">Select class</option>
                {classes.map((item) => <option key={item.id} value={item.id}>{item.class_name}</option>)}
              </SelectField>
              <SelectField label="Section" value={fixedForm.section_id} onChange={(event) => setFixedForm((current) => ({ ...current, section_id: event.target.value }))} disabled={!fixedForm.class_id}>
                <option value="">Select section</option>
                {fixedSections.map((section) => <option key={section.id} value={section.id}>{section.section_name}</option>)}
              </SelectField>
              <SelectField label="Subject" value={fixedForm.subject_id} onChange={(event) => setFixedForm((current) => ({ ...current, subject_id: event.target.value }))} disabled={!fixedForm.class_id}>
                <option value="">Select mapped subject</option>
                {mappedSubjects(fixedForm.class_id).map((subject) => <option key={subject.id} value={subject.id}>{subject.subject_name}</option>)}
              </SelectField>
              <SelectField label="Teacher" value={fixedForm.teacher_id} onChange={(event) => setFixedForm((current) => ({ ...current, teacher_id: event.target.value }))} disabled={loadingMetadata}>
                <option value="">Select teacher</option>
                {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacherLabel(teacher)}</option>)}
              </SelectField>
              <SelectField label="Weekday" value={fixedForm.day_of_week} onChange={(event) => setFixedForm((current) => ({ ...current, day_of_week: event.target.value }))}>
                {WEEKDAYS.map((day) => <option key={day.value} value={day.value}>{day.label}</option>)}
              </SelectField>
              <label className="form-group">
                <span className="form-label">Period number *</span>
                <input className="form-input" type="number" min="1" max="20" required value={fixedForm.period_number} onChange={(event) => setFixedForm((current) => ({ ...current, period_number: event.target.value }))} />
              </label>
              <label className="form-group">
                <span className="form-label">Start time *</span>
                <input className="form-input" type="time" required value={fixedForm.start_time} onChange={(event) => setFixedForm((current) => ({ ...current, start_time: event.target.value }))} />
              </label>
              <label className="form-group">
                <span className="form-label">End time *</span>
                <input className="form-input" type="time" required value={fixedForm.end_time} onChange={(event) => setFixedForm((current) => ({ ...current, end_time: event.target.value }))} />
              </label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
              <button className="btn btn-primary btn-sm" disabled={saving || !academicYearId || !termId || !teachers.length}>
                <Plus size={15} /> {saving ? 'Saving...' : 'Add Weekly Slot'}
              </button>
            </div>
          </form>

          <div className="card" style={{ padding: 20 }}>
            <h2 className="card-title" style={{ marginBottom: 14 }}>Fixed Weekly Roster</h2>
            {fixedSlots.length === 0 ? (
              <p className="page-subtitle">No weekly roster slots for this term.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead><tr><th>Day / Period</th><th>Time</th><th>Class / Section</th><th>Subject</th><th>Teacher</th><th>Action</th></tr></thead>
                  <tbody>
                    {fixedSlots.map((slot) => (
                      <tr key={slot.id}>
                        <td>{WEEKDAYS.find((day) => day.value === Number(slot.day_of_week))?.label} / {slot.period_number}</td>
                        <td>{String(slot.start_time).slice(0, 5)}–{String(slot.end_time).slice(0, 5)}</td>
                        <td>{slot.class_name} / {slot.section_name}</td>
                        <td>{slot.subject_name}</td><td>{slot.teacher_name}</td>
                        <td>
                          <button type="button" className="btn btn-ghost btn-sm" aria-label="Remove roster slot" onClick={() => deleteFixedSlot(slot.id)}>
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'adhoc' && (
        <div style={{ display: 'grid', gap: 18 }}>
          <form className="card" style={{ padding: 20 }} onSubmit={submitAdhoc}>
            <h2 className="card-title">Create Ad-hoc Coverage</h2>
            <p className="page-subtitle" style={{ margin: '4px 0 16px' }}>Temporary date-based coverage uses the existing substitute-assignment records and audit trail.</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
              <SelectField label="Class" value={adhocForm.class_id} onChange={(event) => setAdhocForm((current) => ({ ...current, class_id: event.target.value, section_id: '', subject_id: '' }))} disabled={loadingMetadata}>
                <option value="">Select class</option>
                {classes.map((item) => <option key={item.id} value={item.id}>{item.class_name}</option>)}
              </SelectField>
              <SelectField label="Section" value={adhocForm.section_id} onChange={(event) => setAdhocForm((current) => ({ ...current, section_id: event.target.value }))} disabled={!adhocForm.class_id}>
                <option value="">Select section</option>
                {adhocSections.map((section) => <option key={section.id} value={section.id}>{section.section_name}</option>)}
              </SelectField>
              <SelectField label="Subject" value={adhocForm.subject_id} onChange={(event) => setAdhocForm((current) => ({ ...current, subject_id: event.target.value }))} disabled={!adhocForm.class_id}>
                <option value="">Select mapped subject</option>
                {mappedSubjects(adhocForm.class_id).map((subject) => <option key={subject.id} value={subject.id}>{subject.subject_name}</option>)}
              </SelectField>
              <SelectField label="Teacher to cover" value={adhocForm.original_teacher_id} onChange={(event) => setAdhocForm((current) => ({ ...current, original_teacher_id: event.target.value }))} disabled={loadingMetadata}>
                <option value="">Select absent teacher</option>
                {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacherLabel(teacher)}</option>)}
              </SelectField>
              <SelectField label="Substitute teacher" value={adhocForm.substitute_teacher_id} onChange={(event) => setAdhocForm((current) => ({ ...current, substitute_teacher_id: event.target.value }))} disabled={loadingMetadata}>
                <option value="">Select substitute</option>
                {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacherLabel(teacher)}</option>)}
              </SelectField>
              <label className="form-group"><span className="form-label">Start date *</span><input type="date" className="form-input" required value={adhocForm.start_date} onChange={(event) => setAdhocForm((current) => ({ ...current, start_date: event.target.value }))} /></label>
              <label className="form-group"><span className="form-label">End date *</span><input type="date" className="form-input" min={adhocForm.start_date} required value={adhocForm.end_date} onChange={(event) => setAdhocForm((current) => ({ ...current, end_date: event.target.value }))} /></label>
              <label className="form-group"><span className="form-label">Reason *</span><input className="form-input" required maxLength={255} value={adhocForm.reason} onChange={(event) => setAdhocForm((current) => ({ ...current, reason: event.target.value }))} placeholder="Leave, absence, temporary cover..." /></label>
              <label className="form-group"><span className="form-label">Notes</span><input className="form-input" value={adhocForm.notes} onChange={(event) => setAdhocForm((current) => ({ ...current, notes: event.target.value }))} /></label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
              <button className="btn btn-primary btn-sm" disabled={saving || !teachers.length}>
                <Plus size={15} /> {saving ? 'Saving...' : 'Create Coverage'}
              </button>
            </div>
          </form>

          <div className="card" style={{ padding: 20 }}>
            <h2 className="card-title" style={{ marginBottom: 14 }}>Ad-hoc Coverage Roster</h2>
            {substitutes.length === 0 ? (
              <p className="page-subtitle">No temporary coverage assignments recorded.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead><tr><th>Dates</th><th>Class / Section</th><th>Subject</th><th>Original Teacher</th><th>Substitute</th><th>Reason</th><th>Status</th></tr></thead>
                  <tbody>
                    {substitutes.map((item) => (
                      <tr key={item.id}>
                        <td>{item.start_date} – {item.end_date}</td>
                        <td>{item.class_name} / {item.section_name}</td>
                        <td>{item.subject_name}</td>
                        <td>{item.original_teacher_name}</td>
                        <td>{item.substitute_teacher_name}</td>
                        <td>{item.reason}</td>
                        <td>
                          <select
                            className="form-input"
                            value={item.status}
                            aria-label={`Status for ${item.class_name} ${item.section_name}`}
                            onChange={(event) => updateSubstituteStatus(item.id, event.target.value)}
                          >
                            {SUBSTITUTE_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
