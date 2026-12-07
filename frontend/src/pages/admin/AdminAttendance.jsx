import React, { useEffect, useState, useCallback } from 'react';
import ResponsiveButton from '../../components/responsive/Button';
import ResponsiveAlert from '../../components/responsive/Alert';
import ResponsiveModal from '../../components/responsive/Modal';
import {
  FaPlus, FaCheckCircle, FaTimesCircle,
  FaUserClock, FaCalendarAlt, FaSync, FaClock,
} from 'react-icons/fa';
import apiService from '../../services/api.service';
import { API_ENDPOINTS } from '../../config/api';
import PageShell from '../../components/layout/PageShell';
import AdminStatGrid from './components/AdminStatGrid';
import AdminFilterBar from './components/AdminFilterBar';
import { useNotificationSystem } from '../../components/common/NotificationSystem';

const fmtTime = (s) => {
  if (!s) return 'â€”';
  try { return new Date(s).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
  catch { return s; }
};
const fmtDate = (s) => {
  if (!s) return 'â€”';
  try { return new Date(s).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }); }
  catch { return s; }
};
const calcHours = (ci, co) => {
  if (!ci || !co) return 'â€”';
  const diff = (new Date(co) - new Date(ci)) / 3600000;
  return diff > 0 ? diff.toFixed(2) + 'h' : 'â€”';
};

const WfBadge = ({ status }) => {
  const label = { present: 'Present', late: 'Late', absent: 'Absent', half_day: 'Half Day', on_leave: 'On Leave' };
  return <span className={`wf-badge ${status}`}>{label[status] || status}</span>;
};

const blankForm = () => ({ employee_id: '', date: new Date().toISOString().split('T')[0], status: 'present', notes: '' });

