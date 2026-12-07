import React, { useEffect, useState, useCallback } from 'react';
import {
  FaStar, FaPlus, FaEdit, FaTrash,
  FaSync, FaChartLine, FaUserCheck, FaMedal,
} from 'react-icons/fa';
import apiService from '../../services/api.service';
import { API_ENDPOINTS } from '../../config/api';
import PageShell from '../../components/layout/PageShell';
import ResponsiveButton from '../../components/responsive/Button';
import ResponsiveForm from '../../components/responsive/Form';
import ResponsiveModal from '../../components/responsive/Modal';
import ResponsiveTable from '../../components/responsive/Table';
import ConfirmationDialog from '../../components/common/ConfirmationDialog';
import AdminStatGrid from './components/AdminStatGrid';
import AdminFilterBar from './components/AdminFilterBar';
import { useNotificationSystem } from '../../components/common/NotificationSystem';

const blankForm = () => ({
  employee_id: '', review_period_start: '', review_period_end: '',
  speed_score: '', quality_score: '', attendance_score: '',
  teamwork_score: '', customer_service_score: '', comments: '',
});

const ScoreBar = ({ score }) => {
  const pct = Math.min(100, Math.max(0, (parseFloat(score) || 0) * 20));
  const color = pct >= 80 ? 'var(--color-dark-green)' : pct >= 60 ? 'var(--color-warning)' : 'var(--color-danger)';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
      <div style={{ flex: 1, height: 7, background: '#f3f4f6', borderRadius: 99, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 99, transition: 'width .3s' }} />
      </div>
      <span style={{ fontSize: '.78rem', fontWeight: 700, color, minWidth: 28 }}>{parseFloat(score) ? Number(score).toFixed(1) : 'â€”'}</span>
    </div>
  );
};

const StarRating = ({ score }) => {
  const val = parseFloat(score) || 0;
  return (
    <span style={{ color: '#f59e0b', letterSpacing: 1 }}>
      {[1, 2, 3, 4, 5].map(i => (
        <FaStar key={i} style={{ opacity: i <= Math.round(val) ? 1 : .25 }} />
      ))}
    </span>
  );
};

