/**
 * Real-time Notification System
 *
 * Bridges WebSocket events into the persistent NotificationCenterProvider
 * and routes ephemeral toast feedback through the unified ToastProvider.
 */

import React, { createContext, useContext, useCallback } from 'react';
import { FaShoppingCart, FaExclamationTriangle, FaCheckCircle } from 'react-icons/fa';
import { useNotifications as useBroadcastNotifications } from '../../hooks/useBroadcast';
import { useAuth } from '../../context/AuthContext';
import { useNotificationCenter } from '../../context/NotificationContext';
import { useToast } from '../animations/Toast';

const ToastNotificationContext = createContext();

class NotificationErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.warn('Notification system error:', error, errorInfo);
  }

  render() {
    return this.props.children;
  }
}

export const useNotificationSystem = () => {
  const context = useContext(ToastNotificationContext);
  if (!context) {
    throw new Error('useNotificationSystem must be used within NotificationProvider');
  }
  return context;
};

export const NotificationProvider = ({ children }) => {
  const { user } = useAuth();
  const notificationCenter = useNotificationCenter();
  const toast = useToast();

  // Route all ephemeral toasts through the single unified ToastProvider
  const addToast = useCallback((notification) => {
    const rawType = notification?.type || 'info';
    const mappedType = rawType === 'danger' ? 'error' : rawType;
    const title = notification?.title;
    const message = notification?.message;
    const text = title && message && title !== message
      ? `${title}: ${message}`
      : (message || title || 'Notification');

    const fn = toast[mappedType] || toast.info;
    return fn(text);
  }, [toast]);

  const removeNotification = useCallback((id) => {
    if (toast.removeToast) toast.removeToast(id);
  }, [toast]);

  const clearAllNotifications = useCallback(() => {}, []);

  // Bridge: push to persistent NotificationCenter + show toast
  const addNotification = useCallback((notification) => {
    addToast(notification);
    if (notification.title && notification.message) {
      notificationCenter.addNotification({
        title: notification.title,
        message: notification.message,
        type: notification.type || 'info',
        data: notification.data,
        action: notification.action,
      });
    }
  }, [addToast, notificationCenter]);

  useBroadcastNotifications(user?.id, (notification) => {
    try {
      addNotification(notification);
    } catch (error) {
      console.warn('Error handling notification:', error);
    }
  });

  const showOrderNotification = useCallback((order, action) => {
    if (typeof order === 'string') {
      addNotification({
        type: action === 'error' || action === 'danger' ? 'warning' : (action || 'info'),
        title: 'Order Update',
        message: order,
        icon: FaShoppingCart,
      });
      return;
    }

    if (!order) return;

    const orderLabel = order.order_number || order.id || '';
    const messages = {
      created: `Your order #${orderLabel} has been placed successfully!`,
      confirmed: `Your order #${orderLabel} has been confirmed.`,
      preparing: `Your order #${orderLabel} is being prepared.`,
      ready: `Your order #${orderLabel} is ready for pickup!`,
      completed: `Your order #${orderLabel} has been completed.`,
      cancelled: `Your order #${orderLabel} has been cancelled.`,
    };
    addNotification({
      type: action === 'cancelled' ? 'warning' : 'success',
      title: 'Order Update',
      message: messages[action] || `Order #${orderLabel} status updated.`,
      icon: FaShoppingCart,
      data: { orderId: order.id, status: action },
      action: order.id ? { label: 'View Order', url: `/orders/${order.id}` } : undefined,
    });
  }, [addNotification]);

  const showLowStockAlert = useCallback((item) => {
    addNotification({
      type: 'warning',
      title: 'Low Stock Alert',
      message: `${item.name} is running low on stock (${item.current_stock} remaining).`,
      icon: FaExclamationTriangle,
      data: { itemName: item.name, stock: item.current_stock },
      action: { label: 'View Inventory', url: '/admin/inventory' },
    });
  }, [addNotification]);

  const showSuccessNotification = useCallback((title, message) => {
    addToast({ type: 'success', title, message, icon: FaCheckCircle });
  }, [addToast]);

  const showErrorNotification = useCallback((title, message) => {
    addToast({ type: 'error', title, message, icon: FaExclamationTriangle });
  }, [addToast]);

  const value = {
    notifications: [],
    addNotification,
    removeNotification,
    clearAllNotifications,
    showOrderNotification,
    showLowStockAlert,
    showSuccessNotification,
    showErrorNotification,
  };

  return (
    <ToastNotificationContext.Provider value={value}>
      {children}
    </ToastNotificationContext.Provider>
  );
};

const NotificationProviderWithErrorBoundary = ({ children }) => (
  <NotificationErrorBoundary>
    <NotificationProvider>
      {children}
    </NotificationProvider>
  </NotificationErrorBoundary>
);

export default NotificationProviderWithErrorBoundary;
