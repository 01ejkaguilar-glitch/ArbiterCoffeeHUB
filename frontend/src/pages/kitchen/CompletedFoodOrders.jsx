import React, { useState, useEffect, useCallback } from 'react';
import { API_ENDPOINTS } from '../../config/api';
import apiService from '../../services/api.service';
import { useNotificationSystem } from '../../components/common/NotificationSystem';
import CompletedOrdersView from '../../components/portal/CompletedOrdersView';

const todayStr = () => new Date().toISOString().split('T')[0];

const CompletedFoodOrders = () => {
  const { showErrorNotification } = useNotificationSystem();
  const [orders, setOrders]             = useState([]);
  const [loading, setLoading]           = useState(true);
  const [refreshing, setRefreshing]     = useState(false);
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [searchTerm, setSearchTerm]     = useState('');
  const [page, setPage]                 = useState(1);
  const [lastPage, setLastPage]         = useState(1);
  const [totalCount, setTotalCount]     = useState(0);

  const fetchOrders = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const params = new URLSearchParams();
      if (selectedDate) params.append('date', selectedDate);
      params.append('page', page);
      const response = await apiService.get(`${API_ENDPOINTS.KITCHEN.COMPLETED_ORDERS}?${params}`);
      const raw = response.data;
      const list = Array.isArray(raw?.data) ? raw.data : (Array.isArray(raw) ? raw : []);
      setOrders(list);
      setLastPage(raw?.last_page || 1);
      setTotalCount(raw?.total ?? list.length);
    } catch {
      showErrorNotification('Failed to load completed orders');
      setOrders([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedDate, page, showErrorNotification]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  return (
    <CompletedOrdersView
      title="Completed Food Orders"
      subtitle="Review and export completed kitchen orders for any date"
      orders={orders}
      loading={loading}
      refreshing={refreshing}
      selectedDate={selectedDate}
      onDateChange={(d) => { setSelectedDate(d); setPage(1); }}
      searchTerm={searchTerm}
      onSearchChange={setSearchTerm}
      currentPage={page}
      totalPages={lastPage}
      totalCount={totalCount}
      onPageChange={setPage}
      onRefresh={() => fetchOrders(true)}
      csvFilenamePrefix="completed-food-orders"
    />
  );
};

export default CompletedFoodOrders;
