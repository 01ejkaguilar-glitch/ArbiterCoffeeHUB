import React from 'react';
import PropTypes from 'prop-types';
import './PortalPageHeader.css';

const PortalPageHeader = ({
  icon: Icon,
  title,
  subtitle,
  realtimeConnected = null,
  badge = null,
  actions = null,
  className = '',
}) => {
  return (
    <header className={`portal-header${className ? ` ${className}` : ''}`}>
      <div className="portal-header-main">
        <div className="portal-header-title-wrap">
          {Icon && (
            <span className="portal-header-icon" aria-hidden="true">
              <Icon />
            </span>
          )}
          <div>
            <div className="portal-header-heading-row">
              <h1 className="portal-header-title">{title}</h1>
              {badge}
            </div>
            {subtitle && <p className="portal-header-subtitle">{subtitle}</p>}
          </div>
        </div>

        {(realtimeConnected !== null || actions) && (
          <div className="portal-header-actions">
            {realtimeConnected !== null && (
              <span
                className={`portal-conn-pill ${realtimeConnected ? 'live' : 'offline'}`}
                aria-label={realtimeConnected ? 'Realtime connection live' : 'Realtime connection offline'}
              >
                <span className="portal-conn-dot" />
                {realtimeConnected ? 'Live' : 'Offline'}
              </span>
            )}
            {actions}
          </div>
        )}
      </div>
    </header>
  );
};

PortalPageHeader.propTypes = {
  icon: PropTypes.elementType,
  title: PropTypes.node.isRequired,
  subtitle: PropTypes.node,
  realtimeConnected: PropTypes.bool,
  badge: PropTypes.node,
  actions: PropTypes.node,
  className: PropTypes.string,
};

export default PortalPageHeader;
