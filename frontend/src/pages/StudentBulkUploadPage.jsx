import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileDown,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import api from '../api/api';
import { useToast } from '../context/ToastContext';
import {
  buildFailedStudentCsv,
  MAX_STUDENT_BULK_ROWS,
  parseStudentCsv,
  REQUIRED_STUDENT_CSV_COLUMNS,
  STUDENT_BULK_CSV_COLUMNS,
  validateStudentCsvRow,
} from '../utils/studentBulkCsv';

const MAX_FILE_BYTES = 400 * 1024;

async function getAllPages(path, key, initialParams = {}) {
  const firstResponse = await api.get(path, { params: { ...initialParams, page: 1, limit: 100 } });
  if (!firstResponse.data.success) throw new Error(firstResponse.data.message || `Unable to load ${key}.`);

  const firstPage = firstResponse.data.data;
  const items = [...(firstPage[key] || [])];
  const totalPages = firstPage.pagination?.totalPages || 1;
  const otherPages = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) =>
      api.get(path, { params: { ...initialParams, page: index + 2, limit: 100 } })
    )
  );
  for (const response of otherPages) {
    if (!response.data.success) throw new Error(response.data.message || `Unable to load ${key}.`);
    items.push(...(response.data.data[key] || []));
  }
  return items;
}

function downloadTemplate() {
  downloadCsv(`${STUDENT_BULK_CSV_COLUMNS.join(',')}\r\n`, 'student-admission-template.csv');
}

