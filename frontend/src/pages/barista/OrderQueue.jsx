import React, { useState, useEffect, useCallback } from 'react';
import {
  FaClock, FaUtensils, FaBell, FaCheckCircle, FaThumbsUp,
  FaSync, FaClipboardList,
} from 'react-icons/fa';
import { useAuth } from '@/context/AuthContext';
import { API_ENDPOINTS } from '@/config/api';
import apiService from '@/services/api.service';
import { useBaristaOrders } from '@/hooks/useBroadcast';
import { useNotificationSystem } from '@/components/common/NotificationSystem';
import { ResponsiveButton, ResponsiveContainer } from '@/components/responsive';
import PortalPageHeader from '@/components/portal/PortalPageHeader';
import OrderQueueBoard from '@/components/portal/OrderQueueBoard';
import OrderDetailModal from '@/pages/barista/components/OrderDetailModal';

const EMPTY_QUEUE = { pending_orders: [], confirmed_orders: [], preparing_orders: [], ready_orders: [], total_queue: 0 };

const normalise = (data) => ({
  pending_orders:   Array.isArray(data?.pending_orders)   ? data.pending_orders   : [],
  confirmed_orders: Array.isArray(data?.confirmed_orders) ? data.confirmed_orders : [],
  preparing_orders: Array.isArray(data?.preparing_orders) ? data.preparing_orders : [],
  ready_orders:     Array.isArray(data?.ready_orders)     ? data.ready_orders     : [],
  total_queue:      data?.total_queue ?? 0,
});

const formatElapsedTime = (ms) => {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toString().padStart(2, '0')}`;
};

const COLUMNS = [
  { key: 'pending',   label: 'Pending',   ordersKey: 'pending_orders',   icon: <FaClock /> },
  { key: 'confirmed', label: 'Confirmed', ordersKey: 'confirmed_orders', icon: <FaThumbsUp /> },
  { key: 'preparing', label: 'Preparing', ordersKey: 'preparing_orders', icon: <FaUtensils /> },
  { key: 'ready',     label: 'Ready',     ordersKey: 'ready_orders',     icon: <FaCheckCircle /> },
];

const OrderQueue = () => {
  const { user, isAuthenticated } = useAuth();
  const [orders, setOrders]         = useState(EMPTY_QUEUE);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingOrder, setUpdatingOrder] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [orderTimers, setOrderTimers] = useState({});
  const { showSuccessNotification, showErrorNotification, showOrderNotification } = useNotificationSystem();

  const { isConnected: realtimeConnected } = useBaristaOrders((newOrder) => {
    showOrderNotification(newOrder, 'New Order Received!');
    setOrders(prev => ({
      ...prev,
      pending_orders: [newOrder, ...(prev.pending_orders || [])],
    }));
  });

  const fetchOrderQueue = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const response = await apiService.get(API_ENDPOINTS.BARISTA.ORDER_QUEUE);
      const raw = response.data?.data ?? response.data;
      const data = normalise(raw);
      setOrders(data);

      const timers = {};
      data.preparing_orders.forEach(order => {
        timers[order.id] = {
          status: 'preparing',
          startTime: new Date(order.prepared_at || order.updated_at).getTime(),
          elapsed: Date.now() - new Date(order.prepared_at || order.updated_at).getTime(),
        };
      });
      setOrderTimers(timers);
    } catch {
      showErrorNotification('Failed to load order queue');
      setOrders(EMPTY_QUEUE);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showErrorNotification]);

  useEffect(() => {
    fetchOrderQueue();
    const tick = setInterval(() => {
      setOrderTimers(prev => {
        const next = { ...prev };
        Object.keys(next).forEach(id => {
          if (next[id].status === 'preparing') next[id].elapsed = Date.now() - next[id].startTime;
        });
        return next;
      });
    }, 1000);
    return () => clearInterval(tick);
  }, [fetchOrderQueue]);

  const updateOrderStatus = useCallback(async (orderId, newStatus) => {
    setUpdatingOrder(orderId);
    try {
      await apiService.put(API_ENDPOINTS.BARISTA.UPDATE_ORDER(orderId), { status: newStatus });

      setOrders(prev => {
        const all = [
          ...(prev.pending_orders || []),
          ...(prev.confirmed_orders || []),
          ...(prev.preparing_orders || []),
          ...(prev.ready_orders || []),
        ];
        const order = all.find(o => o.id === orderId);

        const next = {
          pending_orders:   (prev.pending_orders   || []).filter(o => o.id !== orderId),
          confirmed_orders: (prev.confirmed_orders || []).filter(o => o.id !== orderId),
          preparing_orders: (prev.preparing_orders || []).filter(o => o.id !== orderId),
          ready_orders:     (prev.ready_orders     || []).filter(o => o.id !== orderId),
        };

        if (order && !['completed', 'cancelled'].includes(newStatus)) {
          const updated = { ...order, status: newStatus, updated_at: new Date().toISOString() };
          if (newStatus === 'confirmed')  next.confirmed_orders.unshift(updated);
          if (newStatus === 'preparing') {
            next.preparing_orders.unshift(updated);
            setOrderTimers(t => ({
              ...t,
              [orderId]: { status: 'preparing', startTime: Date.now(), elapsed: 0 },
            }));
          }
          if (newStatus === 'ready') next.ready_orders.unshift(updated);
        }
        return next;
      });

      showSuccessNotification(`Order #${orderId} → ${newStatus}`);
    } catch {
      showErrorNotification('Failed to update order status');
    } finally {
      setUpdatingOrder(null);
    }
  }, [showSuccessNotification, showErrorNotification]);

  const openDetail = useCallback((order) => {
    setSelectedOrder(order);
    setShowOrderModal(true);
  }, []);

  if (!isAuthenticated || !user) {
    return (
      <ResponsiveContainer className="py-5 text-center text-muted">
        <FaBell size={36} className="mb-3 opacity-50" />
        <p className="fw-semibold">Authentication required. Please log in.</p>
      </ResponsiveContainer>
    );
  }

  const hasRole = user.roles && Array.isArray(user.roles)
    && user.roles.some(r => ['barista', 'admin', 'super-admin'].includes(r));
  if (!hasRole) {
    return (
      <ResponsiveContainer className="py-5 text-center" style={{ color: 'var(--color-danger)' }}>
        <p className="fw-bold">Access Denied — Barista role required.</p>
      </ResponsiveContainer>
    );
  }

  return (
    <div className="py-3">
      <ResponsiveContainer>
        <PortalPageHeader
          icon={FaClipboardList}
          title="Order Queue"
          subtitle="Monitor and advance all active beverage and store orders in real time"
          realtimeConnected={realtimeConnected}
          actions={
            <ResponsiveButton
              variant="outline-secondary"
              size="sm"
              className="pq-touch-btn"
              onClick={() => fetchOrderQueue(true)}
              disabled={refreshing}
            >
              <FaSync className={refreshing ? 'pq-spin me-1' : 'me-1'} aria-hidden="true" />
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </ResponsiveButton>
          }
        />
      </ResponsiveContainer>

      <OrderQueueBoard
        columns={COLUMNS}
        orders={orders}
        loading={loading}
        orderTimers={orderTimers}
        updatingOrder={updatingOrder}
        onUpdateStatus={updateOrderStatus}
        onViewDetail={openDetail}
        formatElapsedTime={formatElapsedTime}
        emptyLabel="orders"
      />

      <OrderDetailModal
        show={showOrderModal}
        onHide={() => setShowOrderModal(false)}
        order={selectedOrder}
      />
    </div>
  );
};

export default OrderQueue;
