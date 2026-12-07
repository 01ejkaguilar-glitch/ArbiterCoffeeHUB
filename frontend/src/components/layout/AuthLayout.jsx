import React from 'react';
import { Link, Outlet } from 'react-router-dom';
import { FaArrowLeft } from 'react-icons/fa';

/**
 * Minimal layout for authentication pages (Login, Register, Forgot/Reset Password).
 * No Navbar, Footer, or BottomNavigation — full-screen auth experience.
 */
function AuthLayout({ children }) {
  return (
    <div className="auth-layout-shell position-relative">
      <Link to="/" className="auth-back-store-link">
        <FaArrowLeft aria-hidden="true" />
        <span>Back to Store</span>
      </Link>
      {children || <Outlet />}
    </div>
  );
}

export default AuthLayout;
