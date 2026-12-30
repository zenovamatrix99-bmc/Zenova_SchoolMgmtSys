import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function ForcedPasswordChangePage() {
  const { isAuthenticated, user, login } = useAuth();
  const { success, error: toastError } = useToast();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!user?.mustChangePassword) return <Navigate to="/" replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');

    if (newPassword !== confirmPassword) {
      setFormError('New password and confirmation do not match.');
      return;
    }

    setSaving(true);
    try {
      const { data } = await api.post('/auth/change-password', {
        currentPassword,
        newPassword,
      });

      if (!data.success || !data.data?.token || !data.data?.user) {
        throw new Error('The password change could not be completed. Please try again.');
      }

      login(data.data.user, data.data.token);
      success('Password updated. You can now continue.');
      navigate('/', { replace: true });
    } catch (requestError) {
      const message = requestError.response?.data?.message || requestError.message || 'Failed to change password.';
      setFormError(message);
      toastError(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, backgroundColor: 'var(--bg-app)' }}>
      <section className="card" style={{ width: '100%', maxWidth: 460, padding: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
          <div style={{ width: 42, height: 42, borderRadius: 'var(--radius-md)', display: 'grid', placeItems: 'center', color: 'var(--primary)', backgroundColor: 'var(--primary-light)' }}>
            <KeyRound size={20} />
          </div>
          <h1 style={{ fontSize: '1.2rem', fontWeight: 800 }}>Create a new password</h1>
        </div>
        <p style={{ marginBottom: 20 }}>
          Your temporary password must be replaced before you can continue.
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {formError && (
            <div role="alert" style={{ padding: 10, color: 'var(--danger)', backgroundColor: 'var(--danger-light)', borderRadius: 'var(--radius-sm)' }}>
              {formError}
            </div>
          )}
          <div className="form-group">
            <label className="form-label" htmlFor="current-password">Temporary password</label>
            <input
              id="current-password"
              type="password"
              className="form-input"
              autoComplete="current-password"
              value={currentPassword}
              onChange={event => setCurrentPassword(event.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="new-password">New password</label>
            <input
              id="new-password"
              type="password"
              className="form-input"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              value={newPassword}
              onChange={event => setNewPassword(event.target.value)}
              required
            />
            <small>Use at least 8 characters.</small>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="confirm-password">Confirm new password</label>
            <input
              id="confirm-password"
              type="password"
              className="form-input"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              value={confirmPassword}
              onChange={event => setConfirmPassword(event.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Updating password…' : 'Update password'}
          </button>
        </form>
      </section>
    </main>
  );
}