const AdminPerformance = () => {
  const [reviews, setReviews]       = useState([]);
  const { showSuccessNotification } = useNotificationSystem();
  const [employees, setEmployees]   = useState([]);
  const [stats, setStats]           = useState({ total: 0, avgScore: 0, excellent: 0, needsImprovement: 0 });
  const [loading, setLoading]       = useState(true);
  const [search, setSearch]         = useState('');
  const [periodFilter, setPeriodFilter] = useState('');
  const [showModal, setShowModal]   = useState(false);
  const [selected, setSelected]     = useState(null);
  const [formData, setFormData]     = useState(blankForm());
  const [saving, setSaving]         = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [toDelete, setToDelete]     = useState(null);
  const [error, setError]           = useState(null);

  const fetchEmployees = useCallback(async () => {
    try {
      const res = await apiService.get(API_ENDPOINTS.WORKFORCE.EMPLOYEES);
      if (res.success) setEmployees(Array.isArray(res.data) ? res.data : (res.data?.data || []));
    } catch { /* non-fatal */ }
  }, []);

  const fetchReviews = useCallback(async () => {
    setLoading(true);
    try {
      let query = '';
      if (periodFilter) {
        const [yr, mo] = periodFilter.split('-').map(Number);
        const startDate = `${periodFilter}-01`;
        const endDate = new Date(yr, mo, 0).toISOString().slice(0, 10);
        query = `?start_date=${startDate}&end_date=${endDate}`;
      }
      const res = await apiService.get(`${API_ENDPOINTS.WORKFORCE.PERFORMANCE_REVIEWS}${query}`);
      if (res.success) {
        const d = Array.isArray(res.data) ? res.data : (res.data?.data || []);
        setReviews(d);
        const scores = d.map(r => parseFloat(r.overall_score)).filter(Boolean);
        const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
        setStats({
          total:             d.length,
          avgScore:          avg.toFixed(1),
          excellent:         d.filter(r => parseFloat(r.overall_score) >= 4).length,
          needsImprovement:  d.filter(r => parseFloat(r.overall_score) < 3 && r.overall_score).length,
        });
      }
    } catch { setError('Failed to load performance reviews.'); }
    finally { setLoading(false); }
  }, [periodFilter]);

  useEffect(() => { fetchReviews(); fetchEmployees(); }, [fetchReviews, fetchEmployees]);

  const openAdd  = () => { setSelected(null); setFormData(blankForm()); setShowModal(true); };
  const openEdit = (review) => {
    setSelected(review);
    setFormData({
      employee_id:            review.employee_id || '',
      review_period_start:    review.review_period_start ? String(review.review_period_start).slice(0, 10) : '',
      review_period_end:      review.review_period_end ? String(review.review_period_end).slice(0, 10) : '',
      speed_score:            review.speed_score ?? '',
      quality_score:          review.quality_score ?? '',
      attendance_score:       review.attendance_score ?? '',
      teamwork_score:         review.teamwork_score ?? '',
      customer_service_score: review.customer_service_score ?? '',
      comments:               review.comments || '',
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        employee_id:            formData.employee_id,
        review_period_start:    formData.review_period_start,
        review_period_end:      formData.review_period_end,
        speed_score:            parseFloat(formData.speed_score) || 0,
        quality_score:          parseFloat(formData.quality_score) || 0,
        attendance_score:       parseFloat(formData.attendance_score) || 0,
        teamwork_score:         parseFloat(formData.teamwork_score) || 0,
        customer_service_score: parseFloat(formData.customer_service_score) || 0,
        comments:               formData.comments || null,
      };
      const res = selected
        ? await apiService.put(API_ENDPOINTS.WORKFORCE.PERFORMANCE_REVIEW_DETAIL(selected.id), payload)
        : await apiService.post(API_ENDPOINTS.WORKFORCE.PERFORMANCE_REVIEWS, payload);
      if (res.success) {
        showSuccessNotification(selected ? 'Review updated' : 'Review added', 'Performance review saved successfully.');
        setShowModal(false);
        fetchReviews();
      }
      else setError(res.message || 'Save failed.');
    } catch (err) { setError(err?.response?.data?.message || 'Failed to save review.'); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    try {
      await apiService.delete(API_ENDPOINTS.WORKFORCE.PERFORMANCE_REVIEW_DETAIL(toDelete.id));
      showSuccessNotification('Review deleted', 'Performance review removed.');
      setShowDelete(false); setToDelete(null); fetchReviews();
    } catch { setError('Failed to delete review.'); }
  };

  const field = k => ({
    value: formData[k],
    onChange: e => setFormData(p => ({ ...p, [k]: e.target.value })),
  });

  const empName = id => {
    const e = employees.find(e => String(e.id) === String(id));
    return e ? (e.user?.name || e.name || `#${id}`) : id ? `#${id}` : 'â€”';
  };

  const filtered = reviews.filter(r => {
    const q = search.toLowerCase();
    const periodText = `${r.review_period_start || ''} ${r.review_period_end || ''}`.toLowerCase();
    return empName(r.employee_id).toLowerCase().includes(q) || periodText.includes(q);
  });

  return (
    <PageShell
      title="Performance Reviews"
      subtitle="Track and manage employee performance"
      error={error}
      onRetry={fetchReviews}
      headerRight={
        <div className="d-flex gap-2">
          <ResponsiveButton variant="outline-secondary" size="sm" onClick={fetchReviews} title="Refresh">
            <FaSync />
          </ResponsiveButton>
          <ResponsiveButton variant="primary" size="sm" onClick={openAdd}>
            <FaPlus style={{ marginRight: '.4rem' }} />Add Review
          </ResponsiveButton>
        </div>
      }
    >
      <div className="wf-page">

        {/* Stats */}
        <AdminStatGrid
          stats={[
            { label: 'Total Reviews',     value: stats.total,            icon: FaChartLine, tone: 'info' },
            { label: 'Avg. Score',        value: `${stats.avgScore}/5`,  icon: FaStar,      tone: 'warning' },
            { label: 'Excellent (≥4)',    value: stats.excellent,        icon: FaMedal,     tone: 'success' },
            { label: 'Needs Improvement', value: stats.needsImprovement, icon: FaUserCheck, tone: 'danger' },
          ]}
        />

        {/* Filter bar */}
        <AdminFilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by employee or period…"
          searchAriaLabel="Search performance reviews"
        >
          <input
            type="month"
            className="wf-select"
            value={periodFilter}
            onChange={e => setPeriodFilter(e.target.value)}
            style={{ cursor: 'pointer' }}
            title="Filter by period"
          />
          {periodFilter && (
            <ResponsiveButton variant="outline-secondary" size="sm" onClick={() => setPeriodFilter('')}>
              Clear
            </ResponsiveButton>
          )}
        </AdminFilterBar>

        {/* Table */}
        <ResponsiveTable responsive hover className="wf-table">
          <thead className="table-light">
            <tr>
              <th>Employee</th><th>Period</th><th>Overall</th>
              <th>Attendance</th><th>Quality</th><th>Teamwork</th>
              <th>Rating</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="text-center fw-light py-4">Loading reviewsâ€¦</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={8} className="text-center fw-light py-4"><FaChartLine size={28} style={{ color: '#d1d5db', display: 'block', margin: '0 auto .5rem' }} />No reviews found.</td></tr>
            ) : filtered.map(review => (
              <tr key={review.id}>
                <td className="fw-bold">{empName(review.employee_id)}</td>
                <td className="text-muted">
                  {review.review_period_start && review.review_period_end
                    ? `${String(review.review_period_start).slice(0, 10)} â€“ ${String(review.review_period_end).slice(0, 10)}`
                    : (review.review_period || 'â€”')}
                </td>
                <td style={{ minWidth: 130 }}><ScoreBar score={review.overall_score} /></td>
                <td style={{ minWidth: 110 }}><ScoreBar score={review.attendance_score ?? review.punctuality_score} /></td>
                <td style={{ minWidth: 100 }}><ScoreBar score={review.quality_score} /></td>
                <td style={{ minWidth: 100 }}><ScoreBar score={review.teamwork_score} /></td>
                <td><StarRating score={review.overall_score} /></td>
                <td>
                  <div className="d-flex gap-2">
                    <ResponsiveButton variant="outline-secondary" size="sm" className="me-1" title="Edit" onClick={() => openEdit(review)}>
                      <FaEdit />
                    </ResponsiveButton>
                    <ResponsiveButton variant="outline-danger" size="sm" title="Delete" onClick={() => { setToDelete(review); setShowDelete(true); }}>
                      <FaTrash />
                    </ResponsiveButton>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </ResponsiveTable>

        {/* Add/Edit Modal */}
        {showModal && (
          <ResponsiveModal show={showModal} onHide={() => setShowModal(false)} centered={true} size="lg">
            <ResponsiveModal.Header closeButton>
              <ResponsiveModal.Title>
                <FaChartLine className="me-2" />{selected ? 'Edit Review' : 'Add Review'}
              </ResponsiveModal.Title>
            </ResponsiveModal.Header>
            <form onSubmit={handleSubmit}>
              <ResponsiveModal.Body>
                <div className="wf-form-row wf-2col">
                  <div>
                    <ResponsiveForm.Label className="wf-form-label">Employee *</ResponsiveForm.Label>
                    <ResponsiveForm.Control
                      type="select"
                      required
                      {...field('employee_id')}
                    >
                      <option value="">Select employeeâ€¦</option>
                      {employees.map(e => <option key={e.id} value={e.id}>{e.user?.name || e.name}</option>)}
                    </ResponsiveForm.Control>
                  </div>
                  <div className="wf-form-row wf-2col" style={{ marginBottom: 0 }}>
                    <div>
                      <ResponsiveForm.Label className="wf-form-label">Period Start *</ResponsiveForm.Label>
                      <ResponsiveForm.Control type="date" required {...field('review_period_start')} />
                    </div>
                    <div>
                      <ResponsiveForm.Label className="wf-form-label">Period End *</ResponsiveForm.Label>
                      <ResponsiveForm.Control type="date" required {...field('review_period_end')} />
                    </div>
                  </div>
                </div>
                <div className="wf-form-row wf-2col">
                  <div>
                    <ResponsiveForm.Label className="wf-form-label">Speed Score (0-5) *</ResponsiveForm.Label>
                    <ResponsiveForm.Control type="number" min="0" max="5" step="0.1" required className="wf-field-input" placeholder="e.g. 4.5" {...field('speed_score')} />
                  </div>
                  <div>
                    <ResponsiveForm.Label className="wf-form-label">Attendance Score (0-5) *</ResponsiveForm.Label>
                    <ResponsiveForm.Control type="number" min="0" max="5" step="0.1" required className="wf-field-input" placeholder="e.g. 4.5" {...field('attendance_score')} />
                  </div>
                </div>
                <div className="wf-form-row wf-2col">
                  <div>
                    <ResponsiveForm.Label className="wf-form-label">Quality Score (0-5) *</ResponsiveForm.Label>
                    <ResponsiveForm.Control type="number" min="0" max="5" step="0.1" required className="wf-field-input" placeholder="e.g. 4.0" {...field('quality_score')} />
                  </div>
                  <div>
                    <ResponsiveForm.Label className="wf-form-label">Teamwork Score (0-5) *</ResponsiveForm.Label>
                    <ResponsiveForm.Control type="number" min="0" max="5" step="0.1" required className="wf-field-input" placeholder="e.g. 4.5" {...field('teamwork_score')} />
                  </div>
                </div>
                <div className="wf-form-row">
                  <ResponsiveForm.Label className="wf-form-label">Customer Service Score (0-5) *</ResponsiveForm.Label>
                  <ResponsiveForm.Control type="number" min="0" max="5" step="0.1" required className="wf-field-input" placeholder="e.g. 4.5" {...field('customer_service_score')} />
                </div>
                <div className="wf-form-row">
                  <ResponsiveForm.Label className="wf-form-label">Comments</ResponsiveForm.Label>
                  <ResponsiveForm.Control
                    type="textarea"
                    rows={3}
                    placeholder="Performance notes and commentsâ€¦"
                    {...field('comments')}
                  />
                </div>
              </ResponsiveModal.Body>
              <ResponsiveModal.Footer>
                <ResponsiveButton variant="outline-secondary" size="sm" onClick={() => setShowModal(false)}>
                  Cancel
                </ResponsiveButton>
                <ResponsiveButton variant="primary" size="sm" type="submit" disabled={saving}>
                  {saving ? 'Savingâ€¦' : selected ? 'Update Review' : 'Add Review'}
                </ResponsiveButton>
              </ResponsiveModal.Footer>
            </form>
          </ResponsiveModal>
        )}

        {/* Delete Confirm */}
        <ConfirmationDialog
          show={!!(showDelete && toDelete)}
          onHide={() => setShowDelete(false)}
          onConfirm={handleDelete}
          title="Delete Review"
          message={toDelete ? `Delete performance review for ${empName(toDelete.employee_id)}?` : ''}
          confirmText="Delete"
          variant="danger"
        />
      </div>
    </PageShell>
  );
};

export default AdminPerformance;
