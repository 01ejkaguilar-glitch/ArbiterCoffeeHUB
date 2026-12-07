import PullToRefresh from '../../components/mobile/PullToRefresh';
import React, { useState, useEffect, useMemo } from 'react';
import {
  ResponsiveContainer,
  ResponsiveRow,
  ResponsiveCol,
  ResponsiveCard,
  ResponsiveBadge,
  ResponsiveButton,
  ResponsiveTable,
  ResponsiveSpinner,
  ResponsiveAlert,
  ResponsiveForm,
  ResponsiveInputGroup,
  ResponsiveDropdown,
} from '../../components/responsive';
import { FaEye, FaRedo, FaWifi, FaExclamationTriangle, FaSearch, FaFilter, FaDownload, FaRedoAlt, FaCalendarAlt, FaTimes } from 'react-icons/fa';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useOrderUpdates } from '../../hooks/useBroadcast';
import { useNotificationSystem } from '../../components/common/NotificationSystem';
import ConfirmationDialog from '../../components/common/ConfirmationDialog';
import StatusBadge from '../../components/common/StatusBadge';
import apiService from '../../services/api.service';
import { API_ENDPOINTS } from '../../config/api';
import { TableRowSkeleton } from '../../components/animations/LoadingSkeleton';
import { useToast } from '../../components/animations/Toast';

