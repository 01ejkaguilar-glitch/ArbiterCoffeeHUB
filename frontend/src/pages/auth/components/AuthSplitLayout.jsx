import React from 'react';
import PropTypes from 'prop-types';
import { FadeIn, SlideInUp } from '../../../components/animations/AnimationWrappers';
import '../Auth.css';

const AuthSplitLayout = ({
  tagline = 'Premium artisan coffee, crafted with care and delivered to\u00A0your\u00A0door.',
  wide = false,
  useSlide = true,
  children,
}) => {
  return (
    <main role="main" className="auth-page">
      {/* ── Brand Panel (desktop only) ── */}
      <div className="auth-brand-panel" aria-hidden="true">
        <div className="auth-brand-content">
          <img
            src="/assets/arbiter-logo-white.png"
            alt=""
            className="auth-brand-logo"
          />
          <h2 className="auth-brand-title">Arbiter Coffee</h2>
          <p className="auth-brand-tagline">{tagline}</p>
        </div>
        <div className="auth-brand-decoration" />
        <div className="auth-brand-decoration-sm" />
      </div>

      {/* ── Form Panel ── */}
      <div className="auth-form-panel">
        <div className={`auth-form-container${wide ? ' auth-form-container--wide' : ''}`}>
          <FadeIn duration={0.3}>
            {/* Mobile brand header */}
            <div className="auth-mobile-brand">
              <img src="/assets/arbiterlogo.png" alt="Arbiter Coffee" className="auth-mobile-logo" />
              <span className="auth-mobile-name">Arbiter Coffee</span>
            </div>

            {useSlide ? (
              <SlideInUp duration={0.4} delay={0.05}>
                {children}
              </SlideInUp>
            ) : (
              children
            )}
          </FadeIn>
        </div>
      </div>
    </main>
  );
};

AuthSplitLayout.propTypes = {
  tagline: PropTypes.node,
  wide: PropTypes.bool,
  useSlide: PropTypes.bool,
  children: PropTypes.node.isRequired,
};

export default AuthSplitLayout;
