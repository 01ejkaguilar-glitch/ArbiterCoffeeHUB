import React from 'react';
import PropTypes from 'prop-types';
import './Badge.css';

const ResponsiveBadge = ({
  variant,
  bg,
  text,
  pill = true,
  className = '',
  children,
  ...props
}) => {
  const resolvedVariant = variant || bg || 'secondary';
  const classes = [
    'ai-badge',
    `ai-badge-${resolvedVariant}`,
    pill === false ? 'ai-badge-square' : '',
    text ? `text-${text}` : '',
    className,
  ].filter(Boolean).join(' ');

  return (
    <span className={classes} {...props}>
      {children}
    </span>
  );
};

ResponsiveBadge.propTypes = {
  variant: PropTypes.string,
  bg: PropTypes.string,
  text: PropTypes.string,
  pill: PropTypes.bool,
  className: PropTypes.string,
  children: PropTypes.node.isRequired,
};

export default ResponsiveBadge;