const OrderHistory = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [cancelTargetId, setCancelTargetId] = useState(null);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [reordering, setReordering] = useState(null);
  const ordersPerPage = 10;
  const { user } = useAuth();
  const navigate = useNavigate();
  const { showOrderNotification } = useNotificationSystem();
  const toast = useToast();

  // Real-time order updates
  const { isConnected, lastUpdate } = useOrderUpdates(user?.id, (action, order) => {
    if (!order?.id) return;
    if (action === 'status_updated') {
      // Update the order in the list
      setOrders(prevOrders =>
        prevOrders.map(o => o.id === order.id ? { ...o, ...order } : o)
      );
      showOrderNotification(order, order.status);
    } else if (action === 'created') {
      // Add new order to the list
      setOrders(prevOrders => [order, ...prevOrders]);
      showOrderNotification(order, 'created');
    }
  });

  useEffect(() => {
    fetchOrders();
  }, []);

  const fetchOrders = async (showRefreshIndicator = false) => {
    try {
      if (showRefreshIndicator) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const response = await apiService.get(API_ENDPOINTS.ORDERS.LIST, { per_page: 100 });
      if (response.success) {
        const ordersData = response.data.data || response.data;
        setOrders(Array.isArray(ordersData) ? ordersData : []);
      } else {
        setError('Failed to load orders');
      }
    } catch (error) {
      setError('Failed to load orders. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleReorder = async (orderId) => {
    setReordering(orderId);
    try {
      const response = await apiService.post(API_ENDPOINTS.ORDERS.REORDER(orderId));
      if (response.success) {
        toast.success('Order reordered successfully!');
        if (response.data?.id) {
          navigate(`/orders/${response.data.id}`);
        } else {
          navigate('/orders');
        }
      } else {
        setError('Failed to reorder items');
      }
    } catch (error) {
      // Reorder error handled
      setError('Failed to reorder items. Please try again.');
    } finally {
      setReordering(null);
    }
  };

  const handleCancelRequest = (orderId) => {
    setCancelTargetId(orderId);
  };

  const confirmCancelRequest = async () => {
    if (!cancelTargetId) return;
    setCancelLoading(true);
    try {
      const response = await apiService.post(API_ENDPOINTS.ORDERS.CANCEL_REQUEST(cancelTargetId));
      if (response.success) {
        setOrders(prevOrders =>
          prevOrders.map(order =>
            order.id === cancelTargetId
              ? { ...order, status: 'cancellation_requested' }
              : order
          )
        );
        toast.success('Cancellation request submitted. Please wait for admin confirmation.');
      } else {
        setError(response.message || 'Failed to request cancellation');
      }
    } catch (error) {
      setError(error.response?.data?.message || 'Failed to request cancellation. Please try again.');
    } finally {
      setCancelLoading(false);
      setCancelTargetId(null);
    }
  };

  const handleDownloadReceipt = async (orderId) => {
    try {
      // In a real implementation, this would call an API endpoint to generate/download the receipt
      // For now, we'll simulate it
      const order = orders.find(o => o.id === orderId);
      if (order) {
        // Create a simple receipt text
        const receiptText = `
ARBITER COFFEE SHOP
Order Receipt
Order #: ${order.order_number}
Date: ${formatDate(order.created_at)}
Status: ${order.status}
Total: ₱${parseFloat(order.total_amount).toFixed(2)}

Thank you for your business!
        `.trim();

        // Create and download the file
        const blob = new Blob([receiptText], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `receipt_${order.order_number}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
    } catch (error) {
      setError('Failed to download receipt');
    }
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const handleRefresh = () => {
    fetchOrders(true);
  };

  const clearFilters = () => {
    setSearchTerm('');
    setStatusFilter('all');
    setTypeFilter('all');
    setDateFilter('all');
    setSortBy('date');
    setSortOrder('desc');
    setCurrentPage(1);
  };

  const filteredAndSortedOrders = useMemo(() => {
    let filtered = orders.filter((order) => {
      // Search filter
      const matchesSearch = !searchTerm ||
        order.order_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        order.id?.toString().includes(searchTerm);

      // Status filter
      const matchesStatus = statusFilter === 'all' || order.status === statusFilter;

      // Type filter
      const matchesType = typeFilter === 'all' || order.order_type === typeFilter;

      // Date filter
      let matchesDate = true;
      if (dateFilter !== 'all') {
        const orderDate = new Date(order.created_at);
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(today.getDate() - 1);
        const lastWeek = new Date(today);
        lastWeek.setDate(today.getDate() - 7);
        const lastMonth = new Date(today);
        lastMonth.setMonth(today.getMonth() - 1);

        switch (dateFilter) {
          case 'today':
            matchesDate = orderDate.toDateString() === today.toDateString();
            break;
          case 'yesterday':
            matchesDate = orderDate.toDateString() === yesterday.toDateString();
            break;
          case 'week':
            matchesDate = orderDate >= lastWeek;
            break;
          case 'month':
            matchesDate = orderDate >= lastMonth;
            break;
          default:
            matchesDate = true;
        }
      }

      return matchesSearch && matchesStatus && matchesType && matchesDate;
    });

    // Sort orders
    filtered.sort((a, b) => {
      let aValue, bValue;

      switch (sortBy) {
        case 'date':
          aValue = new Date(a.created_at);
          bValue = new Date(b.created_at);
          break;
        case 'total':
          aValue = parseFloat(a.total_amount);
          bValue = parseFloat(b.total_amount);
          break;
        case 'status':
          aValue = a.status;
          bValue = b.status;
          break;
        default:
          aValue = new Date(a.created_at);
          bValue = new Date(b.created_at);
      }

      if (sortOrder === 'asc') {
        return aValue > bValue ? 1 : -1;
      } else {
        return aValue < bValue ? 1 : -1;
      }
    });

    return filtered;
  }, [orders, searchTerm, statusFilter, typeFilter, dateFilter, sortBy, sortOrder]);

  // Pagination
  const totalPages = Math.ceil(filteredAndSortedOrders.length / ordersPerPage);
  const paginatedOrders = filteredAndSortedOrders.slice(
    (currentPage - 1) * ordersPerPage,
    currentPage * ordersPerPage
  );

  if (loading) {
    return (
      <ResponsiveContainer className="py-5">
        <ResponsiveRow className="justify-content-center">
          <ResponsiveCol xs="auto">
            <ResponsiveSpinner animation="border" role="status">
              <span className="visually-hidden">Loading...</span>
            </ResponsiveSpinner>
          </ResponsiveCol>
        </ResponsiveRow>
      </ResponsiveContainer>
    );
  }

  return (
    <main role="main">
      <PullToRefresh onRefresh={handleRefresh}>
        <ResponsiveContainer className="py-5">
      <ResponsiveRow className="mb-4">
        <ResponsiveCol>
          <div className="d-flex justify-content-between align-items-center">
            <div>
              <h1 className="display-5 fw-bold">Order History</h1>
              <p className="lead text-muted">View and track your orders</p>
            </div>
            <div className="d-flex align-items-center gap-3">
              {/* Real-time connection status */}
              <div className="d-flex align-items-center">
                {isConnected ? (
                  <FaWifi className="text-success me-2" />
                ) : (
                  <FaExclamationTriangle className="text-warning me-2" />
                )}
                <small className={isConnected ? 'text-success' : 'text-warning'}>
                  {isConnected ? 'Live' : 'Offline'}
                </small>
              </div>

              {/* Refresh button */}
              <ResponsiveButton
                variant="outline-primary"
                onClick={handleRefresh}
                disabled={refreshing}
                className="d-flex align-items-center"
              >
                <FaRedo className={refreshing ? 'fa-spin me-2' : 'me-2'} />
                Refresh
              </ResponsiveButton>
            </div>
          </div>
        </ResponsiveCol>
      </ResponsiveRow>

      {/* Search and Filters */}
      <ResponsiveRow className="mb-4">
        <ResponsiveCol lg={6}>
          <ResponsiveInputGroup>
            <ResponsiveInputGroup.Text>
              <FaSearch />
            </ResponsiveInputGroup.Text>
            <ResponsiveForm.Control
              type="text"
              placeholder="Search by order number..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </ResponsiveInputGroup>
        </ResponsiveCol>
        <ResponsiveCol lg={6} className="d-flex flex-wrap gap-2 justify-content-lg-end mt-2 mt-lg-0">
          <ResponsiveDropdown>
            <ResponsiveDropdown.Toggle variant="outline-secondary" size="sm">
              <FaFilter className="me-2" />
              Status: {statusFilter === 'all' ? 'All' : statusFilter}
            </ResponsiveDropdown.Toggle>
            <ResponsiveDropdown.Menu>
              <ResponsiveDropdown.Item onClick={() => setStatusFilter('all')}>All Status</ResponsiveDropdown.Item>
              <ResponsiveDropdown.Item onClick={() => setStatusFilter('pending')}>Pending</ResponsiveDropdown.Item>
              <ResponsiveDropdown.Item onClick={() => setStatusFilter('confirmed')}>Confirmed</ResponsiveDropdown.Item>
              <ResponsiveDropdown.Item onClick={() => setStatusFilter('preparing')}>Preparing</ResponsiveDropdown.Item>
              <ResponsiveDropdown.Item onClick={() => setStatusFilter('ready')}>Ready</ResponsiveDropdown.Item>
              <ResponsiveDropdown.Item onClick={() => setStatusFilter('completed')}>Completed</ResponsiveDropdown.Item>
              <ResponsiveDropdown.Item onClick={() => setStatusFilter('cancelled')}>Cancelled</ResponsiveDropdown.Item>
            </ResponsiveDropdown.Menu>
          </ResponsiveDropdown>

          <ResponsiveDropdown>
            <ResponsiveDropdown.Toggle variant="outline-secondary" size="sm">
              <FaCalendarAlt className="me-2" />
              Date: {dateFilter === 'all' ? 'All' : dateFilter}
            </ResponsiveDropdown.Toggle>
            <ResponsiveDropdown.Menu>
              <ResponsiveDropdown.Item onClick={() => setDateFilter('all')}>All Time</ResponsiveDropdown.Item>
              <ResponsiveDropdown.Item onClick={() => setDateFilter('today')}>Today</ResponsiveDropdown.Item>
              <ResponsiveDropdown.Item onClick={() => setDateFilter('yesterday')}>Yesterday</ResponsiveDropdown.Item>
              <ResponsiveDropdown.Item onClick={() => setDateFilter('week')}>Last 7 days</ResponsiveDropdown.Item>
              <ResponsiveDropdown.Item onClick={() => setDateFilter('month')}>Last 30 days</ResponsiveDropdown.Item>
            </ResponsiveDropdown.Menu>
          </ResponsiveDropdown>

          <ResponsiveDropdown>
            <ResponsiveDropdown.Toggle variant="outline-secondary" size="sm">
              Type: {typeFilter === 'all' ? 'All' : typeFilter}
            </ResponsiveDropdown.Toggle>
            <ResponsiveDropdown.Menu>
              <ResponsiveDropdown.Item onClick={() => setTypeFilter('all')}>All Types</ResponsiveDropdown.Item>
              <ResponsiveDropdown.Item onClick={() => setTypeFilter('dine-in')}>Dine In</ResponsiveDropdown.Item>
              <ResponsiveDropdown.Item onClick={() => setTypeFilter('take-out')}>Take Out</ResponsiveDropdown.Item>
              <ResponsiveDropdown.Item onClick={() => setTypeFilter('delivery')}>Delivery</ResponsiveDropdown.Item>
            </ResponsiveDropdown.Menu>
          </ResponsiveDropdown>

          <ResponsiveButton variant="outline-secondary" size="sm" onClick={clearFilters}>
            Clear
          </ResponsiveButton>
        </ResponsiveCol>
      </ResponsiveRow>

      {/* Results Summary */}
      <ResponsiveRow className="mb-3">
        <ResponsiveCol>
          <ResponsiveAlert variant="light" className="py-2">
            <small>
              Showing {paginatedOrders.length} of {filteredAndSortedOrders.length} orders
              {searchTerm && ` matching "${searchTerm}"`}
            </small>
          </ResponsiveAlert>
        </ResponsiveCol>
      </ResponsiveRow>

      {/* Last update indicator */}
      {lastUpdate && (
        <ResponsiveRow className="mb-3">
          <ResponsiveCol>
            <ResponsiveAlert variant="info" className="py-2">
              <small>
                Last updated: {lastUpdate.toLocaleTimeString()}
              </small>
            </ResponsiveAlert>
          </ResponsiveCol>
        </ResponsiveRow>
      )}

      {/* Error message */}
      {error && (
        <ResponsiveRow className="mb-3">
          <ResponsiveCol>
            <ResponsiveAlert variant="danger" dismissible onClose={() => setError(null)}>
              {error}
            </ResponsiveAlert>
          </ResponsiveCol>
        </ResponsiveRow>
      )}

      <ResponsiveRow>
        <ResponsiveCol>
          {orders.length === 0 ? (
            <ResponsiveCard className="shadow-sm">
              <ResponsiveCard.Body className="text-center py-5">
                <p className="text-muted mb-3">No orders yet</p>
                <ResponsiveButton as={Link} to="/products" variant="primary">
                  Start Shopping
                </ResponsiveButton>
              </ResponsiveCard.Body>
            </ResponsiveCard>
          ) : filteredAndSortedOrders.length === 0 ? (
            <ResponsiveCard className="shadow-sm">
              <ResponsiveCard.Body className="text-center py-5">
                <p className="text-muted mb-3">No orders match your filters</p>
                <ResponsiveButton variant="outline-primary" onClick={clearFilters}>
                  Clear Filters
                </ResponsiveButton>
              </ResponsiveCard.Body>
            </ResponsiveCard>
          ) : (
            <ResponsiveCard className="shadow-sm">
              <ResponsiveCard.Body>
                <ResponsiveTable responsive hover>
                  <thead>
                    <tr>
                      <th>Order #</th>
                      <th>Date</th>
                      <th>Status</th>
                      <th>Total</th>
                      <th>Type</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      // Skeleton loading rows
                      Array.from({ length: 5 }).map((_, index) => (
                        <TableRowSkeleton key={index} columns={6} />
                      ))
                    ) : (
                    paginatedOrders.map((order) => (
                      <tr key={order.id}>
                        <td>
                          <strong>{order.order_number}</strong>
                        </td>
                        <td>{formatDate(order.created_at)}</td>
                        <td><StatusBadge type="order" status={order.status} /></td>
                        <td>₱{parseFloat(order.total_amount).toFixed(2)}</td>
                        <td>
                          <ResponsiveBadge variant="light">
                            {order.order_type}
                          </ResponsiveBadge>
                        </td>
                        <td>
                          <div className="d-flex gap-1">
                            <ResponsiveButton
                              variant="outline-primary"
                              size="sm"
                              onClick={() => navigate(`/orders/${order.id}`)}
                              title="View Details"
                            >
                              <FaEye />
                            </ResponsiveButton>
                            <ResponsiveButton
                              variant="outline-success"
                              size="sm"
                              onClick={() => handleReorder(order.id)}
                              disabled={reordering === order.id}
                              title="Reorder"
                            >
                              {reordering === order.id ? (
                                <ResponsiveSpinner animation="border" size="sm" />
                              ) : (
                                <FaRedoAlt />
                              )}
                            </ResponsiveButton>
                            <ResponsiveButton
                              variant="outline-info"
                              size="sm"
                              onClick={() => handleDownloadReceipt(order.id)}
                              title="Download Receipt"
                            >
                              <FaDownload />
                            </ResponsiveButton>
                            {/* Cancel button - only show for pending or confirmed orders */}
                            {(order.status === 'pending' || order.status === 'confirmed') && (
                              <ResponsiveButton
                                variant="outline-danger"
                                size="sm"
                                onClick={() => handleCancelRequest(order.id)}
                                title="Request Cancellation"
                              >
                                <FaTimes />
                              </ResponsiveButton>
                            )}
                            {/* Show info if cancellation requested */}
                            {order.status === 'cancellation_requested' && (
                              <ResponsiveButton
                                variant="secondary"
                                size="sm"
                                disabled
                                title="Cancellation Pending Admin Approval"
                              >
                                Pending
                              </ResponsiveButton>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                    )}
                  </tbody>
                </ResponsiveTable>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="d-flex justify-content-center mt-4">
                    <ResponsiveButton
                      variant="outline-secondary"
                      size="sm"
                      onClick={() => setCurrentPage(1)}
                      disabled={currentPage === 1}
                    >
                      « First
                    </ResponsiveButton>
                    <ResponsiveButton
                      variant="outline-secondary"
                      size="sm"
                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                      disabled={currentPage === 1}
                    >
                      ‹ Prev
                    </ResponsiveButton>

                    {[...Array(Math.min(5, totalPages))].map((_, idx) => {
                      const pageNum = Math.max(1, Math.min(totalPages - 4, currentPage - 2)) + idx;
                      return (
                        <ResponsiveButton
                          key={pageNum}
                          variant={pageNum === currentPage ? 'primary' : 'outline-secondary'}
                          size="sm"
                          onClick={() => setCurrentPage(pageNum)}
                        >
                          {pageNum}
                        </ResponsiveButton>
                      );
                    })}

                    <ResponsiveButton
                      variant="outline-secondary"
                      size="sm"
                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      disabled={currentPage === totalPages}
                    >
                      Next ›
                    </ResponsiveButton>
                    <ResponsiveButton
                      variant="outline-secondary"
                      size="sm"
                      onClick={() => setCurrentPage(totalPages)}
                      disabled={currentPage === totalPages}
                    >
                      Last »
                    </ResponsiveButton>
                  </div>
                )}
              </ResponsiveCard.Body>
            </ResponsiveCard>
          )}
        </ResponsiveCol>
      </ResponsiveRow>
    </ResponsiveContainer>
  </PullToRefresh>
      <ConfirmationDialog
        show={!!cancelTargetId}
        onHide={() => setCancelTargetId(null)}
        onConfirm={confirmCancelRequest}
        title="Cancel Order"
        message="Are you sure you want to request cancellation for this order? This action requires admin approval."
        confirmText="Submit Request"
        variant="danger"
        isLoading={cancelLoading}
      />
    </main>
  );
};

export default OrderHistory;
