import React from 'react';
import PropTypes from 'prop-types';
import './Button.css';

const ResponsiveButton = ({
  as,
  type = 'button',
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  onClick,
  disabled = false,
  block = false,
  ...props
}) => {
  const hasToWithoutAs = !as && Boolean(props.to);
  const Component = as || (props.href || hasToWithoutAs ? 'a' : 'button');

  const handleClick = (e) => {
    if (disabled) {
      e.preventDefault();
      return;
    }
    if (onClick) {
      onClick(e);
    }
  };

  const classes = `btn btn-${variant} btn-${size}${disabled ? ' disabled' : ''}${block ? ' btn-block' : ''}${className ? ` ${className}` : ''}`;

  const resolvedProps = { ...props };
  if (hasToWithoutAs) {
    resolvedProps.href = resolvedProps.to;
    delete resolvedProps.to;
  }

  const componentProps = {
    className: classes,
    onClick: handleClick,
    ...(Component === 'button' ? { type, disabled } : { 'aria-disabled': disabled || undefined }),
    ...resolvedProps,
  };

  return (
    <Component {...componentProps}>
      {children}
    </Component>
  );
};

ResponsiveButton.propTypes = {
  as: PropTypes.elementType,
  type: PropTypes.string,
  variant: PropTypes.string,
  size: PropTypes.oneOf(['xs', 'sm', 'md', 'lg']),
  className: PropTypes.string,
  children: PropTypes.node.isRequired,
  onClick: PropTypes.func,
  disabled: PropTypes.bool,
  block: PropTypes.bool
};

export default ResponsiveButton;
