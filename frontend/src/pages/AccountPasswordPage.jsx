import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { GraduationCap, Lock } from 'lucide-react';
import api from '../api/api';

export default function AccountPasswordPage() {
  const location = useLocation();
  const isReset = location.pathname === '/account/reset';
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [complete, setComplete] = useState(false);

  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (!token) {
      setError('This link is invalid or has expired. Ask an administrator for a new link.');
      return;
    }
    if (password.length < 8 || new TextEncoder().encode(password).length > 72) {
      setError('Password must be at least 8 characters and no more than 72 bytes.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await api.post(
        isReset ? '/access-requests/password-resets/complete' : '/access-requests/accounts/complete-setup',
        { token, password }
      );
      setComplete(true);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save your password. Request a new link and try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20, background: 'var(--bg-app)' }}>
      <section className="card" style={{ width: '100%', maxWidth: 460, padding: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
          <div style={{ width: 42, height: 42, display: 'grid', placeItems: 'center', borderRadius: 12, color: '#fff', background: 'var(--primary)' }}>
            <GraduationCap size={23} />
          </div>
          <div>
            <strong style={{ fontSize: '1.1rem', color: 'var(--text-primary)' }}>EduManage</strong>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Secure account access</div>
          </div>
        </div>

        <h1 style={{ margin: '0 0 8px', fontSize: '1.35rem', color: 'var(--text-primary)' }}>
          {complete ? 'Password saved' : isReset ? 'Reset your password' : 'Set up your account'}
        </h1>
        <p style={{ margin: '0 0 20px', fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
          {complete
            ? 'Your account is ready. Sign in with your email and new password.'
            : isReset
              ? 'Choose a new password for your account.'
              : 'Choose a password to finish activating your account.'}
        </p>

        {complete ? (
          <Link className="btn btn-primary" to="/login" style={{ width: '100%', justifyContent: 'center' }}>
            Continue to sign in
          </Link>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="form-group">
              <label className="form-label" htmlFor="account-password">New password</label>
              <div className="search-input-wrapper" style={{ position: 'relative' }}>
                <Lock size={17} style={{ color: 'var(--text-muted)' }} />
                <input
                  id="account-password"
                  className="form-input"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  style={{ paddingLeft: 38 }}
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="account-password-confirm">Confirm password</label>
              <div className="search-input-wrapper" style={{ position: 'relative' }}>
                <Lock size={17} style={{ color: 'var(--text-muted)' }} />
                <input
                  id="account-password-confirm"
                  className="form-input"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={confirmPassword}
                  onChange={event => setConfirmPassword(event.target.value)}
                  style={{ paddingLeft: 38 }}
                />
              </div>
            </div>
            {error && <p className="login-field-error" role="alert">{error}</p>}
            <button type="submit" className="btn btn-primary" disabled={loading} style={{ justifyContent: 'center' }}>
              {loading ? 'Saving password...' : isReset ? 'Reset password' : 'Set password'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
