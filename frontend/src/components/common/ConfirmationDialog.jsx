/**
 * Reusable Confirmation Dialog Component
 * Used for confirming destructive actions across the application
 */

import React from 'react';
import { ResponsiveModal, ResponsiveButton } from '../responsive';
import { FaExclamationTriangle, FaTrash, FaTimes, FaCheck } from 'react-icons/fa';

const ConfirmationDialog = ({
  show,
  onHide,
  onConfirm,
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger',
  icon: CustomIcon = FaExclamationTriangle,
  confirmIcon: ConfirmIcon,
  isLoading = false
}) => {
  const ResolvedConfirmIcon = ConfirmIcon || (variant === 'danger' ? FaTrash : FaCheck);
  return (
    <ResponsiveModal show={show} onHide={onHide} centered>
      <ResponsiveModal.Header closeButton onHide={onHide}>
        <ResponsiveModal.Title className="d-flex align-items-center">
          <CustomIcon className="me-2" style={{ color: variant === 'danger' ? 'var(--color-danger, #C41E3A)' : variant === 'primary' || variant === 'success' ? 'var(--color-dark-green, #006837)' : 'var(--color-warning, #9B6B00)' }} />
          {title}
        </ResponsiveModal.Title>
      </ResponsiveModal.Header>
      <ResponsiveModal.Body>
        <p className="mb-0">{message}</p>
      </ResponsiveModal.Body>
      <ResponsiveModal.Footer>
        <ResponsiveButton variant="outline-secondary" onClick={onHide} disabled={isLoading}>
          <FaTimes className="me-1" />
          {cancelText}
        </ResponsiveButton>
        <ResponsiveButton variant={variant} onClick={onConfirm} disabled={isLoading}>
          {isLoading ? (
            <>
              <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
              Processing...
            </>
          ) : (
            <>
              <ResolvedConfirmIcon className="me-1" />
              {confirmText}
            </>
          )}
        </ResponsiveButton>
      </ResponsiveModal.Footer>
    </ResponsiveModal>
  );
};

export default ConfirmationDialog;
