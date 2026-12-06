import React, { createContext, useContext } from 'react';
import PropTypes from 'prop-types';
import './Modal.css';

const ModalContext = createContext({ onHide: () => {} });

const ResponsiveModal = ({
  show = false,
  onHide,
  children,
  backdrop = true,
  keyboard = true,
  size,
  centered = false,
  className = '',
  ...props
}) => {
  if (!show) {
    return null;
  }

  const handleKeyDown = (e) => {
    if (keyboard && e.key === 'Escape' && onHide) {
      onHide();
    }
  };

  const handleBackdropClick = (e) => {
    if (backdrop && backdrop !== 'static' && e.target === e.currentTarget && onHide) {
      onHide();
    }
  };

  const dialogClasses = [
    'modal-dialog',
    size ? `modal-${size}` : '',
    centered ? 'modal-dialog-centered' : '',
  ].filter(Boolean).join(' ');

  return (
    <ModalContext.Provider value={{ onHide: onHide || (() => {}) }}>
      {backdrop && <div className="modal-backdrop fade show" />}
      <div
        className={`modal fade show d-block${className ? ` ${className}` : ''}`}
        tabIndex="-1"
        role="dialog"
        style={{ display: 'block' }}
        onKeyDown={handleKeyDown}
        onClick={handleBackdropClick}
        {...props}
      >
        <div className={dialogClasses} role="document">
          <div className="modal-content">
            {children}
          </div>
        </div>
      </div>
    </ModalContext.Provider>
  );
};

ResponsiveModal.propTypes = {
  show: PropTypes.bool,
  onHide: PropTypes.func,
  children: PropTypes.node.isRequired,
  backdrop: PropTypes.oneOfType([PropTypes.bool, PropTypes.string]),
  keyboard: PropTypes.bool,
  size: PropTypes.string,
  centered: PropTypes.bool,
  className: PropTypes.string,
};

const ModalHeader = ({
  children,
  className = '',
  closeButton = false,
  onHide: propOnHide,
  ...props
}) => {
  const ctx = useContext(ModalContext);
  const handleClose = propOnHide || ctx.onHide;
  return (
    <div className={`modal-header ${className}`} {...props}>
      {children}
      {closeButton && (
        <button
          type="button"
          className="btn-close"
          aria-label="Close"
          onClick={handleClose}
        />
      )}
    </div>
  );
};
ResponsiveModal.Header = ModalHeader;

const ModalTitle = ({
  children,
  className = '',
  ...props
}) => (
  <h5 className={`modal-title ${className}`} {...props}>
    {children}
  </h5>
);
ResponsiveModal.Title = ModalTitle;

const ModalCloseButton = ({
  children,
  className = '',
  onClick,
  ...props
}) => {
  const ctx = useContext(ModalContext);
  return (
    <button
      type="button"
      className={`btn-close ${className}`}
      aria-label="Close"
      onClick={onClick || ctx.onHide}
      {...props}
    >
      {children}
    </button>
  );
};
ResponsiveModal.CloseButton = ModalCloseButton;

ResponsiveModal.Body = ({
  children,
  className = '',
  ...props
}) => (
  <div className={`modal-body ${className}`} {...props}>
    {children}
  </div>
);

ResponsiveModal.Footer = ({
  children,
  className = '',
  ...props
}) => (
  <div className={`modal-footer ${className}`} {...props}>
    {children}
  </div>
);

export default ResponsiveModal;
