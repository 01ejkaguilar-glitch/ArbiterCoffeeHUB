import React from 'react';
import PropTypes from 'prop-types';
import {
  FaClock, FaEye, FaUtensils, FaThumbsUp, FaCheckCircle, FaTimes, FaSync,
} from 'react-icons/fa';
import { ResponsiveCard, ResponsiveButton } from '../responsive';

const STATUS_ACTIONS = {
  pending: [
    { label: 'Confirm', status: 'confirmed', variant: 'success', icon: FaThumbsUp },
    { label: 'Start Prep', status: 'preparing', variant: 'primary', icon: FaUtensils },
  ],
  confirmed: [
    { label: 'Start Prep', status: 'preparing', variant: 'primary', icon: FaUtensils },
  ],
  preparing: [
    { label: 'Mark Ready', status: 'ready', variant: 'success', icon: FaCheckCircle },
  ],
  ready: [
    { label: 'Complete', status: 'completed', variant: 'primary', icon: FaCheckCircle },
  ],
};

const formatLabel = (value) => String(value || 'dine_in').replaceAll('_', ' ');

const OrderQueueCard = ({
  order,
  timer,
  updatingOrder,
  onUpdateStatus,
  onViewDetail,
  formatElapsedTime,
  showTotal = true,
}) => {
  const status = order?.status || 'pending';
  const actions = STATUS_ACTIONS[status] || [];
  const items = order?.order_items || order?.orderItems || order?.items || [];
  const total = order?.total_amount ?? order?.total ?? null;
  const isUpdating = updatingOrder === order?.id;
  const isUrgent = Boolean(timer && status === 'preparing' && timer.elapsed >= 15 * 60 * 1000);

  return (
    <ResponsiveCard className={`pq-card pq-card--${status}${isUrgent ? ' pq-card--urgent' : ''}`}>
      <ResponsiveCard.Header className="pq-card-header">
        <div className="pq-card-id-row">
          <span className="pq-order-num">#{order?.order_number || order?.id}</span>
          <span className={`pq-type-badge pq-type--${order?.order_type || 'dine_in'}`}>
            {formatLabel(order?.order_type)}
          </span>
        </div>
        {timer && status === 'preparing' ? (
          <span className={`pq-timer${isUrgent ? ' urgent' : ''}`}>
            <FaClock aria-hidden="true" />
            {formatElapsedTime(timer.elapsed)}
          </span>
        ) : (
          <span className={`pq-status-chip pq-status--${status}`}>
            {formatLabel(status)}
          </span>
        )}
      </ResponsiveCard.Header>

      <ResponsiveCard.Body className="pq-card-body">
        <div className="pq-customer-name">
          {order?.user?.name || order?.customer_name || 'Guest / Walk-in'}
        </div>

        <ul className="pq-items-list">
          {items.map((item, idx) => (
            <li key={item?.id || idx} className="pq-item-row">
              <div className="pq-item-line">
                <span className="pq-item-qty">{item?.quantity ?? 1}×</span>
                <span className="pq-item-name">
                  {item?.product?.name || item?.product_name || item?.name || 'Item'}
                </span>
                {(item?.unit_price ?? item?.price) != null && (
                  <span className="pq-item-price">
                    ₱{Number(item.unit_price ?? item.price).toFixed(2)}
                  </span>
                )}
              </div>
              {item?.special_instructions && (
                <div className="pq-item-instruction">
                  {item.special_instructions}
                </div>
              )}
            </li>
          ))}
        </ul>

        {order?.notes && (
          <div className="pq-order-note">
            <strong>Note:</strong> {order.notes}
          </div>
        )}

        {showTotal && total != null && (
          <div className="pq-card-total-row">
            <span>Total</span>
            <strong>₱{Number(total).toFixed(2)}</strong>
          </div>
        )}
      </ResponsiveCard.Body>

      <ResponsiveCard.Footer className="pq-card-footer">
        <div className="pq-card-actions">
          <ResponsiveButton
            variant="outline-secondary"
            size="sm"
            className="pq-touch-btn"
            onClick={() => onViewDetail?.(order)}
            aria-label={`View details for order #${order?.order_number || order?.id}`}
          >
            <FaEye className="me-1" aria-hidden="true" /> Details
          </ResponsiveButton>

          {actions.map((act) => {
            const ActIcon = act.icon;
            return (
              <ResponsiveButton
                key={act.status}
                variant={act.variant}
                size="sm"
                className="pq-touch-btn"
                disabled={isUpdating}
                onClick={() => onUpdateStatus?.(order?.id, act.status)}
              >
                {isUpdating ? (
                  <FaSync className="pq-spin me-1" aria-hidden="true" />
                ) : (
                  <ActIcon className="me-1" aria-hidden="true" />
                )}
                {act.label}
              </ResponsiveButton>
            );
          })}

          {!['ready', 'completed', 'cancelled'].includes(status) && (
            <ResponsiveButton
              variant="outline-danger"
              size="sm"
              className="pq-touch-btn"
              disabled={isUpdating}
              onClick={() => onUpdateStatus?.(order?.id, 'cancelled')}
              aria-label={`Cancel order #${order?.order_number || order?.id}`}
            >
              <FaTimes className="me-1" aria-hidden="true" /> Cancel
            </ResponsiveButton>
          )}
        </div>
      </ResponsiveCard.Footer>
    </ResponsiveCard>
  );
};

OrderQueueCard.propTypes = {
  order: PropTypes.object.isRequired,
  timer: PropTypes.object,
  updatingOrder: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onUpdateStatus: PropTypes.func.isRequired,
  onViewDetail: PropTypes.func,
  formatElapsedTime: PropTypes.func.isRequired,
  showTotal: PropTypes.bool,
};

export default OrderQueueCard;
