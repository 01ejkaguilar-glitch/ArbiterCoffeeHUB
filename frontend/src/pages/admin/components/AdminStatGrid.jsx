import React from 'react';
import PropTypes from 'prop-types';

const AdminStatGrid = ({ stats = [], className = '' }) => {
  if (!stats.length) return null;

  return (
    <div className={`admin-stat-grid${className ? ` ${className}` : ''}`}>
      {stats.map((stat, idx) => {
        const Icon = stat.icon;
        const tone = stat.tone || 'brand';
        return (
          <div key={stat.key || stat.label || idx} className="admin-stat-card">
            {Icon && (
              <div className={`admin-stat-icon tone-${tone}`} aria-hidden="true">
                <Icon />
              </div>
            )}
            <div className="admin-stat-body">
              <div className="admin-stat-value">{stat.value}</div>
              <div className="admin-stat-label">{stat.label}</div>
              {stat.subtext && <div className="admin-stat-sub">{stat.subtext}</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
};

AdminStatGrid.propTypes = {
  stats: PropTypes.arrayOf(
    PropTypes.shape({
      key: PropTypes.string,
      label: PropTypes.string.isRequired,
      value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
      icon: PropTypes.elementType,
      tone: PropTypes.oneOf(['brand', 'success', 'warning', 'danger', 'info', 'dark']),
      subtext: PropTypes.node,
    })
  ),
  className: PropTypes.string,
};

export default AdminStatGrid;
