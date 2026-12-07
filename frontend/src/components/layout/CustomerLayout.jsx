import React, { Suspense, lazy } from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Navbar from './Navbar';
import Footer from './Footer';
import LoadingFallback from '../common/LoadingFallback';

const BottomNavigation = lazy(() => import('../mobile/BottomNavigation'));

/**
 * Layout for authenticated customer pages: Navbar + content + Footer + BottomNav.
 * Redirects to /login if not authenticated.
 */
function CustomerLayout({ children }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) return <LoadingFallback />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;

  return (
    <div className="App has-bottom-nav d-flex flex-column min-vh-100">
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <Navbar />
      <main id="main-content" className="flex-grow-1">
        {children || <Outlet />}
      </main>
      <Footer />
      <Suspense fallback={null}>
        <BottomNavigation />
      </Suspense>
    </div>
  );
}

export default CustomerLayout;
