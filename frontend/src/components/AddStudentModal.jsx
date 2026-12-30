import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { X, Check, ArrowRight, ArrowLeft, Users, GraduationCap, ShieldCheck } from 'lucide-react';
import api from '../api/api';
import { useToast } from '../context/ToastContext';
import SearchableSelect from './SearchableSelect';

const STEPS = [
  { id: 1, title: 'Personal & Academic', icon: GraduationCap },
  { id: 2, title: 'Parent & Contact', icon: Users },
  { id: 3, title: 'Review & Submit', icon: ShieldCheck },
];

function getDateYearsAgo(years) {
  const date = new Date();
  date.setUTCFullYear(date.getUTCFullYear() - years);
  return date.toISOString().slice(0, 10);
}

export default function AddStudentModal({ isOpen, onClose, onCreated }) {
  const toast = useToast();
  const [currentStep, setCurrentStep] = useState(1);
  const [classSections, setClassSections] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [locationStates, setLocationStates] = useState([]);
  const [cities, setCities] = useState([]);
  const [localities, setLocalities] = useState([]);
  const [pincodes, setPincodes] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loadingStates, setLoadingStates] = useState(true);
  const [loadingCities, setLoadingCities] = useState(false);
  const [loadingLocalities, setLoadingLocalities] = useState(false);
  const [loadingPincodes, setLoadingPincodes] = useState(false);
  const [locationsError, setLocationsError] = useState('');
  const [citiesError, setCitiesError] = useState('');
  const [localitiesError, setLocalitiesError] = useState('');
  const [pincodesError, setPincodesError] = useState('');
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    gender: 'male',
    dob: '',
    bloodGroup: 'O+',
    parentName: '',
    parentEmail: '',
    parentPhone: '',
    parentRelation: 'Father',
    classId: '',
    sectionId: '',
    academicYearId: '',
    admissionDate: new Date().toISOString().split('T')[0],
    phone: '',
    address: '',
    city: '',
    cityId: '',
    state: '',
    stateId: '',
    locality: '',
    localityId: '',
    pincode: '',
    whatsappPhone: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    Promise.all([
      api.get('/classes?limit=100'),
      api.get('/academic-years?limit=100'),
      api.get('/sections?limit=100&status=active'),
    ]).then(async ([classResponse, yearResponse, sectionResponse]) => {
      if (cancelled) return;
      if (!classResponse.data.success || !yearResponse.data.success || !sectionResponse.data.success) {
        throw new Error('Failed to load registration options.');
      }
      const activeClasses = (classResponse.data.data.classes || [])
        .filter(item => item.status === 'active');
      const activeClassesById = new Map(activeClasses.map(item => [item.id, item]));
      const sectionData = sectionResponse.data.data;
      const allSections = [...(sectionData.sections || [])];
      const totalPages = sectionData.pagination?.totalPages || 1;
      if (totalPages > 1) {
        const remainingPages = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, index) =>
            api.get(`/sections?page=${index + 2}&limit=100&status=active`)
          )
        );
        for (const response of remainingPages) {
          if (!response.data.success) throw new Error('Failed to load all active class sections.');
          allSections.push(...(response.data.data.sections || []));
        }
      }
      if (cancelled) return;
      setClassSections(allSections
        .filter(section => activeClassesById.has(section.class_id) && section.status === 'active')
        .map(section => {
          const classInfo = activeClassesById.get(section.class_id);
          return {
            ...section,
            class_min_age: classInfo.min_age,
            class_max_age: classInfo.max_age,
            optionValue: `${section.class_id}::${section.id}`,
          };
        }));
      const years = (yearResponse.data.data.academicYears || [])
        .filter(year => year.status === 'active' || year.is_current);
      setAcademicYears(years);
      const currentYear = years.find(year => year.status === 'active' || year.is_current);
      if (currentYear) {
        setFormData(previous => ({ ...previous, academicYearId: currentYear.id }));
      }
    }).catch(err => {
      if (!cancelled) setError(err.response?.data?.message || err.message || 'Failed to load registration options.');
    }).finally(() => {
      if (!cancelled) setLoadingOptions(false);
    });
    return () => { cancelled = true; };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    let cancelled = false;
    api.get('/locations/states')
      .then(response => {
        if (cancelled) return;
        if (!response.data.success) throw new Error('Unable to load Indian states and union territories.');
        setLocationStates(response.data.data.states || []);
      })
      .catch(err => {
        if (!cancelled) {
          setLocationsError(err.response?.data?.message || err.message || 'Unable to load Indian states and union territories.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingStates(false);
      });
    return () => { cancelled = true; };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !formData.stateId) return undefined;
    let cancelled = false;
    api.get(`/locations/cities?stateId=${encodeURIComponent(formData.stateId)}`)
      .then(response => {
        if (cancelled) return;
        if (!response.data.success) throw new Error('Unable to load cities for this state.');
        setCities(response.data.data.cities || []);
      })
      .catch(err => {
        if (!cancelled) {
          setCitiesError(err.response?.data?.message || err.message || 'Unable to load cities for this state.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingCities(false);
      });
    return () => { cancelled = true; };
  }, [formData.stateId, isOpen]);

  useEffect(() => {
    if (!isOpen || !formData.cityId) return undefined;
    let cancelled = false;
    api.get(`/locations/localities?cityId=${encodeURIComponent(formData.cityId)}`)
      .then(response => {
        if (cancelled) return;
        if (!response.data.success) throw new Error('Unable to load towns and localities for this city.');
        setLocalities(response.data.data.localities || []);
      })
      .catch(err => {
        if (!cancelled) {
          setLocalitiesError(err.response?.data?.message || err.message || 'Unable to load towns and localities for this city.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingLocalities(false);
      });
    return () => { cancelled = true; };
  }, [formData.cityId, isOpen]);

  useEffect(() => {
    if (!isOpen || !formData.localityId) return undefined;
    let cancelled = false;
    api.get(`/locations/pincodes?localityId=${encodeURIComponent(formData.localityId)}`)
      .then(response => {
        if (cancelled) return;
        if (!response.data.success) throw new Error('Unable to load PIN codes for this locality.');
        const options = response.data.data.pincodes || [];
        setPincodes(options);
        if (options.length === 1) {
          setFormData(previous => ({ ...previous, pincode: options[0] }));
        }
      })
      .catch(err => {
        if (!cancelled) {
          setPincodesError(err.response?.data?.message || err.message || 'Unable to load PIN codes for this locality.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPincodes(false);
      });
    return () => { cancelled = true; };
  }, [formData.localityId, isOpen]);

  const selectedClassSection = classSections.find(
    option => option.class_id === formData.classId && option.id === formData.sectionId
  );
  const selectedLocationState = locationStates.find(state => state.id === formData.stateId);
  const selectedCity = cities.find(city => city.id === formData.cityId);
  const stateOptions = locationStates.map(state => ({ ...state, label: state.name }));
  const cityOptions = useMemo(() => {
    const nameCounts = new Map();
    for (const city of cities) nameCounts.set(city.name, (nameCounts.get(city.name) || 0) + 1);
    return cities.map(city => ({
      ...city,
      label: nameCounts.get(city.name) > 1 ? `${city.name} (${city.district})` : city.name,
    }));
  }, [cities]);
  const localityOptions = localities.map(locality => ({ ...locality, label: locality.name }));

  if (!isOpen) return null;

  function handleChange(field, val) {
    setFormData(prev => ({ ...prev, [field]: val }));
  }

  function handleClose() {
    setCurrentStep(1);
    setError('');
    setFormData({
      firstName: '',
      lastName: '',
      gender: 'male',
      dob: '',
      bloodGroup: 'O+',
      parentName: '',
      parentEmail: '',
      parentPhone: '',
      parentRelation: 'Father',
      classId: '',
      sectionId: '',
      academicYearId: '',
      admissionDate: new Date().toISOString().split('T')[0],
      phone: '',
      address: '',
      city: '',
      cityId: '',
      state: '',
      stateId: '',
      locality: '',
      localityId: '',
      pincode: '',
      whatsappPhone: '',
    });
    setClassSections([]);
    setAcademicYears([]);
    setLocationStates([]);
    setCities([]);
    setLocalities([]);
    setPincodes([]);
    setLoadingOptions(true);
    setLoadingStates(true);
    setLoadingCities(false);
    setLoadingLocalities(false);
    setLoadingPincodes(false);
    setLocationsError('');
    setCitiesError('');
    setLocalitiesError('');
    setPincodesError('');
    setLoadingCities(false);
    setLoadingLocalities(false);
    setLoadingPincodes(false);
    onClose();
  }

  function getCurrentAge() {
    if (!formData.dob) return null;
    const birthDate = new Date(`${formData.dob}T00:00:00.000Z`);
    if (Number.isNaN(birthDate.getTime())) return null;
    const today = new Date();
    let age = today.getUTCFullYear() - birthDate.getUTCFullYear();
    const birthdayPending = today.getUTCMonth() < birthDate.getUTCMonth()
      || (today.getUTCMonth() === birthDate.getUTCMonth() && today.getUTCDate() < birthDate.getUTCDate());
    if (birthdayPending) age -= 1;
    return age;
  }

  function validateStep(step) {
    if (step === 1) {
      if (!formData.firstName.trim() || !formData.lastName.trim()) return 'First name and last name are required.';
      if (!formData.dob) return 'Date of birth is required.';
      const age = getCurrentAge();
      if (age === null || age < 3 || age > 16) return 'Student age must be between 3 and 16 years, calculated from date of birth.';
      if (!formData.classId || !formData.sectionId || !formData.academicYearId) return 'Academic year, class, and section are required.';
      const selectedClass = classSections.find(
        option => option.class_id === formData.classId && option.id === formData.sectionId
      );
      if (!selectedClass) return 'Select a class and section.';
      const minimumAge = Number(selectedClass.class_min_age);
      const maximumAge = Number(selectedClass.class_max_age);
      if (
        selectedClass.class_min_age !== null
        && selectedClass.class_min_age !== undefined
        && selectedClass.class_max_age !== null
        && selectedClass.class_max_age !== undefined
        && (age < minimumAge || age > maximumAge)
      ) {
        return `${selectedClass.class_name} accepts students aged ${minimumAge}–${maximumAge}. The student's current age is ${age}.`;
      }
      if (!formData.admissionDate) return 'Admission date is required.';
      if (formData.admissionDate < new Date().toISOString().slice(0, 10)) return 'Admission date cannot be before today.';
    }
    if (step === 2) {
      if (!formData.parentName.trim()) return 'Parent or guardian name is required.';
      if (!formData.parentEmail.trim()) return 'Parent or guardian email is required.';
      if (!formData.parentPhone.trim()) return 'Parent or guardian phone is required.';
      if (!formData.parentRelation) return 'Parent or guardian relationship is required.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.parentEmail.trim())) {
        return 'Enter a valid parent or guardian email address.';
      }
      if (!formData.address.trim()) return 'Street address is required.';
      if (!formData.stateId || !selectedLocationState) return 'Select a state or union territory.';
      if (!formData.cityId || !selectedCity || selectedCity.stateId !== formData.stateId) {
        return 'Select a city that belongs to the selected state or union territory.';
      }
      if (loadingLocalities) return 'Wait for town and locality options to finish loading.';
      if (localities.length > 0 && !localitiesError && !formData.localityId) {
        return 'Select a town or locality from the available options.';
      }
      if (formData.localityId && !pincodesError && pincodes.length > 0 && !pincodes.includes(formData.pincode)) {
        return 'Select a PIN code mapped to the selected locality.';
      }
      if (!/^[1-9]\d{5}$/.test(formData.pincode)) return 'Enter a valid 6-digit Indian PIN code.';
      if (formData.whatsappPhone && !/^\+?[0-9()\-\s]{7,20}$/.test(formData.whatsappPhone.trim())) {
        return 'Enter a valid WhatsApp number.';
      }
    }
    return '';
  }

  function isStepValid(step) {
    if (step === 1) {
      return Boolean(
        formData.firstName.trim()
        && formData.lastName.trim()
        && formData.dob
        && formData.classId
        && formData.sectionId
        && formData.academicYearId
        && formData.admissionDate
      );
    }
    if (step === 2) {
      return Boolean(
        formData.parentName.trim()
        && formData.parentEmail.trim()
        && formData.parentPhone.trim()
        && formData.parentRelation
        && formData.address.trim()
        && formData.stateId
        && selectedLocationState
        && formData.cityId
        && selectedCity?.stateId === formData.stateId
        && !loadingLocalities
        && (!localities.length || Boolean(localitiesError) || Boolean(formData.localityId))
        && (!formData.localityId || Boolean(pincodesError) || !pincodes.length || pincodes.includes(formData.pincode))
        && /^[1-9]\d{5}$/.test(formData.pincode)
      );
    }
    return false;
  }

  function handleClassSectionChange(optionValue) {
    const selected = classSections.find(option => option.optionValue === optionValue);
    setFormData(previous => ({
      ...previous,
      classId: selected?.class_id || '',
      sectionId: selected?.id || '',
    }));
  }

  function handleStateChange(option, query) {
    setFormData(previous => ({
      ...previous,
      state: option?.name || query,
      stateId: option?.id || '',
      city: '',
      cityId: '',
      locality: '',
      localityId: '',
      pincode: '',
    }));
    setCities([]);
    setLocalities([]);
    setPincodes([]);
    setCitiesError('');
    setLocalitiesError('');
    setPincodesError('');
    setLoadingCities(Boolean(option));
    setLoadingLocalities(false);
    setLoadingPincodes(false);
  }

  function handleCityChange(option, query) {
    setFormData(previous => ({
      ...previous,
      city: option?.label || query,
      cityId: option?.id || '',
      locality: '',
      localityId: '',
      pincode: '',
    }));
    setLocalities([]);
    setPincodes([]);
    setLocalitiesError('');
    setPincodesError('');
    setLoadingLocalities(Boolean(option));
    setLoadingPincodes(false);
  }

  function handleLocalityChange(option, query) {
    setFormData(previous => ({
      ...previous,
      locality: option?.name || query,
      localityId: option?.id || '',
      pincode: '',
    }));
    setPincodes([]);
    setPincodesError('');
    setLoadingPincodes(Boolean(option));
  }

  function handleNext(e) {
    e.preventDefault();
    const validationError = validateStep(currentStep);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    if (currentStep < 3) {
      setCurrentStep(s => s + 1);
    }
  }

  function handlePrev() {
    if (currentStep > 1) {
      setCurrentStep(s => s - 1);
    }
  }

  async function handleSubmit() {
    const validationError = validateStep(1) || validateStep(2);
    if (validationError) {
      setError(validationError);
      setCurrentStep(validateStep(1) ? 1 : 2);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const payload = {
        first_name: formData.firstName,
        last_name: formData.lastName,
        gender: formData.gender,
        date_of_birth: formData.dob,
        phone: formData.phone || undefined,
        address: formData.address,
        city: selectedCity?.name,
        state: formData.state,
        state_id: formData.stateId,
        city_id: formData.cityId,
        locality: formData.locality || undefined,
        locality_id: formData.localityId || undefined,
        pincode: formData.pincode,
        whatsapp_phone: formData.whatsappPhone.trim() || undefined,
        blood_group: formData.bloodGroup,
        admission_date: formData.admissionDate,
        parent_name: formData.parentName.trim(),
        parent_email: formData.parentEmail.trim(),
        parent_phone: formData.parentPhone.trim(),
        parent_relationship: formData.parentRelation.toLowerCase(),
        class_id: formData.classId,
        section_id: formData.sectionId,
        academic_year_id: formData.academicYearId,
      };

      await api.post('/students', payload);
      toast.success(`Student ${formData.firstName} registered successfully!`);

      if (onCreated) onCreated();
      handleClose();
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to register student. Please check the information.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={handleClose}>
      <motion.div
        className="modal-card"
        style={{ maxWidth: 680 }}
        onClick={e => e.stopPropagation()}
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
      >
        <div className="modal-header">
          <div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 800 }}>Student Admission Registration</h3>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Step {currentStep} of 3: {STEPS[currentStep - 1].title}</p>
          </div>
          <button type="button" className="icon-btn btn-sm" onClick={handleClose}>
            <X size={15} />
          </button>
        </div>

        {/* Wizard Step Progression Bar */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '16px 24px',
          borderBottom: '1px solid var(--border)',
          backgroundColor: 'var(--bg-muted)',
        }}>
          {STEPS.map((step) => {
            const isDone = currentStep > step.id;
            const isCurrent = currentStep === step.id;
            const StepIcon = step.icon;

            return (
              <div key={step.id} style={{ display: 'flex', alignItems: 'center', gap: 8, opacity: isCurrent || isDone ? 1 : 0.5 }}>
                <div style={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  backgroundColor: isDone ? 'var(--success)' : isCurrent ? 'var(--primary)' : 'var(--border)',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                }}>
                  {isDone ? <Check size={14} /> : <StepIcon size={13} />}
                </div>
                <span style={{ fontSize: '0.75rem', fontWeight: isCurrent ? 700 : 500, color: 'var(--text-primary)', display: window.innerWidth < 640 ? 'none' : 'inline' }}>
                  {step.title}
                </span>
              </div>
            );
          })}
        </div>

        <div className="modal-body">
          {error && (
            <div style={{
              padding: '10px 14px',
              backgroundColor: 'var(--danger-light)',
              color: 'var(--danger)',
              borderRadius: 'var(--radius-md)',
              fontSize: '0.8rem',
              marginBottom: 16,
            }}>
              {error}
            </div>
          )}

          {currentStep === 1 && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div style={{ gridColumn: '1 / -1', fontWeight: 700 }}>Personal Information</div>
              <div className="form-group">
                <label className="form-label">First Name *</label>
                <input required maxLength={100} className="form-input" placeholder="e.g. Rahul" value={formData.firstName} onChange={e => handleChange('firstName', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Last Name *</label>
                <input required maxLength={100} className="form-input" placeholder="e.g. Sharma" value={formData.lastName} onChange={e => handleChange('lastName', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Gender *</label>
                <select required className="form-select" value={formData.gender} onChange={e => handleChange('gender', e.target.value)}>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Date of Birth *</label>
                <input
                  type="date"
                  required
                  min={getDateYearsAgo(16)}
                  max={getDateYearsAgo(3)}
                  className="form-input"
                  value={formData.dob}
                  onChange={e => handleChange('dob', e.target.value)}
                />
                <small style={{ color: 'var(--text-muted)' }}>
                  {getCurrentAge() === null ? 'Student must be 3–16 years old.' : `Age: ${getCurrentAge()} years (must be 3–16).`}
                </small>
              </div>
              <div className="form-group">
                <label className="form-label">Blood Group</label>
                <select className="form-select" value={formData.bloodGroup} onChange={e => handleChange('bloodGroup', e.target.value)}>
                  <option value="">Select blood group</option>
                  <option value="A+">A+</option><option value="A-">A-</option>
                  <option value="B+">B+</option><option value="B-">B-</option>
                  <option value="O+">O+</option><option value="O-">O-</option>
                  <option value="AB+">AB+</option><option value="AB-">AB-</option>
                </select>
              </div>

              <div style={{ gridColumn: '1 / -1', fontWeight: 700, marginTop: 8 }}>Academic Setup</div>
              <div className="form-group">
                <label className="form-label">Academic Year *</label>
                <select required className="form-select" value={formData.academicYearId} onChange={e => handleChange('academicYearId', e.target.value)} disabled={loadingOptions}>
                  <option value="">Select academic year</option>
                  {academicYears.map(year => <option key={year.id} value={year.id}>{year.year_name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Class & Section *</label>
                <select
                  required
                  className="form-select"
                  value={selectedClassSection?.optionValue || ''}
                  onChange={e => handleClassSectionChange(e.target.value)}
                  disabled={loadingOptions}
                >
                  <option value="">Select class and section</option>
                  {classSections.map(option => (
                    <option key={option.id} value={option.optionValue}>
                      {option.class_name} - {option.section_display_name || option.section_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Admission Date *</label>
                <input type="date" required min={new Date().toISOString().slice(0, 10)} className="form-input" value={formData.admissionDate} onChange={e => handleChange('admissionDate', e.target.value)} />
              </div>
            </div>
          )}

          {currentStep === 2 && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div style={{ gridColumn: '1 / -1', fontWeight: 700 }}>Parent / Guardian Details</div>
              <div className="form-group">
                <label className="form-label">Guardian Full Name *</label>
                <input
                  required
                  maxLength={150}
                  className="form-input"
                  placeholder="e.g. Vikram Sharma"
                  value={formData.parentName}
                  onChange={e => handleChange('parentName', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Relationship *</label>
                <select
                  className="form-select"
                  value={formData.parentRelation}
                  onChange={e => handleChange('parentRelation', e.target.value)}
                >
                  <option value="Father">Father</option>
                  <option value="Mother">Mother</option>
                  <option value="Guardian">Legal Guardian</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Guardian Email *</label>
                <input
                  type="email"
                  required
                  className="form-input"
                  placeholder="parent@example.com"
                  value={formData.parentEmail}
                  onChange={e => handleChange('parentEmail', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Guardian Phone *</label>
                <input
                  type="tel"
                  required
                  maxLength={20}
                  className="form-input"
                  placeholder="+1 (555) 019-2834"
                  value={formData.parentPhone}
                  onChange={e => handleChange('parentPhone', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Guardian WhatsApp Number (Optional)</label>
                <input
                  type="tel"
                  maxLength={20}
                  className="form-input"
                  placeholder="+91 98765 43210"
                  value={formData.whatsappPhone}
                  onChange={e => handleChange('whatsappPhone', e.target.value)}
                />
              </div>
              <div style={{ gridColumn: '1 / -1', fontWeight: 700, marginTop: 8 }}>Student Contact Details</div>
              <div className="form-group">
                <label className="form-label">Student Phone</label>
                <input
                  type="tel"
                  className="form-input"
                  placeholder="+1 (555) 234-5678"
                  value={formData.phone}
                  onChange={e => handleChange('phone', e.target.value)}
                />
              </div>
              <div style={{ gridColumn: '1 / -1', fontWeight: 700, marginTop: 8 }}>Residential Address</div>
              <div className="form-group">
                <label className="form-label">Address *</label>
                <input
                  required
                  maxLength={500}
                  className="form-input"
                  placeholder="House number, street, building"
                  value={formData.address}
                  onChange={e => handleChange('address', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">State / Union Territory *</label>
                <SearchableSelect
                  value={formData.state}
                  options={stateOptions}
                  onChange={handleStateChange}
                  placeholder="Select State"
                  disabled={loadingStates || Boolean(locationsError)}
                  loading={loadingStates}
                  error={locationsError}
                  emptyMessage="No states or union territories found."
                  required
                />
                {locationsError && <small className="location-field-error" role="alert">{locationsError} Close and reopen registration to retry.</small>}
              </div>
              <div className="form-group">
                <label className="form-label">City *</label>
                <SearchableSelect
                  value={formData.city}
                  options={cityOptions}
                  onChange={handleCityChange}
                  placeholder="Select City"
                  disabled={!selectedLocationState || loadingCities || Boolean(citiesError)}
                  loading={loadingCities}
                  error={citiesError}
                  emptyMessage="No cities found for this state."
                  required
                />
                {citiesError && <small className="location-field-error" role="alert">{citiesError} Change the state or reopen registration to retry.</small>}
              </div>
              <div className="form-group">
                <label className="form-label">Town / Locality</label>
                <SearchableSelect
                  value={formData.locality}
                  options={localityOptions}
                  onChange={handleLocalityChange}
                  placeholder="Select Town / Locality"
                  disabled={!selectedCity || loadingLocalities}
                  loading={loadingLocalities}
                  error={localitiesError}
                  emptyMessage="No mapped localities. Enter a locality manually."
                />
                {(localitiesError || (selectedCity && !loadingLocalities && !localities.length)) && (
                  <small className="location-field-help" role={localitiesError ? 'alert' : undefined}>
                    {localitiesError || 'No mapped localities found. You can enter the locality and PIN manually.'}
                  </small>
                )}
              </div>
              <div className="form-group">
                <label className="form-label">PIN Code *</label>
                {formData.localityId && (loadingPincodes || pincodes.length > 0) && !pincodesError ? (
                  <select
                    required
                    className="form-select"
                    value={formData.pincode}
                    onChange={e => handleChange('pincode', e.target.value)}
                    disabled={loadingPincodes}
                  >
                    <option value="">{loadingPincodes ? 'Loading PIN codes…' : 'Select PIN Code'}</option>
                    {pincodes.map(pincode => <option key={pincode} value={pincode}>{pincode}</option>)}
                  </select>
                ) : (
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    pattern="[1-9][0-9]{5}"
                    className="form-input"
                    placeholder="Enter PIN Code"
                    value={formData.pincode}
                    onChange={e => handleChange('pincode', e.target.value.replace(/\D/g, ''))}
                  />
                )}
                {formData.localityId && loadingPincodes && <small className="location-field-help">Loading PIN code options…</small>}
                {pincodesError && <small className="location-field-error" role="alert">{pincodesError} Enter the PIN code manually.</small>}
                {!formData.localityId && <small className="location-field-help">Enter a 6-digit PIN code.</small>}
              </div>
            </div>
          )}

          {currentStep === 3 && (
            <div>
              <h4 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: 14 }}>Review Summary</h4>
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 12,
                backgroundColor: 'var(--bg-muted)',
                padding: 16,
                borderRadius: 'var(--radius-lg)',
              }}>
                <div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Student Name</span>
                  <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{formData.firstName} {formData.lastName || '—'}</p>
                </div>
                <div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Class & Section</span>
                  <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                    {selectedClassSection?.class_name || '—'} - {selectedClassSection?.section_display_name || selectedClassSection?.section_name || '—'}
                  </p>
                </div>
                <div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Guardian Email</span>
                  <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{formData.parentEmail || '—'}</p>
                </div>
                <div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Guardian</span>
                  <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{formData.parentName || '—'} ({formData.parentRelation})</p>
                </div>
                <div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Gender & Blood</span>
                  <p style={{ fontWeight: 600, color: 'var(--text-primary)', textTransform: 'capitalize' }}>{formData.gender} • {formData.bloodGroup}</p>
                </div>
                <div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Admission Date</span>
                  <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{formData.admissionDate}</p>
                </div>
                <div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Age</span>
                  <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{getCurrentAge()} years</p>
                </div>
                <div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Guardian Phone</span>
                  <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{formData.parentPhone}</p>
                </div>
                <div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Residential Address</span>
                  <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                    {[formData.address, formData.locality, selectedCity?.name, formData.state, formData.pincode].filter(Boolean).join(', ')}
                  </p>
                </div>
                {formData.whatsappPhone && (
                  <div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Guardian WhatsApp</span>
                    <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{formData.whatsappPhone}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          {currentStep > 1 && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handlePrev}
            >
              <ArrowLeft size={14} /> Back
            </button>
          )}

          {currentStep < 3 ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!isStepValid(currentStep) || loadingOptions}
              onClick={handleNext}
            >
              Continue <ArrowRight size={14} />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={loading}
              onClick={handleSubmit}
            >
              {loading ? 'Submitting Registration…' : 'Complete Admission'}
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
