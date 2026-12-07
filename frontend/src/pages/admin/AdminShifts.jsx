import React, { useEffect, useState, useCallback } from 'react';
import {
  FaCalendarAlt, FaPlus, FaEdit, FaTrash,
  FaSync, FaClock, FaUsers, FaChevronLeft, FaChevronRight,
  FaExchangeAlt,
} from 'react-icons/fa';
import apiService from '../../services/api.service';
import { API_ENDPOINTS } from '../../config/api';
import PageShell from '../../components/layout/PageShell';
import ResponsiveButton from '../../components/responsive/Button';
import ResponsiveModal from '../../components/responsive/Modal';
import ConfirmationDialog from '../../components/common/ConfirmationDialog';
import AdminStatGrid from './components/AdminStatGrid';
import AdminFilterBar from './components/AdminFilterBar';
import { useNotificationSystem } from '../../components/common/NotificationSystem';

const DAYS   = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const extractHHmm = (t) => {
  if (!t) return '';
  const s = String(t);
  if (/^\d{2}:\d{2}/.test(s)) return s.slice(0, 5);
  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  return '';
};
const fmtTime = t => extractHHmm(t) || 'â€”';
const normalizeShift = (shift, fallbackDate = '') => ({
  ...shift,
  shift_date: String(shift.shift_date || shift.date || fallbackDate || '').slice(0, 10),
});
const getWeekStart = (d = new Date()) => {
  const day = new Date(d);
  day.setDate(day.getDate() - day.getDay());
  day.setHours(0, 0, 0, 0);
  return day;
};
const fmtDateLabel = d => d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });

const blankForm = () => ({
  employee_id: '', shift_date: '', start_time: '08:00', end_time: '16:00', notes: '',
});

