import React from 'react';
import PropTypes from 'prop-types';
import { FaSearch } from 'react-icons/fa';

const AdminFilterBar = ({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
  searchAriaLabel = 'Search',
  children,
  actions = null,
  className = '',
}) => {
  return (
    <div className={`admin-filter-bar${className ? ` ${className}` : ''}`}>
      {typeof onSearchChange === 'function' && (
        <div className="admin-filter-search">
          <FaSearch className="admin-filter-search-icon" aria-hidden="true" />
          <input
            type="text"
            className="admin-filter-search-input"
            placeholder={searchPlaceholder}
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label={searchAriaLabel}
          />
        </div>
      )}
      {children && <div className="admin-filter-controls">{children}</div>}
      {actions && <div className="admin-filter-actions">{actions}</div>}
    </div>
  );
};

AdminFilterBar.propTypes = {
  searchValue: PropTypes.string,
  onSearchChange: PropTypes.func,
  searchPlaceholder: PropTypes.string,
  searchAriaLabel: PropTypes.string,
  children: PropTypes.node,
  actions: PropTypes.node,
  className: PropTypes.string,
};

export default AdminFilterBar;
