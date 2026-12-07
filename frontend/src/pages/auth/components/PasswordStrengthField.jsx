import React, { useMemo } from 'react';
import PropTypes from 'prop-types';
import { FaLock, FaEye, FaEyeSlash, FaCheck, FaCircle } from 'react-icons/fa';

export const getPasswordStrength = (pw) => {
  if (!pw) return { score: 0, label: '' };
  let score = 0;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw)) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const labels = ['', 'Weak', 'Fair', 'Fair', 'Good', 'Strong'];
  return { score: Math.min(4, score), label: labels[score] };
};

const ReqItem = ({ met, children }) => (
  <span className={`auth-req-item${met ? ' met' : ''}`}>
    {met
      ? <FaCheck className="auth-req-icon" aria-hidden="true" />
      : <FaCircle className="auth-req-icon" aria-hidden="true" />
    }
    {children}
  </span>
);

const PasswordStrengthField = ({
  id,
  name = 'password',
  label = 'Password',
  value,
  onChange,
  showPassword,
  onToggleShow,
  placeholder = 'Create a strong password',
  autoComplete = 'new-password',
  error = null,
  errorId = null,
  reqsId = 'pw-reqs',
  describedBy = null,
}) => {
  const strength = useMemo(() => getPasswordStrength(value), [value]);
  const pwReqs = useMemo(() => ({
    length: value.length >= 12,
    lower: /[a-z]/.test(value),
    upper: /[A-Z]/.test(value),
    digit: /\d/.test(value),
    special: /[^A-Za-z0-9]/.test(value),
  }), [value]);

  const resolvedDescribedBy = describedBy || `${reqsId}${errorId ? ` ${errorId}` : ''}`;

  return (
    <div className="auth-field">
      <label htmlFor={id} className="auth-field-label">
        <FaLock aria-hidden="true" />
        {label}
        <span className="auth-field-required" aria-label="required">*</span>
      </label>
      <div className="auth-password-wrapper">
        <input
          id={id}
          type={showPassword ? 'text' : 'password'}
          name={name}
          className={`auth-input${error ? ' is-invalid' : ''}`}
          value={value}
          onChange={onChange}
          required
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-required="true"
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={resolvedDescribedBy}
        />
        <button
          type="button"
          className="auth-password-toggle"
          onClick={onToggleShow}
          aria-label={showPassword ? 'Hide password' : 'Show password'}
        >
          {showPassword ? <FaEyeSlash /> : <FaEye />}
        </button>
      </div>

      {error && (
        <span className="auth-field-error" id={errorId || undefined} role="alert">
          {Array.isArray(error) ? error[0] : error}
        </span>
      )}

      {value && (
        <div className="auth-password-strength" aria-live="polite">
          <div className="auth-strength-bar-track">
            <div className="auth-strength-bar-fill" data-strength={strength.score} />
          </div>
          <div className="auth-strength-label" data-strength={strength.score}>
            {strength.label}
          </div>
        </div>
      )}

      <div className="auth-password-reqs" id={reqsId}>
        <ReqItem met={pwReqs.length}>12+ characters</ReqItem>
        <ReqItem met={pwReqs.lower}>Lowercase letter</ReqItem>
        <ReqItem met={pwReqs.upper}>Uppercase letter</ReqItem>
        <ReqItem met={pwReqs.digit}>Number</ReqItem>
        <ReqItem met={pwReqs.special}>Special character</ReqItem>
      </div>
    </div>
  );
};

PasswordStrengthField.propTypes = {
  id: PropTypes.string.isRequired,
  name: PropTypes.string,
  label: PropTypes.string,
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  showPassword: PropTypes.bool.isRequired,
  onToggleShow: PropTypes.func.isRequired,
  placeholder: PropTypes.string,
  autoComplete: PropTypes.string,
  error: PropTypes.oneOfType([PropTypes.string, PropTypes.array]),
  errorId: PropTypes.string,
  reqsId: PropTypes.string,
  describedBy: PropTypes.string,
};

export default PasswordStrengthField;
