import React from 'react';
import PropTypes from 'prop-types';
import { ResponsiveContainer, ResponsiveRow, ResponsiveCol } from '../responsive';
import './PublicPageHeader.css';

const PublicPageHeader = ({
  eyebrow,
  title,
  subtitle,
  headingId,
  variant = 'hero',
  align = 'center',
  actions = null,
  className = '',
  children,
}) => {
  if (variant === 'compact') {
    return (
      <header className={`pph-compact ${align === 'left' ? 'pph-left' : 'pph-center'} ${className}`}>
        <ResponsiveContainer>
          {eyebrow && <span className="pph-eyebrow-compact">{eyebrow}</span>}
          <h1 id={headingId} className="pph-compact-title">{title}</h1>
          {subtitle && <p className="pph-compact-subtitle">{subtitle}</p>}
          {actions && <div className="pph-actions">{actions}</div>}
          {children}
        </ResponsiveContainer>
      </header>
    );
  }

  return (
    <section
      aria-labelledby={headingId}
      className={`hero-section pph-hero ${className}`}
    >
      <ResponsiveContainer>
        <ResponsiveRow className="align-items-center">
          <ResponsiveCol lg={8} className={align === 'center' ? 'mx-auto text-center' : ''}>
            {eyebrow && <span className="hero-eyebrow">{eyebrow}</span>}
            <h1 id={headingId} className="hero-title">{title}</h1>
            {subtitle && <p className="hero-subtitle">{subtitle}</p>}
            {actions && <div className="pph-actions">{actions}</div>}
            {children}
          </ResponsiveCol>
        </ResponsiveRow>
      </ResponsiveContainer>
    </section>
  );
};

PublicPageHeader.propTypes = {
  eyebrow: PropTypes.node,
  title: PropTypes.node.isRequired,
  subtitle: PropTypes.node,
  headingId: PropTypes.string,
  variant: PropTypes.oneOf(['hero', 'compact']),
  align: PropTypes.oneOf(['center', 'left']),
  actions: PropTypes.node,
  className: PropTypes.string,
  children: PropTypes.node,
};

export default PublicPageHeader;
