import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Mail, RefreshCw, UserRound, XCircle } from 'lucide-react';
import api from '../api/api';
import { useToast } from '../context/ToastContext';
import EmptyState from '../components/EmptyState';
import { TableSkeleton } from '../components/LoadingSkeleton';

const STATUSES = ['pending', 'approved', 'rejected', 'completed'];

export default function AccessRequestsPage() {
  const { success, error: toastError } = useToast();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [busyId, setBusyId] = useState('');

  const fetchRequests = useCallback(async () => {
    try {
      const { data } = await api.get('/access-requests');
      if (!data.success) throw new Error(data.message || 'Failed to load requests.');
      setRequests(data.data?.requests || []);
    } catch (requestError) {
      toastError(requestError.response?.data?.message || requestError.message || 'Failed to load requests.');
    } finally {
      setLoading(false);
    }
  }, [toastError]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  async function handleAction(request, action) {
    if (action === 'reject' && !window.confirm(`Reject this ${request.request_type.replace('_', ' ')} request?`)) {
      return;
    }

    setBusyId(request.id);
    try {
      const endpoint = action === 'reject'
        ? `/access-requests/${request.id}/reject`
        : request.request_type === 'account'
          ? `/access-requests/${request.id}/${request.status === 'pending' ? 'approve' : 'send-setup-link'}`
          : `/access-requests/${request.id}/send-reset-link`;
      const { data } = await api.post(endpoint);
      if (!data.success) throw new Error(data.message || 'Could not process this request.');
      success(data.message || 'Request processed.');
    } catch (requestError) {
      toastError(requestError.response?.data?.message || requestError.message || 'Could not process this request.');
    } finally {
      setBusyId('');
      fetchRequests();
    }
  }

  const visibleRequests = statusFilter === 'all'
    ? requests
    : requests.filter(request => request.status === statusFilter);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)' }}>Account Requests</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            Approve student and parent access, or review password reset requests.
          </p>
        </div>
        <button className="btn btn-outline btn-sm" type="button" onClick={fetchRequests} disabled={loading}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <div className="card" style={{ padding: 14, display: 'flex', alignItems: 'center', gap: 10 }}>
        <label className="form-label" htmlFor="access-request-status" style={{ margin: 0 }}>Status</label>
        <select
          id="access-request-status"
          className="form-select"
          value={statusFilter}
          onChange={event => setStatusFilter(event.target.value)}
          style={{ width: 180 }}
        >
          <option value="all">All statuses</option>
          {STATUSES.map(status => (
            <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>
          ))}
        </select>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? <TableSkeleton rows={5} cols={6} /> : visibleRequests.length === 0 ? (
          <EmptyState
            icon={UserRound}
            title="No requests found"
            description="New account and password reset requests will appear here."
          />
        ) : (
          <div className="table-container" style={{ border: 'none' }}>
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Name / Email</th>
                  <th>Request</th>
                  <th>Role</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleRequests.map(request => {
                  const isAccount = request.request_type === 'account';
                  const canIssueLink = ['pending', 'approved'].includes(request.status);
                  return (
                    <tr key={request.id}>
                      <td>
                        <strong>{request.name}</strong>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{request.email}</div>
                        {request.phone && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{request.phone}</div>}
                      </td>
                      <td>{isAccount ? 'Account request' : 'Password reset'}</td>
                      <td style={{ textTransform: 'capitalize' }}>{request.role}</td>
                      <td>{new Date(request.requested_at).toLocaleString()}</td>
                      <td><span className={`badge ${request.status === 'pending' ? 'badge-amber' : request.status === 'approved' ? 'badge-emerald' : 'badge-slate'}`}>{request.status}</span></td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          {canIssueLink && (
                            <button
                              className="btn btn-secondary btn-xs"
                              type="button"
                              disabled={busyId === request.id}
                              onClick={() => handleAction(request, 'issue-link')}
                            >
                              {isAccount ? <UserRound size={13} /> : <KeyRound size={13} />}
                              {request.status === 'approved' ? 'Resend link' : isAccount ? 'Approve & email setup link' : 'Email reset link'}
                            </button>
                          )}
                          {request.status === 'pending' && (
                            <button
                              className="btn btn-ghost btn-xs"
                              type="button"
                              disabled={busyId === request.id}
                              onClick={() => handleAction(request, 'reject')}
                              title="Reject request"
                            >
                              <XCircle size={14} /> Reject
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', fontSize: '0.78rem' }}>
        <Mail size={14} /> Passwords are never emailed to administrators. Setup and reset links are single-use.
      </p>
    </div>
  );
}
