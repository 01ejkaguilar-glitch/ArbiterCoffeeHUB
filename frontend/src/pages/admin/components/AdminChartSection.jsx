import React, { useMemo } from 'react';
import ResponsiveCard from '../../../components/responsive/Card';
import { OrdersBarChart } from '../../../components/charts';

const AdminChartSection = ({ stats = {}, analyticsData = {} }) => {
  const chartData = useMemo(() => {
    const breakdown = analyticsData?.orders_by_status || analyticsData?.status_breakdown;
    if (Array.isArray(breakdown) && breakdown.length > 0) {
      return breakdown.map((entry) => ({
        name: entry.status || entry.label || 'Orders',
        orders: Number(entry.count ?? entry.total ?? 0),
      }));
    }

    return [
      { name: 'Total Orders', orders: Number(stats?.total_orders || 0) },
      { name: 'Pending', orders: Number(stats?.pending_orders || 0) },
      { name: 'Completed', orders: Number(stats?.completed_orders || 0) },
      { name: 'Today', orders: Number(stats?.today_orders || 0) },
    ];
  }, [stats, analyticsData]);

  const totalRevenue = Number(stats?.total_revenue ?? analyticsData?.total_revenue ?? 0);
  const avgOrderValue = Number(stats?.average_order_value ?? analyticsData?.average_order_value ?? 0);

  return (
    <ResponsiveCard className="admin-card shadow-sm">
      <ResponsiveCard.Body>
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h5 className="fw-bold mb-1" style={{ color: 'var(--color-primary-black)' }}>
              Sales &amp; Order Overview
            </h5>
            <p className="text-muted small mb-0">Live summary across order statuses</p>
          </div>
          <div className="d-flex flex-wrap gap-3">
            <div className="px-3 py-2 rounded-3" style={{ background: 'var(--portal-tint)', border: '1px solid var(--portal-tint-border)' }}>
              <div className="text-muted" style={{ fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 600 }}>Total Revenue</div>
              <div className="fw-bold" style={{ color: 'var(--color-dark-green)', fontSize: '1rem' }}>
                ₱{totalRevenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="px-3 py-2 rounded-3" style={{ background: 'var(--color-gray-100)', border: '1px solid var(--color-border-light)' }}>
              <div className="text-muted" style={{ fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 600 }}>Avg. Order</div>
              <div className="fw-bold" style={{ color: 'var(--color-primary-black)', fontSize: '1rem' }}>
                ₱{avgOrderValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
          </div>
        </div>
        <OrdersBarChart data={chartData} dataKey="orders" xAxisKey="name" color="#006837" height={240} />
      </ResponsiveCard.Body>
    </ResponsiveCard>
  );
};

export default AdminChartSection;