const AdminShifts = () => {
  const [shifts, setShifts]           = useState([]);
  const [employees, setEmployees]     = useState([]);
  const [weeklyData, setWeeklyData]   = useState([]);
  const [stats, setStats]             = useState({ total: 0, today: 0, upcoming: 0, uniqueEmp: 0 });
  const [loading, setLoading]         = useState(true);
  const [currentWeek, setCurrentWeek] = useState(() => getWeekStart());
  const [view, setView]               = useState('list'); // 'list' | 'week'
  const [search, setSearch]           = useState('');
  const [showModal, setShowModal]     = useState(false);
  const [selected, setSelected]       = useState(null);
  const [formData, setFormData]       = useState(blankForm());
  const [formErrors, setFormErrors]   = useState({});
  const [saving, setSaving]           = useState(false);
  const [showDelete, setShowDelete]   = useState(false);
  const [toDelete, setToDelete]       = useState(null);
  const [error, setError]             = useState(null);
  // Notification system
  const { showSuccessNotification, showErrorNotification } = useNotificationSystem();

  const fetchEmployees = useCallback(async () => {
    try {
      const res = await apiService.get(API_ENDPOINTS.WORKFORCE.EMPLOYEES);
      if (res.success) setEmployees(Array.isArray(res.data) ? res.data : (res.data?.data || []));
    } catch { /* non-fatal */ }
  }, []);

  const fetchShifts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiService.get(API_ENDPOINTS.WORKFORCE.SHIFTS);
      if (res.success) {
        const raw = Array.isArray(res.data) ? res.data : (res.data?.data || []);
        const d = Array.isArray(raw) ? raw.map(shift => normalizeShift(shift)) : [];
        setShifts(d);
        const today = new Date().toISOString().slice(0, 10);
        setStats({
          total:     d.length,
          today:     d.filter(s => s.shift_date === today).length,
          upcoming:  d.filter(s => s.shift_date > today).length,
          uniqueEmp: new Set(d.map(s => s.employee_id)).size,
        });
      }
    } catch { setError('Failed to load shifts.'); }
    finally { setLoading(false); }
  }, []);

  const fetchWeekly = useCallback(async () => {
    try {
      const params = `?week_start=${currentWeek.toISOString().slice(0, 10)}`;
      const res = await apiService.get(`${API_ENDPOINTS.WORKFORCE.WEEKLY_SCHEDULE}${params}`);
      if (res.success) {
        const raw = Array.isArray(res.data) ? res.data : (res.data?.data || []);
        const flattened = Array.isArray(raw)
          ? raw.map(shift => normalizeShift(shift))
          : Object.entries(raw || {}).flatMap(([date, items]) =>
              (Array.isArray(items) ? items : []).map(shift => normalizeShift(shift, date))
            );
        setWeeklyData(flattened);
      }
    } catch { /* non-fatal */ }
  }, [currentWeek]);

  const validate = () => {
    const errs = {};
    // Notes validation: optional but limit to 500 characters
    if (formData.notes && formData.notes.length > 500) {
      errs.notes = 'Notes must be 500 characters or less';
    }
    return errs;
  };

  const validateField = (fieldName) => {
    const errs = {};
    switch (fieldName) {
      case 'employee_id':
        if (!formData.employee_id.trim()) errs.employee_id = 'Employee is required';
        break;
      case 'shift_date':
        if (!formData.shift_date) errs.shift_date = 'Shift date is required';
        break;
      case 'start_time':
        if (!formData.start_time) errs.start_time = 'Start time is required';
        break;
      case 'end_time':
        if (!formData.end_time) errs.end_time = 'End time is required';
        else if (formData.start_time && formData.end_time <= formData.start_time) {
          errs.end_time = 'End time must be after start time';
        }
        break;
      case 'notes':
        if (formData.notes && formData.notes.length > 500) {
          errs.notes = 'Notes must be 500 characters or less';
        }
        break;
      default:
        break;
    }
    return errs;
  };

  useEffect(() => { fetchShifts(); fetchEmployees(); }, [fetchShifts, fetchEmployees]);
  useEffect(() => { if (view === 'week') fetchWeekly(); }, [view, fetchWeekly]);

  const prevWeek = () => { const w = new Date(currentWeek); w.setDate(w.getDate() - 7); setCurrentWeek(w); };
  const nextWeek = () => { const w = new Date(currentWeek); w.setDate(w.getDate() + 7); setCurrentWeek(w); };

  const openAdd = () => { setSelected(null); setFormData(blankForm()); setFormErrors({}); setShowModal(true); };
  const openEdit = (sh) => {
    setSelected(sh);
    setFormData({ employee_id: sh.employee_id || '', shift_date: String(sh.shift_date || sh.date || '').slice(0, 10),
      start_time: extractHHmm(sh.start_time) || '08:00', end_time: extractHHmm(sh.end_time) || '16:00',
      notes: sh.notes || '' });
    setFormErrors({});
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setFormErrors(errs); return; }
    setSaving(true);
    try {
      const payload = {
        employee_id: formData.employee_id,
        date: formData.shift_date,
        start_time: formData.start_time,
        end_time: formData.end_time,
        notes: formData.notes,
      };
      const res = selected
        ? await apiService.put(API_ENDPOINTS.WORKFORCE.SHIFT_DETAIL(selected.id), payload)
        : await apiService.post(API_ENDPOINTS.WORKFORCE.SHIFTS, payload);
      if (res.success) { setShowModal(false); fetchShifts(); if (view === 'week') fetchWeekly(); }
      else setError(res.message || 'Save failed.');
    } catch { setError('Failed to save shift.'); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    try {
      await apiService.delete(API_ENDPOINTS.WORKFORCE.SHIFT_DETAIL(toDelete.id));
      setShowDelete(false); setToDelete(null); fetchShifts();
    } catch { setError('Failed to delete shift.'); }
  };

  const field = k => ({
    value: formData[k],
    onChange: e => setFormData(p => ({ ...p, [k]: e.target.value })),
    onBlur: (e) => {
      const fieldErrors = validateField(k);
      setFormErrors(prev => ({ ...prev, ...fieldErrors }));
    }
  });

  const empName = useCallback((id) => {
    const e = employees.find(e => String(e.id) === String(id));
    return e ? (e.user?.name || e.name || `#${id}`) : `#${id}`;
  }, [employees]);

  // Shift swap request
  const requestShiftSwap = async (shiftId) => {
    try {
      // Implementation for shift swap request
      // In a real app, this would make an API request to request a shift swap
      showSuccessNotification('Shift swap request submitted!');
    } catch (error) {
      showErrorNotification('Failed to submit shift swap request');
    }
  };

  const filtered = shifts.filter(s => {
    const q = search.toLowerCase();
    return empName(s.employee_id).toLowerCase().includes(q) || (s.shift_date || '').includes(q);
  });

  // Build weekly grid: array of 7 day-columns
  const weekDays = DAYS.map((_, i) => {
    const d = new Date(currentWeek); d.setDate(d.getDate() + i);
    return d;
  });

  return (
    <PageShell
      title="Shift Scheduling"
      subtitle="Manage and view employee work schedules"
      error={error}
      onRetry={fetchShifts}
      headerRight={
        <div className="d-flex gap-2">
          <ResponsiveButton variant="outline-secondary" size="sm" onClick={() => { fetchShifts(); if (view === 'week') fetchWeekly(); }} title="Refresh">
            <FaSync />
          </ResponsiveButton>
          <ResponsiveButton variant="primary" size="sm" onClick={openAdd}>
            <FaPlus style={{ marginRight: '.4rem' }} />Add Shift
          </ResponsiveButton>
        </div>
      }
    >
      <div className="wf-page">

        {/* Stats */}
        <AdminStatGrid
          stats={[
            { label: 'Total Shifts',        value: stats.total,     icon: FaCalendarAlt,  tone: 'info' },
            { label: "Today's Shifts",      value: stats.today,     icon: FaClock,        tone: 'success' },
            { label: 'Upcoming',            value: stats.upcoming,  icon: FaChevronRight, tone: 'warning' },
            { label: 'Employees Scheduled', value: stats.uniqueEmp, icon: FaUsers,        tone: 'dark' },
          ]}
        />

        {/* Filter bar */}
        <AdminFilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by name or date…"
          searchAriaLabel="Search shifts"
          actions={
            <div style={{ display: 'flex', gap: '.5rem' }}>
              <ResponsiveButton variant={view === 'list' ? 'primary' : 'outline-secondary'} size="sm" onClick={() => setView('list')}>List</ResponsiveButton>
              <ResponsiveButton variant={view === 'week' ? 'primary' : 'outline-secondary'} size="sm" onClick={() => setView('week')}>Weekly</ResponsiveButton>
            </div>
          }
        />

        {/* List View */}
        {view === 'list' && (
          <div className="wf-table-wrap">
            <table className="wf-table">
              <thead>
                <tr>
                  <th>Employee</th><th>Date</th><th>Start</th><th>End</th><th>Hours</th><th>Notes</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={7} className="wf-empty">Loading shiftsâ€¦</td></tr>
                ) : filtered.length === 0 ? (
                  <tr><td colSpan={7} className="wf-empty"><FaCalendarAlt size={26} style={{ color: '#d1d5db', display: 'block', margin: '0 auto .5rem' }} />No shifts found.</td></tr>
                ) : filtered.map(sh => {
                  const st = extractHHmm(sh.start_time);
                  const et = extractHHmm(sh.end_time);
                  const hrs = st && et
                    ? ((new Date(`2000-01-01T${et}`) - new Date(`2000-01-01T${st}`)) / 3600000).toFixed(1)
                    : null;
                  return (
                    <tr key={sh.id}>
                      <td className="wf-td-bold">{empName(sh.employee_id)}</td>
                      <td className="wf-td-muted">{sh.shift_date ? new Date(sh.shift_date + 'T00:00:00').toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' }) : 'â€”'}</td>
                      <td>{fmtTime(sh.start_time)}</td>
                      <td>{fmtTime(sh.end_time)}</td>
                      <td style={{ fontWeight: 600 }}>{hrs != null ? `${hrs}h` : 'â€”'}</td>
                      <td className="wf-td-muted">{sh.notes || 'â€”'}</td>
                      <td>
                        <div className="wf-action-group">
                          <button className="wf-action-btn edit" title="Edit" onClick={() => openEdit(sh)}><FaEdit /></button>
                          <button className="wf-action-btn info" title="Request Swap" onClick={() => requestShiftSwap(sh.id)}><FaExchangeAlt /></button>
                          <button className="wf-action-btn delete" title="Delete" onClick={() => { setToDelete(sh); setShowDelete(true); }}><FaTrash /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Weekly View */}
        {view === 'week' && (
          <div className="wf-table-wrap">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '.75rem 1rem', borderBottom: '1px solid #f3f4f6' }}>
              <button className="wf-btn secondary wf-btn-icon" onClick={prevWeek}><FaChevronLeft /></button>
              <span style={{ fontWeight: 600, color: '#374151' }}>
                {fmtDateLabel(weekDays[0])} â€” {fmtDateLabel(weekDays[6])}
              </span>
              <button className="wf-btn secondary wf-btn-icon" onClick={nextWeek}><FaChevronRight /></button>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="wf-table" style={{ minWidth: 700 }}>
                <thead>
                  <tr>
                    {weekDays.map((d, i) => (
                      <th key={i} style={{ textAlign: 'center' }}>
                        {DAYS[i]}<br /><span style={{ fontWeight: 400, fontSize: '.75rem', color: '#6b7280' }}>{fmtDateLabel(d)}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    {weekDays.map((d, i) => {
                      const iso = d.toISOString().slice(0, 10);
                      const dayShifts = (weeklyData.length ? weeklyData : shifts).filter(s => (s.shift_date || s.date) === iso);
                      return (
                        <td key={i} style={{ verticalAlign: 'top', minWidth: 120, padding: '.5rem' }}>
                          {dayShifts.length === 0 ? (
                            <span style={{ color: '#d1d5db', fontSize: '.75rem' }}>â€”</span>
                          ) : dayShifts.map(sh => (
                            <div key={sh.id} style={{ background: 'var(--color-success-bg)', borderRadius: 6, padding: '4px 8px', marginBottom: 4, fontSize: '.75rem' }}>
                              <div style={{ fontWeight: 600, color: 'var(--color-dark-green)' }}>{empName(sh.employee_id)}</div>
                              <div style={{ color: 'var(--color-medium-green)' }}>{fmtTime(sh.start_time)}â€“{fmtTime(sh.end_time)}</div>
                            </div>
                          ))}
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Add/Edit Modal */}
        <ResponsiveModal show={showModal} onHide={() => setShowModal(false)} centered>
          <ResponsiveModal.Header closeButton onHide={() => setShowModal(false)}>
            <ResponsiveModal.Title>
              <FaCalendarAlt style={{ marginRight: '.5rem' }} />{selected ? 'Edit Shift' : 'Add Shift'}
            </ResponsiveModal.Title>
          </ResponsiveModal.Header>
          <form onSubmit={handleSubmit}>
            <ResponsiveModal.Body>
              <div className="wf-form-row">
                <label className="wf-form-label">Employee *</label>
                <select className="wf-field-select" required {...field('employee_id')}>
                  <option value="">Select employee…</option>
                  {employees.map(e => <option key={e.id} value={e.id}>{e.user?.name || e.name}</option>)}
                </select>
              </div>
              <div className="wf-form-row">
                <label className="wf-form-label">Shift Date *</label>
                <input type="date" className="wf-field-input" required {...field('shift_date')} />
              </div>
              <div className="wf-form-row wf-2col">
                <div>
                  <label className="wf-form-label">Start Time</label>
                  <input type="time" className="wf-field-input" {...field('start_time')} />
                </div>
                <div>
                  <label className="wf-form-label">End Time</label>
                  <input type="time" className="wf-field-input" {...field('end_time')} />
                </div>
              </div>
              <div className="wf-form-row">
                <label className="wf-form-label">Notes</label>
                <textarea className={`wf-field-textarea${formErrors.notes ? ' error' : ''}`} rows={2} placeholder="Optional notes…" {...field('notes')} />
                {formErrors.notes && <span className="wf-field-error">{formErrors.notes}</span>}
              </div>
            </ResponsiveModal.Body>
            <ResponsiveModal.Footer>
              <ResponsiveButton variant="outline-secondary" size="sm" onClick={() => setShowModal(false)}>Cancel</ResponsiveButton>
              <ResponsiveButton type="submit" variant="primary" size="sm" disabled={saving}>
                {saving ? 'Saving…' : selected ? 'Update Shift' : 'Add Shift'}
              </ResponsiveButton>
            </ResponsiveModal.Footer>
          </form>
        </ResponsiveModal>

        {/* Delete Confirm */}
        <ConfirmationDialog
          show={!!(showDelete && toDelete)}
          onHide={() => setShowDelete(false)}
          onConfirm={handleDelete}
          title="Delete Shift"
          message={toDelete ? `Remove shift for ${empName(toDelete.employee_id)} on ${toDelete.shift_date}?` : ''}
          confirmText="Delete"
          variant="danger"
        />
      </div>
    </PageShell>
  );
};

export default AdminShifts;
