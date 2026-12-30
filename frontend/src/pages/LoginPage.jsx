import { useState, useEffect, useRef } from 'react';
import { useNavigate, NavLink, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShieldCheck,
  ArrowRight,
  Lock,
  Mail,
  User,
  Sparkles,
  Eye,
  EyeOff,
  KeyRound,
  RotateCw,
  ArrowLeft,
  AlertCircle,
  Check,
  ChevronDown,
  GraduationCap,
  UserCheck,
  Info,
  Building2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';
import LanguageSelector from '../components/LanguageSelector';
import { useLanguage } from '../context/LanguageContext';
import './LoginPage.css';

export default function LoginPage() {
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState(() => {
    const requestedMode = searchParams.get('mode');
    return ['signup', 'password-reset'].includes(requestedMode) ? requestedMode : 'login';
  });

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Sign Up form state
  const [signupRole, setSignupRole] = useState('student');
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [resetEmail, setResetEmail] = useState('');

  // Admin OTP state
  const [adminTempToken, setAdminTempToken] = useState('');
  const [adminMaskedEmail, setAdminMaskedEmail] = useState('');
  const [emailDispatched, setEmailDispatched] = useState(true);
  const [demoOtpValue, setDemoOtpValue] = useState('');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [otpCountdown, setOtpCountdown] = useState(300); // 5 minutes in seconds
  const [canResend, setCanResend] = useState(false);
  const otpInputRefs = useRef([]);

  // Shared UI states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [loginFieldError, setLoginFieldError] = useState('');
  const [signupFieldError, setSignupFieldError] = useState({ field: '', message: '' });
  const [successMessage, setSuccessMessage] = useState('');

  const { login } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  // OTP Countdown Timer
  useEffect(() => {
    let timer;
    if (mode === 'admin-otp' && otpCountdown > 0) {
      timer = setInterval(() => {
        setOtpCountdown((prev) => {
          if (prev <= 1) {
            setCanResend(true);
            return 0;
          }
          if (prev <= 270) {
            // Can resend after 30 seconds
            setCanResend(true);
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [mode, otpCountdown]);

  function switchTab(newMode) {
    setMode(newMode);
    setError('');
    setLoginFieldError('');
    setSignupFieldError({ field: '', message: '' });
    setSuccessMessage('');
  }

  function clearSignupFieldError(field) {
    setSignupFieldError((current) => (
      current.field === field ? { field: '', message: '' } : current
    ));
  }

  // Handle Standard Login
  async function handleLoginSubmit(e) {
    e.preventDefault();
    setError('');
    setLoginFieldError('');
    setSuccessMessage('');
    setLoading(true);

    try {
      const { data } = await api.post('/auth/login', {
        email: loginEmail,
        password: loginPassword,
      });

      if (data.success) {
        if (data.data.requiresOtp) {
          // Admin OTP 2FA required
          setAdminTempToken(data.data.tempToken);
          setAdminMaskedEmail(data.data.email);
          setEmailDispatched(data.data.emailSent ?? true);
          setDemoOtpValue(data.data.demoOtp || '');
          setOtpDigits(['', '', '', '', '', '']);
          setOtpCountdown(300);
          setCanResend(false);
          setMode('admin-otp');
          setSuccessMessage(data.data.message || 'Verification code sent to registered admin email.');
        } else {
          // Standard direct login for verified role
          const { token, user } = data.data;
          login(user, token);
          navigate(user.mustChangePassword ? '/change-password' : '/', { replace: true });
        }
      }
    } catch (err) {
      const serverMsg = err.response?.data?.message;
      const status = err.response?.status;
      setLoginFieldError(
        serverMsg ||
          (status === 500
            ? 'The server is temporarily unavailable. Please try again shortly.'
            : 'Authentication failed. Check your email and password.')
      );
    } finally {
      setLoading(false);
    }
  }

  // Handle Admin OTP Verification
  async function handleVerifyOtp(e) {
    if (e) e.preventDefault();
    const fullOtp = otpDigits.join('');
    if (fullOtp.length !== 6) {
      setError('Please enter the complete 6-digit verification code.');
      return;
    }

    setError('');
    setSuccessMessage('');
    setLoading(true);

    try {
      const { data } = await api.post('/auth/verify-otp', {
        tempToken: adminTempToken,
        otp: fullOtp,
      });

      if (data.success) {
        const { token, user } = data.data;
        login(user, token);
        navigate('/', { replace: true });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired verification code.');
    } finally {
      setLoading(false);
    }
  }

  // Handle Resend OTP
  async function handleResendOtp() {
    if (!canResend || loading) return;
    setError('');
    setSuccessMessage('');
    setLoading(true);

    try {
      const { data } = await api.post('/auth/resend-otp', {
        tempToken: adminTempToken,
      });

      if (data.success) {
        setAdminTempToken(data.data.tempToken);
        setOtpCountdown(300);
        setCanResend(false);
        setOtpDigits(['', '', '', '', '', '']);
        setEmailDispatched(data.data.emailSent ?? true);
        setDemoOtpValue(data.data.demoOtp || '');
        setSuccessMessage(data.data.message || 'A fresh verification code has been dispatched.');
        if (otpInputRefs.current[0]) otpInputRefs.current[0].focus();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to resend code. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  // Handle Sign Up
  async function handleSignupSubmit(e) {
    e.preventDefault();
    setError('');
    setSignupFieldError({ field: '', message: '' });
    setSuccessMessage('');

    if (signupRole !== 'student' && signupRole !== 'parent') {
      setSignupFieldError({
        field: 'signup-role',
        message: 'Faculty, Librarian, and Administrator accounts must be created by institution management.',
      });
      return;
    }

    setLoading(true);

    try {
      const { data } = await api.post('/access-requests/accounts', {
        name: signupName,
        email: signupEmail,
        role: signupRole,
        phone: signupPhone,
      });

      if (data.success) {
        setSuccessMessage(data.message || 'Request sent for administrator approval.');
        setSignupName('');
        setSignupEmail('');
        setSignupPhone('');
      }
    } catch (err) {
      setSignupFieldError({
        field: 'signup-email',
        message: err.response?.data?.message || 'Registration failed. Please check your information.',
      });
    } finally {
      setLoading(false);
    }
  }

  async function handlePasswordResetRequest(e) {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    setLoading(true);

    try {
      const { data } = await api.post('/access-requests/password-resets', {
        email: resetEmail,
      });
      if (data.success) {
        setSuccessMessage(data.message);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not submit the reset request. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  // OTP Input navigation helpers
  function handleOtpChange(index, value) {
    if (!/^\d*$/.test(value)) return;

    const newDigits = [...otpDigits];
    if (value.length > 1) {
      const pasted = value.slice(0, 6).split('');
      for (let i = 0; i < 6; i++) {
        newDigits[i] = pasted[i] || '';
      }
      setOtpDigits(newDigits);
      const nextIndex = Math.min(pasted.length, 5);
      if (otpInputRefs.current[nextIndex]) {
        otpInputRefs.current[nextIndex].focus();
      }
      return;
    }

    newDigits[index] = value.slice(-1);
    setOtpDigits(newDigits);

    if (value && index < 5 && otpInputRefs.current[index + 1]) {
      otpInputRefs.current[index + 1].focus();
    }
  }

  function handleOtpKeyDown(index, e) {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1].focus();
    }
  }

  // Format countdown mm:ss
  function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        backgroundColor: 'var(--bg-app)',
      }}
      className="login-container"
    >
      {/* ─── LEFT BRAND PANEL ───────────────────────────────────────────── */}
      <div
        style={{
          background: 'linear-gradient(145deg, #14532d 0%, #166534 50%, #064e3b 100%)',
          color: '#ffffff',
          padding: '32px 48px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-start',
          gap: 'clamp(24px, 5vh, 48px)',
          position: 'relative',
          overflow: 'hidden',
        }}
        className="brand-panel"
      >
        {/* Subtle decorative circles */}
        <div
          style={{
            position: 'absolute',
            top: '-10%',
            right: '-10%',
            width: '500px',
            height: '500px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(220, 252, 231, 0.08) 0%, transparent 70%)',
            pointerEvents: 'none',
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: '-15%',
            left: '-15%',
            width: '600px',
            height: '600px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(220, 252, 231, 0.05) 0%, transparent 70%)',
            pointerEvents: 'none',
          }}
        />

        {/* Brand Header */}
        <div className="login-brand-header" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'rgba(255, 255, 255, 0.16)',
              backdropFilter: 'blur(8px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.25)',
            }}
          >
            <ShieldCheck size={23} />
          </div>
          <div>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#ffffff', letterSpacing: '-0.02em', margin: 0 }}>
              EduManage
            </h3>
            <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#86efac', fontWeight: 600 }}>
              {t('Multi-Role Educational Platform')}
            </span>
          </div>
        </div>

        {/* Brand Value Proposition */}
        <div className="login-brand-copy" style={{ margin: 0, maxWidth: 540 }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '6px 14px',
              borderRadius: 'var(--radius-full)',
              backgroundColor: 'rgba(255, 255, 255, 0.12)',
              fontSize: '0.8rem',
              fontWeight: 600,
              color: '#bbf7d0',
              marginBottom: 18,
            }}
          >
            <Sparkles size={14} /> {t('Unified Multi-Role Authentication')}
          </div>

          <h1 style={{ fontSize: '2.05rem', fontWeight: 800, lineHeight: 1.2, color: '#ffffff', marginBottom: 12 }}>
            {t('One sign-in for every campus role.')}
          </h1>

          <p style={{ color: '#dcfce7', fontSize: '0.94rem', lineHeight: 1.6, opacity: 0.9 }}>
            {t('Sign in with your institutional email and password. EduManage identifies your role and opens the correct portal.')}
          </p>

        </div>

        {/* Brand Footer */}
        <div className="login-brand-footer" style={{ borderTop: '1px solid rgba(255, 255, 255, 0.15)', paddingTop: 14, marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '0.76rem', color: 'rgba(255, 255, 255, 0.75)' }}>
            © {new Date().getFullYear()} EduManage Enterprise
          </span>
          <span style={{ fontSize: '0.76rem', color: '#86efac', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: '#22c55e', display: 'inline-block' }} />
            {t('Local PostgreSQL')}
          </span>
        </div>
      </div>

      {/* ─── RIGHT AUTHENTICATION PANEL ─────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'center',
          padding: '24px 40px',
          backgroundColor: 'var(--bg-surface)',
          overflowY: 'auto',
        }}
        className="form-panel"
      >
        <div style={{ width: '100%', maxWidth: 480 }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
            <LanguageSelector />
          </div>
          {/* Navigation Tabs (Only in Login or Sign Up mode) */}
          {['login', 'signup'].includes(mode) && (
            <div
              className="login-auth-tabs"
              style={{
                display: 'flex',
                background: 'var(--bg-muted)',
                padding: 4,
                borderRadius: 'var(--radius-lg)',
                marginBottom: 16,
                border: '1px solid var(--border)',
              }}
            >
              <button
                type="button"
                onClick={() => switchTab('login')}
                style={{
                  flex: 1,
                  padding: '6px 12px',
                  borderRadius: 'var(--radius-md)',
                  border: 'none',
                  fontSize: '0.88rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  backgroundColor: mode === 'login' ? 'var(--bg-surface)' : 'transparent',
                  color: mode === 'login' ? 'var(--primary)' : 'var(--text-secondary)',
                  boxShadow: mode === 'login' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                  transition: 'all 0.2s ease',
                }}
              >
                {t('Sign In')}
              </button>
              <button
                type="button"
                onClick={() => switchTab('signup')}
                style={{
                  flex: 1,
                  padding: '6px 12px',
                  borderRadius: 'var(--radius-md)',
                  border: 'none',
                  fontSize: '0.88rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  backgroundColor: mode === 'signup' ? 'var(--bg-surface)' : 'transparent',
                  color: mode === 'signup' ? 'var(--primary)' : 'var(--text-secondary)',
                  boxShadow: mode === 'signup' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                  transition: 'all 0.2s ease',
                }}
              >
                {t('Request Account')}
              </button>
            </div>
          )}

          {/* Feedback Alerts */}
          {error && mode === 'admin-otp' && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '8px 12px',
                backgroundColor: 'var(--danger-light)',
                color: 'var(--danger)',
                borderRadius: 'var(--radius-md)',
                fontSize: '0.82rem',
                marginBottom: 14,
                border: '1px solid rgba(220, 38, 38, 0.2)',
              }}
            >
              <AlertCircle size={18} style={{ flexShrink: 0 }} />
              <span style={{ fontWeight: 500 }}>{error}</span>
            </motion.div>
          )}

          {successMessage && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '12px 14px',
                backgroundColor: 'var(--success-light)',
                color: 'var(--success)',
                borderRadius: 'var(--radius-md)',
                fontSize: '0.82rem',
                marginBottom: 14,
                border: '1px solid rgba(22, 163, 74, 0.2)',
              }}
            >
              <Check size={18} style={{ flexShrink: 0 }} />
              <span>{successMessage}</span>
            </motion.div>
          )}

          <AnimatePresence mode="wait">
            {/* ─── 1. UNIFIED LOGIN FORM ──────────────────────────────────── */}
            {mode === 'login' && (
              <motion.div
                key="login-form"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
              >
                <div style={{ marginBottom: 18 }}>
                  <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 6px' }}>
                    {t('Sign in to your account')}
                  </h2>
                  <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', margin: 0 }}>
                    {t('Your account role determines which institutional portal opens.')}
                  </p>
                </div>

                <form onSubmit={handleLoginSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="form-group">
                    <label className="form-label" htmlFor="login-email">
                      {t('Email Address')}
                    </label>
                    <div className="search-input-wrapper" style={{ position: 'relative' }}>
                      <Mail size={17} style={{ color: 'var(--text-muted)' }} />
                      <input
                        id="login-email"
                        type="email"
                        required
                        autoComplete="username"
                        className="form-input"
                        aria-invalid={Boolean(loginFieldError)}
                        aria-describedby={loginFieldError ? 'login-credentials-error' : undefined}
                        placeholder="you@institution.edu"
                        value={loginEmail}
                        onChange={(e) => {
                          setLoginEmail(e.target.value);
                          setLoginFieldError('');
                        }}
                        style={{ paddingLeft: '38px' }}
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <label className="form-label" htmlFor="login-password">
                        {t('Password')}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setResetEmail(loginEmail);
                          switchTab('password-reset');
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--primary)',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      >
                        {t('Forgot password?')}
                      </button>
                    </div>
                    <div className="search-input-wrapper" style={{ position: 'relative' }}>
                      <Lock size={17} style={{ color: 'var(--text-muted)' }} />
                      <input
                        id="login-password"
                        type={showLoginPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        className="form-input"
                        aria-invalid={Boolean(loginFieldError)}
                        aria-describedby={loginFieldError ? 'login-credentials-error' : undefined}
                        placeholder="••••••••"
                        value={loginPassword}
                        onChange={(e) => {
                          setLoginPassword(e.target.value);
                          setLoginFieldError('');
                        }}
                        style={{ paddingLeft: '38px', paddingRight: '40px' }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword(!showLoginPassword)}
                        style={{
                          position: 'absolute',
                          right: '12px',
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          padding: 0,
                        }}
                      >
                        {showLoginPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                    {loginFieldError && (
                      <p id="login-credentials-error" className="login-field-error" role="alert">
                        {t(loginFieldError)}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    className="btn btn-primary btn-lg"
                    disabled={loading}
                    style={{ marginTop: 6, height: 46, fontSize: '0.92rem', fontWeight: 600 }}
                  >
                    {loading ? (
                      t('Authenticating...')
                    ) : (
                      <>
                        {t('Sign In')} <ArrowRight size={17} />
                      </>
                    )}
                  </button>
                </form>

                <div style={{ marginTop: 22, textAlign: 'center' }}>
                  <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                    {t("Don't have an account?")}{' '}
                    <button
                      type="button"
                      onClick={() => switchTab('signup')}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--primary)',
                        fontWeight: 700,
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      {t('Request an Account')}
                    </button>
                  </span>
                </div>

                <details className="login-demo">
                  <summary>
                    <Sparkles size={15} aria-hidden="true" />
                    <span>{t('Explore Demo')}</span>
                    <ChevronDown size={15} className="login-demo-chevron" aria-hidden="true" />
                  </summary>
                  <div className="login-demo-content">
                    <span>{t('Preview the app with demo administrator access.')}</span>
                    <button
                      type="button"
                      aria-pressed={signupRole === 'student'}
                      onClick={() => {
                        setLoginEmail('demo@edumanage.com');
                        setLoginPassword('Demo@EduManage2026');
                        setError('');
                        setLoginFieldError('');
                        setSuccessMessage('Demo admin credentials filled. Click "Sign In".');
                      }}
                    >
                      {t('Load Demo Admin')}
                    </button>
                  </div>
                </details>
              </motion.div>
            )}

            {/* ─── 2. SIGN UP FORM WITH ROLE PERMISSIONS ───────────────────── */}
            {mode === 'signup' && (
              <motion.div
                key="signup-form"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
              >
                <div style={{ marginBottom: 14 }}>
                  <h2 style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 4px 0' }}>
                    {t('Request an Account')}
                  </h2>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', margin: 0 }}>
                    {t('Submit a student or parent account request. Admin approval is required; approved requests receive a secure setup link by email.')}
                  </p>
                  <NavLink className="login-institution-link" to="/institution/manage-accounts">
                    <Building2 size={14} aria-hidden="true" />
                    {t('Institution Management · Staff Account Creation →')}
                  </NavLink>
                </div>

                {/* Account Type Selector */}
                <div style={{ marginBottom: 18 }}>
                  <label className="form-label" style={{ marginBottom: 8, display: 'block' }}>
                    {t('Select Account Role')}
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <button
                      type="button"
                      aria-pressed={signupRole === 'parent'}
                      onClick={() => {
                        setSignupRole('student');
                        clearSignupFieldError('signup-role');
                      }}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-md)',
                        border: signupRole === 'student' ? '2px solid var(--primary)' : '1px solid var(--border)',
                        backgroundColor: signupRole === 'student' ? 'var(--primary-subtle)' : 'var(--bg-card)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        textAlign: 'left',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <div
                        style={{
                          padding: 6,
                          borderRadius: 6,
                          backgroundColor: signupRole === 'student' ? 'var(--primary)' : 'var(--bg-muted)',
                          color: signupRole === 'student' ? '#ffffff' : 'var(--text-secondary)',
                        }}
                      >
                        <GraduationCap size={16} />
                      </div>
                      <div>
                        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>{t('Student')}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{t('Student Account Request')}</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSignupRole('parent');
                        clearSignupFieldError('signup-role');
                      }}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-md)',
                        border: signupRole === 'parent' ? '2px solid var(--primary)' : '1px solid var(--border)',
                        backgroundColor: signupRole === 'parent' ? 'var(--primary-subtle)' : 'var(--bg-card)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        textAlign: 'left',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <div
                        style={{
                          padding: 6,
                          borderRadius: 6,
                          backgroundColor: signupRole === 'parent' ? 'var(--primary)' : 'var(--bg-muted)',
                          color: signupRole === 'parent' ? '#ffffff' : 'var(--text-secondary)',
                        }}
                      >
                        <UserCheck size={16} />
                      </div>
                      <div>
                        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>{t('Parent / Guardian')}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{t('Family Access')}</div>
                      </div>
                    </button>
                  </div>
                  {signupFieldError.field === 'signup-role' && (
                    <p className="login-field-error" role="alert">{t(signupFieldError.message)}</p>
                  )}

                  {/* Institutional Provisioning Notice for Restricted Roles */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 8,
                      padding: '10px 12px',
                      backgroundColor: 'var(--bg-muted)',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border)',
                      marginTop: 10,
                      fontSize: '0.75rem',
                      color: 'var(--text-secondary)',
                      lineHeight: 1.4,
                    }}
                  >
                    <Info size={15} style={{ color: 'var(--primary)', flexShrink: 0, marginTop: 1 }} />
                    <span>
                      <strong>{t('Institutional Notice:')}</strong> {t('Faculty, Librarian, and Administrator accounts must be created by institution management.')}
                    </span>
                  </div>
                </div>

                <form onSubmit={handleSignupSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="form-group">
                    <label className="form-label" htmlFor="signup-name">
                      {t('Full Name')}
                    </label>
                    <div className="search-input-wrapper" style={{ position: 'relative' }}>
                      <User size={17} style={{ color: 'var(--text-muted)' }} />
                      <input
                        id="signup-name"
                        type="text"
                        required
                        className="form-input"
                        placeholder="John Doe"
                        value={signupName}
                        onChange={(e) => setSignupName(e.target.value)}
                        style={{ paddingLeft: '38px' }}
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="signup-email">
                      {t('Email Address')}
                    </label>
                    <div className="search-input-wrapper" style={{ position: 'relative' }}>
                      <Mail size={17} style={{ color: 'var(--text-muted)' }} />
                      <input
                        id="signup-email"
                        type="email"
                        required
                        autoComplete="username"
                        className="form-input"
                        aria-invalid={signupFieldError.field === 'signup-email'}
                        aria-describedby={signupFieldError.field === 'signup-email' ? 'signup-email-error' : undefined}
                        placeholder="name@school.edu"
                        value={signupEmail}
                        onChange={(e) => {
                          setSignupEmail(e.target.value);
                          clearSignupFieldError('signup-email');
                        }}
                        style={{ paddingLeft: '38px' }}
                      />
                    </div>
                    {signupFieldError.field === 'signup-email' && (
                      <p id="signup-email-error" className="login-field-error" role="alert">{t(signupFieldError.message)}</p>
                    )}
                  </div>

                  {signupRole === 'parent' && (
                    <div className="form-group">
                      <label className="form-label" htmlFor="signup-phone">{t('Phone number')}</label>
                      <div className="search-input-wrapper" style={{ position: 'relative' }}>
                        <UserCheck size={17} style={{ color: 'var(--text-muted)' }} />
                        <input
                          id="signup-phone"
                          type="tel"
                          required
                          maxLength={20}
                          autoComplete="tel"
                          className="form-input"
                          value={signupPhone}
                          onChange={event => setSignupPhone(event.target.value)}
                          style={{ paddingLeft: '38px' }}
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="btn btn-primary btn-lg"
                    disabled={loading}
                    style={{ marginTop: 6, height: 46, fontSize: '0.92rem', fontWeight: 600 }}
                  >
                    {loading ? (
                      t('Submitting Request...')
                    ) : (
                      <>
                        {t(`Request ${signupRole === 'student' ? 'Student' : 'Parent'} Account`)} <ArrowRight size={17} />
                      </>
                    )}
                  </button>
                </form>

                <div style={{ marginTop: 22, textAlign: 'center' }}>
                  <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                    {t('Already have an account?')}{' '}
                    <button
                      type="button"
                      onClick={() => switchTab('login')}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--primary)',
                        fontWeight: 700,
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      Sign In
                    </button>
                  </span>
                </div>
              </motion.div>
            )}

            {mode === 'password-reset' && (
              <motion.div
                key="password-reset-form"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
              >
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    marginBottom: 16,
                    padding: 0,
                    border: 'none',
                    background: 'none',
                    color: 'var(--text-secondary)',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <ArrowLeft size={16} /> {t('Back to Sign In')}
                </button>
                <div style={{ marginBottom: 18 }}>
                  <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 6px' }}>
                    {t('Request a Password Reset')}
                  </h2>
                  <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', margin: 0 }}>
                    {t('An administrator will review your request. If approved, a one-time reset link will be sent to your registered email.')}
                  </p>
                </div>
                {error && (
                  <p className="login-field-error" role="alert">{t(error)}</p>
                )}
                <form onSubmit={handlePasswordResetRequest} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="form-group">
                    <label className="form-label" htmlFor="reset-email">{t('Email Address')}</label>
                    <div className="search-input-wrapper" style={{ position: 'relative' }}>
                      <Mail size={17} style={{ color: 'var(--text-muted)' }} />
                      <input
                        id="reset-email"
                        type="email"
                        required
                        autoComplete="email"
                        className="form-input"
                        placeholder="you@institution.edu"
                        value={resetEmail}
                        onChange={(event) => setResetEmail(event.target.value)}
                        style={{ paddingLeft: '38px' }}
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary btn-lg" disabled={loading}>
                    {loading ? t('Submitting Request...') : t('Request Password Reset')}
                  </button>
                </form>
              </motion.div>
            )}

            {/* ─── 3. ADMIN OTP VERIFICATION SCREEN ────────────────────────── */}
            {mode === 'admin-otp' && (
              <motion.div
                key="admin-otp-form"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.25 }}
              >
                <div style={{ marginBottom: 20 }}>
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-secondary)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      padding: 0,
                      marginBottom: 16,
                    }}
                  >
                    <ArrowLeft size={16} /> {t('Back to Sign In')}
                  </button>

                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 'var(--radius-md)',
                      backgroundColor: 'var(--primary-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--primary)',
                      marginBottom: 14,
                    }}
                  >
                    <KeyRound size={22} />
                  </div>

                  <h2 style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 4px 0' }}>
                    {t('Admin 2FA Verification')}
                  </h2>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: 4, lineHeight: 1.5 }}>
                    {t('For institutional security, enter the 6-digit verification code sent to')}{' '}
                    <strong style={{ color: 'var(--text-primary)' }}>{adminMaskedEmail}</strong>.
                  </p>
                  {/* Show notice if email was NOT dispatched (SMTP not configured) */}
                  {!emailDispatched && (
                    <div style={{
                      marginTop: 10,
                      padding: '10px 14px',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor: '#fffbeb',
                      border: '1px solid #fcd34d',
                      fontSize: '0.78rem',
                      color: '#92400e',
                      lineHeight: 1.5,
                    }}>
                      <strong>⚠ Email Delivery Notice:</strong> SMTP is not configured — the OTP was not sent to your inbox.
                      {demoOtpValue
                        ? <> Your <strong>Demo OTP is: <span style={{ fontFamily: 'monospace', letterSpacing: 2, color: '#166534', fontSize: '1rem' }}>{demoOtpValue}</span></strong></>
                        : <> Please check your <strong>Vercel Function Logs</strong> (Dashboard → Functions → Logs) for the OTP code.</>
                      }
                    </div>
                  )}
                </div>

                <form onSubmit={handleVerifyOtp} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                  {/* 6 Digit Inputs */}
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => (otpInputRefs.current[idx] = el)}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleOtpChange(idx, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                        autoFocus={idx === 0}
                        style={{
                          width: '100%',
                          height: '56px',
                          textAlign: 'center',
                          fontSize: '1.4rem',
                          fontWeight: 700,
                          borderRadius: 'var(--radius-md)',
                          border: digit ? '2px solid var(--primary)' : '1px solid var(--border)',
                          backgroundColor: 'var(--bg-input)',
                          color: 'var(--text-primary)',
                          outline: 'none',
                          boxShadow: digit ? '0 0 0 3px var(--primary-ring)' : 'none',
                          transition: 'all 0.15s ease',
                        }}
                      />
                    ))}
                  </div>

                  {/* Timer & Resend */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '0.82rem',
                    }}
                  >
                    <span style={{ color: otpCountdown > 0 ? 'var(--text-secondary)' : 'var(--danger)' }}>
                      {t('Code expires in:')} <strong>{formatTime(otpCountdown)}</strong>
                    </span>

                    <button
                      type="button"
                      onClick={handleResendOtp}
                      disabled={!canResend || loading}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: canResend ? 'var(--primary)' : 'var(--text-muted)',
                        fontWeight: 600,
                        cursor: canResend ? 'pointer' : 'not-allowed',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: 0,
                      }}
                    >
                      <RotateCw size={14} className={loading ? 'animate-spin' : ''} /> {t('Resend Code')}
                    </button>
                  </div>

                  <button
                    type="submit"
                    className="btn btn-primary btn-lg"
                    disabled={loading || otpDigits.join('').length !== 6}
                    style={{ height: 46, fontSize: '0.92rem', fontWeight: 600 }}
                  >
                    {loading ? t('Verifying...') : t('Verify & Continue')}
                  </button>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
