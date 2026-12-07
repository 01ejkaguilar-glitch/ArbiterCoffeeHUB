import React from 'react';
import { Link } from 'react-router-dom';
import { FaArrowLeft } from 'react-icons/fa';
import PageShell from '../../components/layout/PageShell';
import CustomerInsightsCard from '../../components/customer/CustomerInsightsCard';
import { ResponsiveButton } from '../../components/responsive';

const CustomerInsightsPage = () => {
  return (
    <PageShell
      title="My Coffee Insights"
      subtitle="Personalized taste profile, engagement tier, and ordering trends"
      headerRight={
        <ResponsiveButton as={Link} to="/customer/dashboard" variant="outline-secondary" size="sm">
          <FaArrowLeft className="me-1" /> Back to Dashboard
        </ResponsiveButton>
      }
    >
      <CustomerInsightsCard />
    </PageShell>
  );
};

export default CustomerInsightsPage;