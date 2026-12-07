import React, { useState, useEffect, useCallback } from 'react';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import { API_ENDPOINTS } from '@/config/api';
import apiService from '@/services/api.service';
import { useNotificationSystem } from '@/components/common/NotificationSystem';
import CompletedOrdersView, { calcAvgPrepTime } from '@/components/portal/CompletedOrdersView';

const todayStr = () => new Date().toISOString().split('T')[0];

const calcRevenue = (orders) =>
  orders.reduce((s, o) => s + parseFloat(o.total_amount || 0), 0);

const CompletedOrders = () => {
  const { showErrorNotification } = useNotificationSystem();

  const [orders, setOrders]             = useState([]);
  const [loading, setLoading]           = useState(true);
  const [refreshing, setRefreshing]     = useState(false);
  const [searchTerm, setSearchTerm]     = useState('');
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [currentPage, setCurrentPage]   = useState(1);
  const [totalPages, setTotalPages]     = useState(1);
  const [totalCount, setTotalCount]     = useState(0);
  const [stats, setStats] = useState({ total_orders: 0, total_revenue: 0, avg_prep_time: 'N/A' });

  const fetchCompletedOrders = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const res = await apiService.get(
        `${API_ENDPOINTS.BARISTA.COMPLETED_ORDERS}?date=${selectedDate}&page=${currentPage}`
      );
      const paginator = res.data;
      const list = Array.isArray(paginator?.data)
        ? paginator.data
        : (Array.isArray(paginator) ? paginator : []);

      setOrders(list);
      setTotalPages(paginator?.last_page ?? 1);
      setTotalCount(paginator?.total ?? list.length);
      setStats({
        total_orders: paginator?.total ?? list.length,
        total_revenue: calcRevenue(list),
        avg_prep_time: calcAvgPrepTime(list),
      });
    } catch {
      showErrorNotification('Failed to load completed orders');
      setOrders([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedDate, currentPage, showErrorNotification]);

  useEffect(() => {
    fetchCompletedOrders();
  }, [fetchCompletedOrders]);

  const { onTouchStart, onTouchMove, onTouchEnd } = usePullToRefresh(
    () => fetchCompletedOrders(false),
    { threshold: 100 }
  );

  return (
    <CompletedOrdersView
      title="Completed Orders"
      subtitle="View and export all completed orders for any date"
      orders={orders}
      loading={loading}
      refreshing={refreshing}
      selectedDate={selectedDate}
      onDateChange={(d) => { setSelectedDate(d); setCurrentPage(1); }}
      searchTerm={searchTerm}
      onSearchChange={setSearchTerm}
      currentPage={currentPage}
      totalPages={totalPages}
      totalCount={totalCount}
      onPageChange={setCurrentPage}
      onRefresh={() => fetchCompletedOrders(true)}
      csvFilenamePrefix="completed-orders"
      stats={stats}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    />
  );
};

export default CompletedOrders;
