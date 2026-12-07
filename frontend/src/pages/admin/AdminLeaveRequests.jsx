import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  FaCalendarAlt, FaCheck, FaTimes, FaSync,
  FaHourglassHalf, FaTimesCircle, FaCheckCircle, FaFilter,
} from 'react-icons/fa';
import apiService from '../../services/api.service';
import { API_ENDPOINTS } from '../../config/api';
import PageShell from '../../components/layout/PageShell';
import ResponsiveButton from '../../components/responsive/Button';
import ResponsiveModal from '../../components/responsive/Modal';
import ResponsiveTable from '../../components/responsive/Table';
import ResponsiveBadge from '../../components/responsive/Badge';
import AdminStatGrid from './components/AdminStatGrid';
import AdminFilterBar from './components/AdminFilterBar';
import { useNotificationSystem } from '../../components/common/NotificationSystem';

const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : 'â€”';
const diffDays = (s, e) => {
  if (!s || !e) return 0;
  const ms = new Date(e) - new Date(s);
  return Math.max(1, Math.round(ms / 86400000) + 1);
};

const LEAVE_TYPES = ['sick', 'vacation', 'personal', 'emergency', 'bereavement'];

const AdminLeaveRequests = () => {
  const [requests, setRequests]       = useState([]);
  const { showSuccessNotification }   = useNotificationSystem();
  const [stats, setStats]             = useState({ total: 0, pending: 0, approved: 0, rejected: 0 });
  const [loading, setLoading]         = useState(true);
  const [search, setSearch]           = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter]   = useState('all');
  const [showModal, setShowModal]     = useState(false);
  const [selected, setSelected]       = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [action, setAction]           = useState('approved');
  const [remarks, setRemarks]         = useState('');
  const [error, setError]             = useState(null);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiService.get(API_ENDPOINTS.WORKFORCE.LEAVE_REQUESTS);
      if (res.success) {
        const d = Array.isArray(res.data) ? res.data : (res.data?.data || []);
        setRequests(d);
        setStats({
          total:    d.length,
          pending:  d.filter(r => r.status === 'pending').length,
          approved: d.filter(r => r.status === 'approved').length,
          rejected: d.filter(r => r.status === 'rejected').length,
        });
      }
    } catch { setError('Failed to load leave requests.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchRequests(); }, [fetchRequests]);

  const openReview = useCallback((req, defaultAction = 'approved') => {
    setSelected(req);
    setAction(defaultAction);
    setRemarks('');
    setShowModal(true);
  }, [setSelected, setAction, setRemarks, setShowModal]);

  const handleAction = useCallback(async (e) => {
    e.preventDefault();
    if (!selected) return;
    setActionLoading(true);
    try {
      const res = await apiService.put(
        API_ENDPOINTS.WORKFORCE.LEAVE_REQUEST_DETAIL(selected.id),
        { status: action, review_notes: remarks }
      );
      if (res.success) {
        showSuccessNotification(
          action === 'approved' ? 'Leave approved' : 'Leave rejected',
          `Leave request has been ${action}.`
        );
        setShowModal(false);
        fetchRequests();
      }
      else setError(res.message || 'Action failed.');
    } catch { setError('Failed to process leave request.'); }
    finally { setActionLoading(false); }
  }, [selected, action, remarks, setActionLoading, setError, setShowModal, fetchRequests, showSuccessNotification]);

  const filtered = useMemo(() => {
    return requests.filter(r => {
      const q = search.toLowerCase();
      const nameMatch = (r.employee_name || r.employee?.user?.name || r.employee?.name || '').toLowerCase().includes(q);
      const statusMatch = statusFilter === 'all' || r.status === statusFilter;
      const typeMatch   = typeFilter   === 'all' || (r.type || r.leave_type) === typeFilter;
      return nameMatch && statusMatch && typeMatch;
    });
  }, [requests, search, statusFilter, typeFilter]);

  return (
    <PageShell
      title="Leave Requests"
      subtitle="Review and approve employee leave requests"
      error={error}
      onRetry={fetchRequests}
      headerRight={
        <ResponsiveButton variant="outline-secondary" size="sm" onClick={fetchRequests} title="Refresh">
          <FaSync style={{ marginRight: '.4rem' }} />Refresh
        </ResponsiveButton>
      }
    >
      <div className="wf-page">

        {/* Stats */}
        <AdminStatGrid
          stats={[
            { label: 'Total Requests', value: stats.total,    icon: FaCalendarAlt,   tone: 'info' },
            { label: 'Pending Review', value: stats.pending,  icon: FaHourglassHalf, tone: 'warning' },
            { label: 'Approved',       value: stats.approved, icon: FaCheckCircle,   tone: 'success' },
            { label: 'Rejected',       value: stats.rejected, icon: FaTimesCircle,   tone: 'danger' },
          ]}
        />

        {/* Filter bar */}
        <AdminFilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by employee name…"
          searchAriaLabel="Search leave requests"
        >
          <select className="wf-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option value="all">All Statuses</option>
            {['pending', 'approved', 'rejected', 'cancelled'].map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <select className="wf-select" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
            <option value="all">All Types</option>
            {LEAVE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </AdminFilterBar>

        {/* Table */}
        <ResponsiveTable responsive hover className="wf-table">
          <thead className="table-light">
            <tr>
              <th>Employee</th><th>Type</th><th>Start</th><th>End</th>
              <th>Days</th><th>Reason</th><th>Status</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="text-center fw-light py-4">Loading leave requestsâ€¦</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={8} className="text-center fw-light py-4"><FaFilter size={26} style={{ color: '#d1d5db', display: 'block', margin: '0 auto .5rem' }} />No requests match your filters.</td></tr>
            ) : filtered.map(req => (
              <tr key={req.id}>
                <td className="fw-bold">{req.employee_name || req.employee?.user?.name || req.employee?.name || `#${req.employee_id}`}</td>
                <td><ResponsiveBadge variant="info">{req.type || req.leave_type || 'vacation'}</ResponsiveBadge></td>
                <td className="text-muted">{fmtDate(req.start_date)}</td>
                <td className="text-muted">{fmtDate(req.end_date)}</td>
                <td style={{ textAlign: 'center', fontWeight: 600 }}>{diffDays(req.start_date, req.end_date)}</td>
                <td className="text-muted" style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{req.reason || 'â€”'}</td>
                <td>
                  <ResponsiveBadge variant={
                    req.status === 'pending' ? 'warning' :
                    req.status === 'approved' ? 'success' :
                    'danger'
                  }>
                    {req.status}
                  </ResponsiveBadge>
                </td>
                <td>
                  {req.status === 'pending' ? (
                    <div className="d-flex gap-2">
                      <ResponsiveButton variant="outline-success" size="sm" className="me-1" title="Approve" onClick={() => openReview(req, 'approved')}>
                        <FaCheck />
                      </ResponsiveButton>
                      <ResponsiveButton variant="outline-danger" size="sm" title="Reject"  onClick={() => openReview(req, 'rejected')}>
                        <FaTimes />
                      </ResponsiveButton>
                    </div>
                  ) : (
                    <ResponsiveButton variant="outline-secondary" size="sm" className="me-1" onClick={() => openReview(req, 'approved')}>
                      Review
                    </ResponsiveButton>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </ResponsiveTable>

        {/* Review Modal */}
        <ResponsiveModal show={!!(showModal && selected)} onHide={() => setShowModal(false)} centered>
          <ResponsiveModal.Header closeButton onHide={() => setShowModal(false)}>
            <ResponsiveModal.Title>
              <FaCalendarAlt style={{ marginRight: '.5rem' }} />Review Leave Request
            </ResponsiveModal.Title>
          </ResponsiveModal.Header>
          {selected && (
            <form onSubmit={handleAction}>
              <ResponsiveModal.Body>
                <div style={{ background: 'var(--color-bg-light)', borderRadius: 8, padding: '1rem', marginBottom: '1rem', fontSize: '.875rem' }}>
                  <p><strong>Employee:</strong> {selected.employee_name || selected.employee?.user?.name || selected.employee?.name}</p>
                  <p><strong>Type:</strong> {selected.type || selected.leave_type}</p>
                  <p><strong>Period:</strong> {fmtDate(selected.start_date)} — {fmtDate(selected.end_date)} ({diffDays(selected.start_date, selected.end_date)} day/s)</p>
                  {selected.reason && <p className="mb-0"><strong>Reason:</strong> {selected.reason}</p>}
                </div>
                <div className="wf-form-row">
                  <label className="wf-form-label">Decision</label>
                  <select className="wf-field-select" value={action} onChange={e => setAction(e.target.value)}>
                    <option value="approved">Approve</option>
                    <option value="rejected">Reject</option>
                  </select>
                </div>
                <div className="wf-form-row">
                  <label className="wf-form-label">Remarks (optional)</label>
                  <textarea className="wf-field-textarea" rows={3} placeholder="Add a note for the employee…" value={remarks} onChange={e => setRemarks(e.target.value)} />
                </div>
              </ResponsiveModal.Body>
              <ResponsiveModal.Footer>
                <ResponsiveButton variant="outline-secondary" size="sm" onClick={() => setShowModal(false)}>
                  Cancel
                </ResponsiveButton>
                <ResponsiveButton type="submit" variant={action === 'approved' ? 'primary' : 'danger'} size="sm" disabled={actionLoading}>
                  {actionLoading ? 'Processing…' : action === 'approved' ? 'Approve Request' : 'Reject Request'}
                </ResponsiveButton>
              </ResponsiveModal.Footer>
            </form>
          )}
        </ResponsiveModal>
      </div>
    </PageShell>
  );
};

export default AdminLeaveRequests;