function downloadCsv(content, filename) {
  const blob = new Blob([content], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function getBulkApiErrorMessage(error, fallback) {
  if (error.response?.status === 404 && error.response?.data?.message === 'Route not found') {
    return 'The deployed backend does not have the student bulk upload API yet. Deploy the latest backend, then try again.';
  }
  return error.response?.data?.message || error.message || fallback;
}

function downloadFailedRows(failedResults, students) {
  downloadCsv(buildFailedStudentCsv(failedResults, students), 'student-admission-failed-rows.csv');
}

export default function StudentBulkUploadPage() {
  const toast = useToast();
  const fileInput = useRef(null);
  const [classes, setClasses] = useState([]);
  const [years, setYears] = useState([]);
  const [sections, setSections] = useState([]);
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [academicYearId, setAcademicYearId] = useState('');
  const [admissionDate, setAdmissionDate] = useState(new Date().toISOString().slice(0, 10));
  const [loadedSectionsClassId, setLoadedSectionsClassId] = useState('');
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [optionsError, setOptionsError] = useState('');
  const [fileName, setFileName] = useState('');
  const [students, setStudents] = useState([]);
  const [fileError, setFileError] = useState('');
  const [validationReport, setValidationReport] = useState(null);
  const [importReport, setImportReport] = useState(null);
  const [validating, setValidating] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getAllPages('/classes', 'classes'),
      getAllPages('/academic-years', 'academicYears'),
    ]).then(([classItems, academicYearItems]) => {
      if (cancelled) return;
      setClasses(classItems.filter(item => item.status === 'active'));
      const activeYears = academicYearItems.filter(item => item.status === 'active' || item.is_current);
      setYears(activeYears);
      setAcademicYearId(activeYears.find(item => item.is_current || item.status === 'active')?.id || '');
    }).catch(error => {
      if (!cancelled) {
        setOptionsError(error.response?.data?.message || error.message || 'Unable to load admission options.');
      }
    }).finally(() => {
      if (!cancelled) setLoadingOptions(false);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!classId) return undefined;

    let cancelled = false;
    getAllPages('/sections', 'sections', { class_id: classId, status: 'active' })
      .then(items => {
        if (!cancelled) setSections(items.filter(item => item.class_id === classId && item.status === 'active'));
      })
      .catch(error => {
        if (!cancelled) {
          setOptionsError(error.response?.data?.message || error.message || 'Unable to load class sections.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadedSectionsClassId(classId);
      });
    return () => { cancelled = true; };
  }, [classId]);

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    setValidationReport(null);
    setImportReport(null);
    setStudents([]);
    setFileName('');
    setFileError('');
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.csv')) {
      setFileError('Choose a .csv file. Excel workbooks are not supported.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setFileError('The CSV file must be 400 KB or smaller.');
      return;
    }

    try {
      const rows = parseStudentCsv(await file.text());
      setStudents(rows);
      setFileName(file.name);
    } catch (error) {
      setFileError(error.message || 'Unable to read this CSV file.');
    }
  }

  async function handleValidate() {
    if (!classId || !sectionId || !academicYearId || !admissionDate || students.length === 0) {
      setFileError('Choose an academic year, class, section, admission date, and CSV file before validating.');
      return;
    }

    setValidating(true);
    setFileError('');
    try {
      const localResults = students.map(student => ({
        student,
        errors: validateStudentCsvRow(student, {
          classMinAge: selectedClass?.min_age,
          classMaxAge: selectedClass?.max_age,
        }),
      }));
      const locallyValid = localResults.filter(result => result.errors.length === 0).map(result => result.student);
      const invalidResults = localResults
        .filter(result => result.errors.length > 0)
        .map(({ student, errors }) => ({
          rowNumber: student.csvRowNumber,
          status: 'failed',
          first_name: student.first_name,
          last_name: student.last_name,
          errors,
        }));
      let serverResults = [];

      if (locallyValid.length > 0) {
        const response = await api.post('/students/bulk/validate', {
          students: locallyValid,
          row_numbers: locallyValid.map(student => student.csvRowNumber),
          class_id: classId,
          section_id: sectionId,
          academic_year_id: academicYearId,
          admission_date: admissionDate,
        });
        if (!response.data.success) throw new Error(response.data.message || 'Student validation failed.');
        serverResults = response.data.data.results;
      }

      const reportResults = [...invalidResults, ...serverResults]
        .sort((first, second) => first.rowNumber - second.rowNumber);
      const valid = reportResults.filter(result => result.status === 'valid').length;
      setValidationReport({
        summary: { total: students.length, valid, failed: students.length - valid },
        results: reportResults,
      });
      setImportReport(null);
      toast.info(`${valid} valid rows ready to import; ${students.length - valid} rows need correction.`);
    } catch (error) {
      const message = getBulkApiErrorMessage(error, 'Student validation failed.');
      setFileError(message);
      toast.error(message);
    } finally {
      setValidating(false);
    }
  }

  async function handleImport() {
    if (!validationReport) return;
    const validResults = validationReport.results.filter(result => result.status === 'valid');
    if (validResults.length === 0) {
      setFileError('There are no valid rows to import. Download the failed rows, correct them, and upload the revised file.');
      return;
    }

    const studentByRow = new Map(students.map(student => [student.csvRowNumber, student]));
    const validStudents = validResults.map(result => studentByRow.get(result.rowNumber)).filter(Boolean);
    setImporting(true);
    setFileError('');
    try {
      const response = await api.post('/students/bulk', {
        students: validStudents,
        row_numbers: validResults.map(result => result.rowNumber),
        class_id: classId,
        section_id: sectionId,
        academic_year_id: academicYearId,
        admission_date: admissionDate,
      });
      if (!response.data.success) throw new Error(response.data.message || 'Bulk upload failed.');

      const failedValidation = validationReport.results.filter(result => result.status === 'failed');
      const finalResults = [...failedValidation, ...response.data.data.results]
        .sort((first, second) => first.rowNumber - second.rowNumber);
      const succeeded = finalResults.filter(result => result.status === 'created').length;
      setImportReport({
        summary: { total: students.length, succeeded, failed: students.length - succeeded },
        results: finalResults,
      });
      if (succeeded === students.length) {
        toast.success(`${succeeded} students registered successfully.`);
      } else {
        toast.warning(`${succeeded} students registered; ${students.length - succeeded} rows failed.`);
      }
    } catch (error) {
      const message = getBulkApiErrorMessage(error, 'Bulk upload failed.');
      setFileError(message);
      toast.error(message);
    } finally {
      setImporting(false);
    }
  }

  const selectedClass = classes.find(item => item.id === classId);
  const loadingSections = Boolean(classId && loadedSectionsClassId !== classId);
  const report = importReport || validationReport;
  const failedResults = report?.results.filter(result => result.status === 'failed') || [];
  const studentByRow = new Map(students.map(student => [student.csvRowNumber, student]));
  const additionalColumns = [...new Set(
    students.flatMap(student => Object.keys(student.csvUnknownFields || {}))
  )];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 1120, margin: '0 auto' }}>
      <div>
        <Link to="/students" className="btn btn-secondary btn-sm" style={{ marginBottom: 12, textDecoration: 'none' }}>
          <ArrowLeft size={15} /> Students
        </Link>
        <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)' }}>Student Bulk Upload</h1>
        <p style={{ margin: '6px 0 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Import admissions from CSV using the same student, guardian, and enrollment rules as student registration.
        </p>
      </div>

      <section className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1rem' }}>1. Prepare your file</h2>
            <p style={{ margin: '6px 0 0', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
              Use one row per student. Required columns: {REQUIRED_STUDENT_CSV_COLUMNS.join(', ')}.
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={downloadTemplate}>
            <Download size={15} /> Download CSV template
          </button>
        </div>
        <p style={{ margin: '12px 0 0', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
          Use gender male/female/other and parent_relationship father/mother/guardian/other. Keep state and city names valid for India; location IDs are optional. Admission date and class placement are selected below for the whole file.
        </p>
      </section>

      <section className="card" style={{ padding: 20 }}>
        <h2 style={{ margin: '0 0 16px', fontSize: '1rem' }}>2. Set admission placement</h2>
        {loadingOptions ? (
          <p style={{ color: 'var(--text-muted)' }}>Loading academic years and classes…</p>
        ) : optionsError ? (
          <div role="alert" style={{ color: 'var(--danger)', display: 'flex', gap: 8 }}><AlertCircle size={17} />{optionsError}</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
            <div className="form-group">
              <label className="form-label" htmlFor="bulk-academic-year">Academic year *</label>
              <select id="bulk-academic-year" className="form-select" value={academicYearId} disabled={validating || importing} onChange={event => {
                setAcademicYearId(event.target.value);
                setValidationReport(null);
                setImportReport(null);
              }}>
                <option value="">Select academic year</option>
                {years.map(year => <option key={year.id} value={year.id}>{year.year_name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="bulk-class">Class *</label>
              <select id="bulk-class" className="form-select" value={classId} disabled={validating || importing} onChange={event => {
                setClassId(event.target.value);
                setSectionId('');
                setSections([]);
                setLoadedSectionsClassId('');
                setOptionsError('');
                setValidationReport(null);
                setImportReport(null);
              }}>
                <option value="">Select class</option>
                {classes.map(item => <option key={item.id} value={item.id}>{item.class_name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="bulk-section">Section *</label>
              <select id="bulk-section" className="form-select" value={sectionId} onChange={event => {
                setSectionId(event.target.value);
                setValidationReport(null);
                setImportReport(null);
              }} disabled={!classId || loadingSections || validating || importing}>
                <option value="">{loadingSections ? 'Loading sections…' : 'Select section'}</option>
                {sections.map(item => <option key={item.id} value={item.id}>{item.section_name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="bulk-admission-date">Admission date *</label>
              <input id="bulk-admission-date" type="date" min={new Date().toISOString().slice(0, 10)} className="form-input" value={admissionDate} disabled={validating || importing} onChange={event => {
                setAdmissionDate(event.target.value);
                setValidationReport(null);
                setImportReport(null);
              }} />
            </div>
          </div>
        )}
        {selectedClass?.min_age != null && selectedClass?.max_age != null && (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: 0 }}>
            {selectedClass.class_name} age range: {selectedClass.min_age}–{selectedClass.max_age}. Rows outside this range will be reported as failed.
          </p>
        )}
      </section>

      <section className="card" style={{ padding: 20 }}>
        <h2 style={{ margin: '0 0 14px', fontSize: '1rem' }}>3. Select and review CSV</h2>
        <input ref={fileInput} type="file" accept=".csv,text/csv" onChange={handleFileChange} disabled={validating || importing} style={{ display: 'none' }} />
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={() => fileInput.current?.click()} disabled={validating || importing}>
            <FileSpreadsheet size={16} /> Choose CSV file
          </button>
          {fileName && <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{fileName}</span>}
          {students.length > 0 && <span className="badge badge-sky">{students.length} / {MAX_STUDENT_BULK_ROWS} rows</span>}
        </div>
        {fileError && <div role="alert" style={{ marginTop: 14, color: 'var(--danger)', fontSize: '0.85rem', display: 'flex', gap: 8 }}><AlertCircle size={16} />{fileError}</div>}

        {students.length > 0 && (
          <>
            <div style={{ overflowX: 'auto', marginTop: 16 }}>
              <table className="custom-table">
                <thead><tr><th>CSV row</th><th>Student</th><th>Date of birth</th><th>City / State</th><th>Guardian</th></tr></thead>
                <tbody>
                  {students.slice(0, 8).map((student, index) => (
                    <tr key={`${student.first_name}-${student.csvRowNumber || index}`}>
                      <td>{student.csvRowNumber || index + 2}</td>
                      <td>{student.first_name} {student.last_name}</td>
                      <td>{student.date_of_birth || '—'}</td>
                      <td>{[student.city, student.state].filter(Boolean).join(', ') || '—'}</td>
                      <td>{student.parent_name || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {students.length > 8 && <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Showing first 8 rows; all {students.length} rows will be validated.</p>}
            <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
              Validate every row first. Review the validation report before importing; invalid rows are skipped and valid rows are imported independently.
            </p>
            {!validationReport && (
              <button type="button" className="btn btn-primary" onClick={handleValidate} disabled={validating || importing || loadingOptions || loadingSections || Boolean(optionsError)}>
                <CheckCircle2 size={16} /> {validating ? 'Validating rows…' : `Validate ${students.length} rows`}
              </button>
            )}
          </>
        )}
      </section>

      {report && (
        <section className="card" style={{ padding: 20 }}>
          <h2 style={{ margin: '0 0 12px', fontSize: '1rem' }}>{importReport ? 'Import results' : 'Full data preview and validation — review before import'}</h2>
          {!importReport && (
            <p style={{ margin: '0 0 12px', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
              Review every uploaded value below. No student records are created until you choose “Import valid rows”.
            </p>
          )}
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 14 }}>
            <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', color: 'var(--success)' }}>
              <CheckCircle2 size={16} />{importReport ? importReport.summary.succeeded : validationReport.summary.valid} {importReport ? 'created' : 'valid'}
            </span>
            <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', color: report.summary.failed ? 'var(--danger)' : 'var(--text-muted)' }}>
              <AlertCircle size={16} />{report.summary.failed} failed
            </span>
          </div>
          <div style={{ maxHeight: 420, overflow: 'auto' }}>
            <table className="custom-table">
              <thead>
                <tr>
                  <th>CSV row</th>
                  {STUDENT_BULK_CSV_COLUMNS.map(column => <th key={column}>{column}</th>)}
                  {additionalColumns.map(column => <th key={column}>{column}</th>)}
                  <th>Extra values</th>
                  <th>Status</th>
                  {importReport && <th>Admission number</th>}
                  <th>Failed column(s) and reason</th>
                </tr>
              </thead>
              <tbody>
                {report.results.map(item => (
                  <tr key={item.rowNumber}>
                    <td>{item.rowNumber}</td>
                    {STUDENT_BULK_CSV_COLUMNS.map(column => (
                      <td key={column}>{studentByRow.get(item.rowNumber)?.[column] || '—'}</td>
                    ))}
                    {additionalColumns.map(column => (
                      <td key={column}>{studentByRow.get(item.rowNumber)?.csvUnknownFields?.[column] || '—'}</td>
                    ))}
                    <td>{studentByRow.get(item.rowNumber)?.csvOverflowValues?.join(', ') || '—'}</td>
                    <td>{item.status === 'created' ? 'Created' : item.status === 'valid' ? 'Ready to import' : 'Failed'}</td>
                    {importReport && <td>{item.student_id || '—'}</td>}
                    <td>{item.errors?.map(error => `${error.column}: ${error.message}`).join(' ') || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
            {failedResults.length > 0 && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => downloadFailedRows(failedResults, students)}
              >
                <FileDown size={15} /> Download failed rows CSV
              </button>
            )}
            {validationReport && !importReport && validationReport.summary.valid > 0 && (
              <button type="button" className="btn btn-primary btn-sm" onClick={handleImport} disabled={importing || validating}>
                <Upload size={15} /> {importing ? 'Importing valid rows…' : `Import ${validationReport.summary.valid} valid rows`}
              </button>
            )}
            {importReport && (
              <Link to="/students" className="btn btn-secondary btn-sm" style={{ display: 'inline-flex', textDecoration: 'none' }}>
                View students
              </Link>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
