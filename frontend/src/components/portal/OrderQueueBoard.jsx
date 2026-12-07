import React, { useState, useMemo } from 'react';
import PropTypes from 'prop-types';
import { FaClipboardList, FaSearch, FaTimes } from 'react-icons/fa';
import { ResponsiveContainer, ResponsiveRow, ResponsiveCol } from '../responsive';
import OrderQueueCard from './OrderQueueCard';
import './OrderQueueBoard.css';

const OrderQueueBoard = ({
  columns,
  orders,
  loading,
  orderTimers,
  updatingOrder,
  onUpdateStatus,
  onViewDetail,
  formatElapsedTime,
  emptyLabel = 'orders',
  showTotal = true,
}) => {
  const [activeFilter, setActiveFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  const matchesSearch = (order) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.trim().toLowerCase();
    const num = String(order.order_number || order.id || '').toLowerCase();
    const customer = String(order.user?.name || order.customer_name || '').toLowerCase();
    const items = (order.order_items || order.orderItems || order.items || []);
    const hasItem = items.some((i) =>
      String(i?.product?.name || i?.product_name || i?.name || '').toLowerCase().includes(q)
    );
    return num.includes(q) || customer.includes(q) || hasItem;
  };

  const totalActive = useMemo(
    () => columns.reduce((sum, col) => sum + (orders[col.ordersKey]?.length || 0), 0),
    [columns, orders]
  );

  const visibleColumns = activeFilter === 'all'
    ? columns
    : columns.filter((col) => col.key === activeFilter);

  const focusedOrders = activeFilter !== 'all' && visibleColumns[0]
    ? (orders[visibleColumns[0].ordersKey] || []).filter(matchesSearch)
    : [];

  return (
    <ResponsiveContainer className="pq-board-container">
      {/* Status filter pills + search */}
      <div className="pq-toolbar">
        <div className="pq-filter-tabs" role="tablist" aria-label="Order status filter">
          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === 'all'}
            className={`pq-filter-pill${activeFilter === 'all' ? ' active' : ''}`}
            onClick={() => setActiveFilter('all')}
          >
            All Active <span className="pq-pill-count">{totalActive}</span>
          </button>
          {columns.map((col) => {
            const count = orders[col.ordersKey]?.length || 0;
            return (
              <button
                key={col.key}
                type="button"
                role="tab"
                aria-selected={activeFilter === col.key}
                className={`pq-filter-pill${activeFilter === col.key ? ' active' : ''}`}
                onClick={() => setActiveFilter(col.key)}
              >
                {col.icon}
                <span>{col.label}</span>
                <span className="pq-pill-count">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="pq-search-box">
          <FaSearch className="pq-search-icon" aria-hidden="true" />
          <input
            type="text"
            className="pq-search-input"
            placeholder="Search #order, customer, item…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            aria-label="Filter queue orders"
          />
          {searchTerm && (
            <button
              type="button"
              className="pq-search-clear"
              onClick={() => setSearchTerm('')}
              aria-label="Clear search"
            >
              <FaTimes />
            </button>
          )}
        </div>
      </div>

      {/* Board / Focused Grid */}
      {activeFilter === 'all' ? (
        <ResponsiveRow className="g-3">
          {columns.map((col) => {
            const colOrders = (orders[col.ordersKey] || []).filter(matchesSearch);
            return (
              <ResponsiveCol key={col.key} xs={12} md={6} xl={3}>
                <section className="pq-column" aria-label={`${col.label} orders`}>
                  <div className="pq-column-head">
                    <div className="pq-column-title">
                      {col.icon}
                      <h2>{col.label}</h2>
                    </div>
                    <span className="pq-column-badge">{colOrders.length}</span>
                  </div>
                  <div className="pq-column-body">
                    {loading ? (
                      <div className="pq-skeleton-stack">
                        <div className="pq-skeleton-card" />
                        <div className="pq-skeleton-card" />
                      </div>
                    ) : colOrders.length === 0 ? (
                      <div className="pq-empty-col">
                        <FaClipboardList aria-hidden="true" />
                        <p>No {col.label.toLowerCase()} {emptyLabel}</p>
                      </div>
                    ) : (
                      <div className="pq-cards-stack">
                        {colOrders.map((order) => (
                          <OrderQueueCard
                            key={order.id}
                            order={order}
                            timer={orderTimers[order.id]}
                            updatingOrder={updatingOrder}
                            onUpdateStatus={onUpdateStatus}
                            onViewDetail={onViewDetail}
                            formatElapsedTime={formatElapsedTime}
                            showTotal={showTotal}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              </ResponsiveCol>
            );
          })}
        </ResponsiveRow>
      ) : (
        <ResponsiveRow className="g-3">
          {focusedOrders.length === 0 ? (
            <ResponsiveCol xs={12}>
              <div className="pq-empty-col pq-empty-panel">
                <FaClipboardList aria-hidden="true" />
                <p>No {visibleColumns[0]?.label.toLowerCase()} {emptyLabel} matching your filter</p>
              </div>
            </ResponsiveCol>
          ) : (
            focusedOrders.map((order) => (
              <ResponsiveCol key={order.id} xs={12} md={6} lg={4} xl={3}>
                <OrderQueueCard
                  order={order}
                  timer={orderTimers[order.id]}
                  updatingOrder={updatingOrder}
                  onUpdateStatus={onUpdateStatus}
                  onViewDetail={onViewDetail}
                  formatElapsedTime={formatElapsedTime}
                  showTotal={showTotal}
                />
              </ResponsiveCol>
            ))
          )}
        </ResponsiveRow>
      )}
    </ResponsiveContainer>
  );
};

OrderQueueBoard.propTypes = {
  columns: PropTypes.arrayOf(
    PropTypes.shape({
      key: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
      ordersKey: PropTypes.string.isRequired,
      icon: PropTypes.node,
    })
  ).isRequired,
  orders: PropTypes.object.isRequired,
  loading: PropTypes.bool,
  orderTimers: PropTypes.object,
  updatingOrder: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onUpdateStatus: PropTypes.func.isRequired,
  onViewDetail: PropTypes.func,
  formatElapsedTime: PropTypes.func.isRequired,
  emptyLabel: PropTypes.string,
  showTotal: PropTypes.bool,
};

export default OrderQueueBoard;
