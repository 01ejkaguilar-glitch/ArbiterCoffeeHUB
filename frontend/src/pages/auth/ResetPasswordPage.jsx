import React, { useState, useMemo, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  FaLock, FaEye, FaEyeSlash, FaExclamationCircle,
  FaTimes, FaArrowLeft,
} from 'react-icons/fa';
import apiService from '../../services/api.service';
import { API_ENDPOINTS } from '../../config/api';
import { useToast } from '../../components/animations/Toast';
import AuthSplitLayout from './components/AuthSplitLayout';
import PasswordStrengthField, { getPasswordStrength } from './components/PasswordStrengthField';
import {
  ResponsiveForm,
} from '@/components/responsive';

const ResetPasswordPage = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const emailFromUrl = searchParams.get('email') || '';

  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const navigate = useNavigate();
  const toast = useToast();

  const strength = useMemo(() => getPasswordStrength(password), [password]);

  const handleSubmit = useCallback(async (e) => {
    e.preventDefault();

    if (!token || !emailFromUrl) {
      setError('This reset link is invalid or has expired. Please request a new one.');
      return;
    }
    if (password !== passwordConfirmation) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    setError('');
    setFieldErrors({});

    try {
      await apiService.post(API_ENDPOINTS.AUTH.RESET_PASSWORD, {
        token,
        email: emailFromUrl,
        password,
        password_confirmation: passwordConfirmation,
      });
      toast.success('Password reset successfully! Please sign in.');
      navigate('/login');
    } catch (err) {
      const status = err?.response?.status;
      const data = err?.response?.data;
      if (status === 422 && data?.errors) {
        setFieldErrors(data.errors);
        setError(data.message || 'Please fix the errors below.');
      } else if (status === 400) {
        // Expired or invalid token
        setError(
          data?.message ||
          'This reset link has expired or is invalid. Please request a new one.'
        );
      } else if (status === 429) {
        setError('Too many attempts. Please wait before trying again.');
      } else {
        setError('An unexpected error occurred. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }, [token, emailFromUrl, password, passwordConfirmation, toast, navigate]);

  /* Invalid link — no token in URL */
  if (!token || !emailFromUrl) {
    return (
      <AuthSplitLayout useSlide={false}>
        <div className="auth-success-state">
          <div className="auth-alert auth-alert--error" role="alert" style={{ marginBottom: 'var(--spacing-6)' }}>
            <FaExclamationCircle className="auth-alert-icon" aria-hidden="true" />
            <span>This reset link is invalid or missing. Please request a new one.</span>
          </div>
          <Link to="/forgot-password" className="auth-submit-btn" style={{ textDecoration: 'none', display: 'flex' }}>
            Request New Link
          </Link>
        </div>
        <p className="auth-footer">
          <Link to="/login" className="auth-footer-link auth-footer-link--back">
            <FaArrowLeft aria-hidden="true" />
            Back to Sign In
          </Link>
        </p>
      </AuthSplitLayout>
    );
  }

  return (
    <AuthSplitLayout>
      <header className="auth-header">
                <h1 id="reset-heading" className="auth-heading">Set New Password</h1>
                <p className="auth-subheading">
                  Resetting password for <strong>{emailFromUrl}</strong>
                </p>
              </header>

              {error && (
                <div className="auth-alert auth-alert--error" role="alert">
                  <FaExclamationCircle className="auth-alert-icon" aria-hidden="true" />
                  <span>{error}</span>
                  <button
                    type="button"
                    className="auth-alert-dismiss"
                    onClick={() => setError('')}
                    aria-label="Dismiss error"
                  >
                    <FaTimes />
                  </button>
                </div>
              )}

              <ResponsiveForm onSubmit={handleSubmit} aria-labelledby="reset-heading" noValidate>
                {/* New Password */}
                <PasswordStrengthField
                  id="reset-password"
                  name="password"
                  label="New Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  showPassword={showPassword}
                  onToggleShow={() => setShowPassword((v) => !v)}
                  error={fieldErrors.password}
                  reqsId="reset-pw-reqs"
                  describedBy="reset-pw-reqs"
                />

                {/* Confirm Password */}
                <div className="auth-field">
                  <label htmlFor="reset-password-confirm" className="auth-field-label">
                    <FaLock aria-hidden="true" />
                    Confirm New Password
                    <span className="auth-field-required" aria-label="required">*</span>
                  </label>
                  <div className="auth-password-wrapper">
                    <input
                      id="reset-password-confirm"
                      type={showConfirm ? 'text' : 'password'}
                      className={`auth-input${
                        passwordConfirmation && passwordConfirmation !== password
                          ? ' is-invalid'
                          : ''
                      }`}
                      value={passwordConfirmation}
                      onChange={(e) => setPasswordConfirmation(e.target.value)}
                      required
                      placeholder="Re-enter your password"
                      autoComplete="new-password"
                      aria-required="true"
                    />
                    <button
                      type="button"
                      className="auth-password-toggle"
                      onClick={() => setShowConfirm((v) => !v)}
                      aria-label={showConfirm ? 'Hide password' : 'Show password'}
                    >
                      {showConfirm ? <FaEyeSlash /> : <FaEye />}
                    </button>
                  </div>
                  {passwordConfirmation && passwordConfirmation !== password && (
                    <span className="auth-field-error" role="alert">Passwords do not match</span>
                  )}
                </div>

                {/* Submit */}
                <button
                  type="submit"
                  className="auth-submit-btn"
                  disabled={
                    loading ||
                    !password ||
                    !passwordConfirmation ||
                    password !== passwordConfirmation ||
                    strength.score < 3
                  }
                >
                  {loading ? (
                    <>
                      <span className="auth-spinner" />
                      Resetting password…
                    </>
                  ) : (
                    'Reset Password'
                  )}
                </button>
              </ResponsiveForm>

              <p className="auth-footer">
                <Link to="/login" className="auth-footer-link auth-footer-link--back">
                  <FaArrowLeft aria-hidden="true" />
                  Back to Sign&nbsp;In
                </Link>
              </p>
    </AuthSplitLayout>
  );
};

export default ResetPasswordPage;