const AdminAttendance = () => {
  const [records, setRecords]           = useState([]);
  const { showSuccessNotification }     = useNotificationSystem();
  const [employees, setEmployees]       = useState([]);
  const [stats, setStats]               = useState({ present: 0, late: 0, absent: 0, total: 0 });
  const [loading, setLoading]           = useState(true);
  const [search, setSearch]             = useState('');
  const [dateFilter, setDateFilter]     = useState(new Date().toISOString().split('T')[0]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [showModal, setShowModal]       = useState(false);
  const [formData, setFormData]         = useState(blankForm());
  const [saving, setSaving]             = useState(false);
  const [error, setError]               = useState(null);

  const fetchAttendance = useCallback(async () => {
    setLoading(true);
    try {
      const params = dateFilter ? `?date=${dateFilter}` : '';
      const res = await apiService.get(`${API_ENDPOINTS.WORKFORCE.ATTENDANCE}${params}`);
      if (res.success) {
        const data = Array.isArray(res.data) ? res.data : (res.data?.data || []);
        setRecords(data);
        setStats({
          present: data.filter(r => r.status === 'present').length,
          late:    data.filter(r => r.status === 'late').length,
          absent:  data.filter(r => r.status === 'absent').length,
          total:   data.length,
        });
      }
    } catch { setError('Failed to load attendance records.'); }
    finally   { setLoading(false); }
  }, [dateFilter]);

  const fetchEmployees = useCallback(async () => {
    try {
      const res = await apiService.get(API_ENDPOINTS.WORKFORCE.EMPLOYEES);
      if (res.success) {
        const d = res.data?.data || res.data;
        setEmployees(Array.isArray(d) ? d : []);
      }
    } catch {}
  }, []);

  useEffect(() => { fetchAttendance(); }, [fetchAttendance]);
  useEffect(() => { fetchEmployees(); }, [fetchEmployees]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiService.post(API_ENDPOINTS.WORKFORCE.ATTENDANCE_MARK, formData);
      if (res.success) {
        showSuccessNotification('Attendance marked', 'Attendance record saved successfully.');
        setShowModal(false);
        fetchAttendance();
      }
      else setError(res.message || 'Failed to mark attendance.');
    } catch { setError('Failed to mark attendance.'); }
    finally { setSaving(false); }
  };

  const filtered = records.filter(r => {
    const name = r.employee?.user?.name || r.employee?.name || r.employee_name || '';
    return name.toLowerCase().includes(search.toLowerCase())
      && (statusFilter === 'all' || r.status === statusFilter);
  });

  return (
    <PageShell
      title="Attendance Management"
      subtitle="Track daily employee clock-in/out records"
      onRetry={fetchAttendance}
      headerRight={
        <div className="d-flex gap-2">
          <ResponsiveButton variant="outline-secondary" size="sm" onClick={fetchAttendance} title="Refresh">
            <FaSync />
          </ResponsiveButton>
          <ResponsiveButton variant="primary" size="sm" onClick={() => { setFormData(blankForm()); setShowModal(true); }}>
            <FaPlus style={{ marginRight: '.4rem' }} />Mark Attendance
          </ResponsiveButton>
        </div>
      }
    >
      {error && (
        <ResponsiveAlert show={true} onHide={() => setError(null)} message={error} type="danger" />
      )}
      <div className="wf-page">

        {/* Stats */}
        <AdminStatGrid
          stats={[
            { label: 'Present Today', value: stats.present, icon: FaCheckCircle, tone: 'success' },
            { label: 'Late',          value: stats.late,    icon: FaUserClock,   tone: 'warning' },
            { label: 'Absent',        value: stats.absent,  icon: FaTimesCircle, tone: 'danger' },
            { label: 'Total Records', value: stats.total,   icon: FaCalendarAlt, tone: 'info' },
          ]}
        />

        {/* Filter bar */}
        <AdminFilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search employee…"
          searchAriaLabel="Search attendance by employee"
        >
          <input type="date" className="wf-select" value={dateFilter} onChange={e => setDateFilter(e.target.value)} style={{ maxWidth: 160 }} />
          <select className="wf-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option value="all">All Status</option>
            {['present', 'late', 'absent', 'half_day', 'on_leave'].map(s => (
              <option key={s} value={s}>{s.replace('_', ' ')}</option>
            ))}
          </select>
        </AdminFilterBar>

        {/* Table */}
        <div className="wf-table-wrap">
          <table className="wf-table">
            <thead>
              <tr>
                <th>Employee</th><th>Date</th><th>Status</th>
                <th>Clock In</th><th>Clock Out</th><th>Hours</th><th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="wf-empty">Loading attendance recordsâ€¦</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7} className="wf-empty"><FaClock size={28} style={{ color: '#d1d5db', display: 'block', margin: '0 auto .5rem' }} />No attendance records found.</td></tr>
              ) : filtered.map((r, i) => (
                <tr key={r.id || i}>
                  <td className="wf-td-bold">{r.employee?.user?.name || r.employee?.name || r.employee_name || 'â€”'}</td>
                  <td>{fmtDate(r.date || r.created_at)}</td>
                  <td><WfBadge status={r.status} /></td>
                  <td>{fmtTime(r.clock_in || r.check_in)}</td>
                  <td>{fmtTime(r.clock_out || r.check_out)}</td>
                  <td>{calcHours(r.clock_in || r.check_in, r.clock_out || r.check_out)}</td>
                  <td className="wf-td-muted">{r.notes || 'â€”'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mark Attendance Modal */}
        <ResponsiveModal show={showModal} onHide={() => setShowModal(false)} centered>
          <ResponsiveModal.Header closeButton onHide={() => setShowModal(false)}>
            <ResponsiveModal.Title>
              <FaClock style={{ marginRight: '.5rem' }} />Mark Attendance
            </ResponsiveModal.Title>
          </ResponsiveModal.Header>
          <form onSubmit={handleSubmit}>
            <ResponsiveModal.Body>
              <div className="wf-form-row">
                <label className="wf-form-label">Employee *</label>
                <select className="wf-field-select" required value={formData.employee_id}
                  onChange={e => setFormData(p => ({ ...p, employee_id: e.target.value }))}>
                  <option value="">Select employee…</option>
                  {employees.map(emp => <option key={emp.id} value={emp.id}>{emp.user?.name || emp.name}</option>)}
                </select>
              </div>
              <div className="wf-form-row">
                <label className="wf-form-label">Date *</label>
                <input type="date" className="wf-field-input" required value={formData.date}
                  onChange={e => setFormData(p => ({ ...p, date: e.target.value }))} />
              </div>
              <div className="wf-form-row">
                <label className="wf-form-label">Status *</label>
                <select className="wf-field-select" required value={formData.status}
                  onChange={e => setFormData(p => ({ ...p, status: e.target.value }))}>
                  {['present', 'late', 'absent', 'half_day', 'on_leave'].map(s => (
                    <option key={s} value={s}>{s.replace('_', ' ')}</option>
                  ))}
                </select>
              </div>
              <div className="wf-form-row">
                <label className="wf-form-label">Notes</label>
                <textarea className="wf-field-textarea" rows={3} value={formData.notes}
                  onChange={e => setFormData(p => ({ ...p, notes: e.target.value }))}
                  placeholder="Optional notes…" />
              </div>
            </ResponsiveModal.Body>
            <ResponsiveModal.Footer>
              <ResponsiveButton variant="outline-secondary" size="sm" onClick={() => setShowModal(false)}>
                Cancel
              </ResponsiveButton>
              <ResponsiveButton variant="primary" size="md" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Mark Attendance'}
              </ResponsiveButton>
            </ResponsiveModal.Footer>
          </form>
        </ResponsiveModal>
      </div>
    </PageShell>
  );
};

export default AdminAttendance;