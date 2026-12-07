import React, { useState } from 'react';
import PropTypes from 'prop-types';
import {
  FaCheckCircle, FaCalendarAlt, FaSearch, FaDownload,
  FaEye, FaClock, FaMoneyBillWave, FaSync, FaTimes,
  FaSpinner, FaChevronLeft, FaChevronRight,
} from 'react-icons/fa';
import {
  ResponsiveButton,
  ResponsiveContainer,
  ResponsiveModal,
  ResponsiveTable,
} from '../responsive';
import PortalPageHeader from './PortalPageHeader';
import './CompletedOrdersView.css';

const fmtCurrency = (n) =>
  `₱${parseFloat(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`;

const TYPE_MAP = {
  dine_in:  { cls: 'dine_in',  label: 'Dine In' },
  take_out: { cls: 'take_out', label: 'Take Out' },
  delivery: { cls: 'delivery', label: 'Delivery' },
};

export const calcAvgPrepTime = (orders) => {
  const valid = orders.filter((o) => o.created_at && o.completed_at);
  if (!valid.length) return 'N/A';
  const avg =
    valid.reduce((sum, o) => sum + (new Date(o.completed_at) - new Date(o.created_at)), 0) /
    valid.length;
  const mins = Math.round(avg / 60000);
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins} min`;
};

const CompletedOrdersView = ({
  title,
  subtitle,
  orders,
  loading,
  refreshing,
  selectedDate,
  onDateChange,
  searchTerm,
  onSearchChange,
  currentPage,
  totalPages,
  totalCount,
  onPageChange,
  onRefresh,
  csvFilenamePrefix = 'completed-orders',
  stats = null,
  onTouchStart,
  onTouchMove,
  onTouchEnd,
}) => {
  const [detailOrder, setDetailOrder] = useState(null);

  const filtered = orders.filter((o) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.trim().toLowerCase();
    const orderNum = String(o.order_number || o.id || '').toLowerCase();
    const customer = String(o.user?.name || o.customer_name || '').toLowerCase();
    const items = o.order_items || o.orderItems || [];
    const itemMatch = items.some((i) =>
      String(i?.product?.name || i?.product_name || '').toLowerCase().includes(q)
    );
    return orderNum.includes(q) || customer.includes(q) || itemMatch;
  });

  const computedTotalCount = stats?.total_orders ?? totalCount ?? filtered.length;
  const computedRevenue =
    stats?.total_revenue ?? filtered.reduce((s, o) => s + parseFloat(o.total_amount || 0), 0);
  const computedAvgPrep = stats?.avg_prep_time ?? calcAvgPrepTime(filtered);

  const handleExportCSV = () => {
    const headers = ['Order Number', 'Customer', 'Type', 'Items', 'Total (PHP)', 'Completed At', 'Prep Time'];
    const rows = filtered.map((o) => {
      const prepMs = o.created_at && o.completed_at
        ? new Date(o.completed_at) - new Date(o.created_at)
        : null;
      const items = (o.order_items || o.orderItems || [])
        .map((i) => `${i.quantity}x ${i.product?.name || i.product_name || 'Item'}`)
        .join('; ');
      return [
        String(o.order_number || o.id).replace(/"/g, '""'),
        String(o.user?.name || o.customer_name || 'Guest').replace(/"/g, '""'),
        String(TYPE_MAP[o.order_type]?.label || o.order_type || '').replace(/"/g, '""'),
        items.replace(/"/g, '""'),
        parseFloat(o.total_amount || 0).toFixed(2),
        o.completed_at ? new Date(o.completed_at).toLocaleString().replace(/"/g, '""') : '',
        prepMs !== null ? `${Math.round(prepMs / 60000)} min` : 'N/A',
      ];
    });
    const csv = [headers, ...rows].map((r) => r.map((f) => `"${f}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), {
      href: url,
      download: `${csvFilenamePrefix}-${selectedDate}.csv`,
    });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <ResponsiveContainer
      className="cov-page"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      <PortalPageHeader
        icon={FaCheckCircle}
        title={title}
        subtitle={subtitle}
        actions={
          <>
            <ResponsiveButton
              variant="outline-secondary"
              size="sm"
              className="cov-touch-btn"
              onClick={onRefresh}
              disabled={refreshing}
            >
              <FaSync className={refreshing ? 'cov-spin me-1' : 'me-1'} aria-hidden="true" />
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </ResponsiveButton>
            <ResponsiveButton
              variant="primary"
              size="sm"
              className="cov-touch-btn"
              onClick={handleExportCSV}
              disabled={filtered.length === 0}
            >
              <FaDownload className="me-1" aria-hidden="true" />
              Export CSV
            </ResponsiveButton>
          </>
        }
      />

      {/* KPI Strip */}
      <div className="cov-stat-grid">
        <div className="cov-stat-card">
          <div className="cov-stat-icon success"><FaCheckCircle /></div>
          <div>
            <div className="cov-stat-value">{computedTotalCount}</div>
            <div className="cov-stat-label">Orders Completed</div>
          </div>
        </div>
        <div className="cov-stat-card">
          <div className="cov-stat-icon brand"><FaMoneyBillWave /></div>
          <div>
            <div className="cov-stat-value">{fmtCurrency(computedRevenue)}</div>
            <div className="cov-stat-label">Total Revenue</div>
          </div>
        </div>
        <div className="cov-stat-card">
          <div className="cov-stat-icon info"><FaClock /></div>
          <div>
            <div className="cov-stat-value">{computedAvgPrep}</div>
            <div className="cov-stat-label">Avg Prep Time</div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="cov-filter-bar">
        <div className="cov-date-field">
          <label htmlFor="cov-date-input" className="cov-date-label">
            <FaCalendarAlt aria-hidden="true" /> Date
          </label>
          <input
            id="cov-date-input"
            type="date"
            className="cov-date-input"
            value={selectedDate}
            onChange={(e) => onDateChange(e.target.value)}
          />
        </div>

        <div className="cov-search-wrap">
          <FaSearch className="cov-search-icon" aria-hidden="true" />
          <input
            type="text"
            className="cov-search-input"
            placeholder="Search by order #, customer, or item…"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search completed orders"
          />
          {searchTerm && (
            <button
              type="button"
              className="cov-search-clear"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
            >
              <FaTimes />
            </button>
          )}
        </div>
      </div>

      {/* Table Card */}
      <div className="cov-table-card">
        <div className="cov-table-head">
          <h2>
            Completed Orders <span className="cov-table-date">– {selectedDate}</span>
          </h2>
          <span className="cov-table-count">
            {filtered.length}{computedTotalCount !== filtered.length ? ` of ${computedTotalCount} total` : ' orders'}
          </span>
        </div>

        {loading ? (
          <div className="cov-empty">
            <FaSpinner className="cov-spin" size={28} />
            <p>Loading completed orders…</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="cov-empty">
            <FaCheckCircle size={32} />
            <h3>No completed orders found</h3>
            <p>{searchTerm ? 'Try adjusting your search terms.' : 'No orders were completed on this date.'}</p>
          </div>
        ) : (
          <div className="cov-table-wrap">
            <ResponsiveTable>
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Type</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Completed At</th>
                  <th>Prep Time</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((order) => {
                  const typeInfo = TYPE_MAP[order.order_type] || { cls: 'take_out', label: order.order_type || '—' };
                  const prepMs = order.created_at && order.completed_at
                    ? new Date(order.completed_at) - new Date(order.created_at)
                    : null;
                  const prepMin = prepMs !== null ? Math.round(prepMs / 60000) : null;
                  const orderItems = order.order_items || order.orderItems || [];
                  return (
                    <tr key={order.id}>
                      <td><span className="cov-order-num">#{order.order_number || order.id}</span></td>
                      <td>{order.user?.name || order.customer_name || 'Guest'}</td>
                      <td><span className={`cov-type-chip ${typeInfo.cls}`}>{typeInfo.label}</span></td>
                      <td>
                        <div className="cov-items-preview">
                          {orderItems.slice(0, 2).map((item, i) => (
                            <span key={item.id || i}>
                              {item.quantity}× {item.product?.name || item.product_name || 'Item'}
                              {i < Math.min(orderItems.length, 2) - 1 && ', '}
                            </span>
                          ))}
                          {orderItems.length > 2 && (
                            <span className="cov-more-items"> +{orderItems.length - 2} more</span>
                          )}
                        </div>
                      </td>
                      <td className="cov-total-cell">{fmtCurrency(order.total_amount)}</td>
                      <td className="cov-muted-cell">
                        {order.completed_at
                          ? new Date(order.completed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : '—'}
                      </td>
                      <td className="cov-muted-cell">
                        {prepMin !== null ? (prepMin >= 60 ? `${Math.floor(prepMin / 60)}h ${prepMin % 60}m` : `${prepMin} min`) : '—'}
                      </td>
                      <td>
                        <ResponsiveButton
                          variant="outline-primary"
                          size="sm"
                          onClick={() => setDetailOrder(order)}
                          aria-label={`View order #${order.order_number || order.id} details`}
                        >
                          <FaEye aria-hidden="true" />
                        </ResponsiveButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </ResponsiveTable>
          </div>
        )}

        {totalPages > 1 && (
          <div className="cov-pagination">
            <span className="cov-page-info">Page {currentPage} of {totalPages}</span>
            <div className="cov-page-btns">
              <ResponsiveButton
                variant="outline-secondary"
                size="sm"
                disabled={currentPage <= 1}
                onClick={() => onPageChange(currentPage - 1)}
                aria-label="Previous page"
              >
                <FaChevronLeft size={11} /> Prev
              </ResponsiveButton>
              <ResponsiveButton
                variant="outline-secondary"
                size="sm"
                disabled={currentPage >= totalPages}
                onClick={() => onPageChange(currentPage + 1)}
                aria-label="Next page"
              >
                Next <FaChevronRight size={11} />
              </ResponsiveButton>
            </div>
          </div>
        )}
      </div>

      {/* Unified Detail Modal */}
      <ResponsiveModal show={!!detailOrder} onHide={() => setDetailOrder(null)} centered>
        <ResponsiveModal.Header closeButton onHide={() => setDetailOrder(null)}>
          <ResponsiveModal.Title>
            <FaCheckCircle className="me-2" style={{ color: 'var(--color-dark-green)' }} />
            Order #{detailOrder?.order_number || detailOrder?.id}
          </ResponsiveModal.Title>
        </ResponsiveModal.Header>
        {detailOrder && (
          <>
            <ResponsiveModal.Body>
              <div className="cov-detail-grid">
                <div className="cov-detail-field">
                  <label>Customer</label>
                  <span>{detailOrder.user?.name || detailOrder.customer_name || 'Guest / Walk-in'}</span>
                </div>
                <div className="cov-detail-field">
                  <label>Order Type</label>
                  <span className={`cov-type-chip ${(TYPE_MAP[detailOrder.order_type] || {}).cls || 'take_out'}`}>
                    {TYPE_MAP[detailOrder.order_type]?.label || detailOrder.order_type || '—'}
                  </span>
                </div>
                <div className="cov-detail-field">
                  <label>Completed At</label>
                  <span>{detailOrder.completed_at ? new Date(detailOrder.completed_at).toLocaleString() : '—'}</span>
                </div>
                <div className="cov-detail-field">
                  <label>Order Placed</label>
                  <span>{detailOrder.created_at ? new Date(detailOrder.created_at).toLocaleString() : '—'}</span>
                </div>
                {detailOrder.payment_status && (
                  <div className="cov-detail-field">
                    <label>Payment</label>
                    <span style={{ textTransform: 'capitalize' }}>{detailOrder.payment_status}</span>
                  </div>
                )}
              </div>

              <p className="cov-items-title">Items</p>
              <div className="cov-detail-items">
                {(detailOrder.order_items || detailOrder.orderItems || []).map((item, idx) => (
                  <div className="cov-detail-item-row" key={item.id || idx}>
                    <span className="cov-detail-qty">{item.quantity}×</span>
                    <div className="cov-detail-item-main">
                      <span>{item.product?.name || item.product_name || 'Item'}</span>
                      {item.special_instructions && (
                        <div className="cov-detail-item-note">{item.special_instructions}</div>
                      )}
                    </div>
                    <span className="cov-detail-item-price">
                      {fmtCurrency(item.subtotal || (parseFloat(item.unit_price ?? item.price ?? 0) * item.quantity))}
                    </span>
                  </div>
                ))}
              </div>

              <div className="cov-detail-total">
                <span>Total</span>
                <strong>{fmtCurrency(detailOrder.total_amount)}</strong>
              </div>

              {detailOrder.notes && (
                <div className="cov-notes-box">
                  <strong>Order Notes:</strong> {detailOrder.notes}
                </div>
              )}
            </ResponsiveModal.Body>
            <ResponsiveModal.Footer>
              <ResponsiveButton variant="outline-secondary" size="sm" onClick={() => setDetailOrder(null)}>
                Close
              </ResponsiveButton>
            </ResponsiveModal.Footer>
          </>
        )}
      </ResponsiveModal>
    </ResponsiveContainer>
  );
};

CompletedOrdersView.propTypes = {
  title: PropTypes.node.isRequired,
  subtitle: PropTypes.node,
  orders: PropTypes.array.isRequired,
  loading: PropTypes.bool,
  refreshing: PropTypes.bool,
  selectedDate: PropTypes.string.isRequired,
  onDateChange: PropTypes.func.isRequired,
  searchTerm: PropTypes.string.isRequired,
  onSearchChange: PropTypes.func.isRequired,
  currentPage: PropTypes.number.isRequired,
  totalPages: PropTypes.number.isRequired,
  totalCount: PropTypes.number,
  onPageChange: PropTypes.func.isRequired,
  onRefresh: PropTypes.func.isRequired,
  csvFilenamePrefix: PropTypes.string,
  stats: PropTypes.object,
  onTouchStart: PropTypes.func,
  onTouchMove: PropTypes.func,
  onTouchEnd: PropTypes.func,
};

export default CompletedOrdersView;
