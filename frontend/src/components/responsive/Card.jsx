import React from 'react';
import PropTypes from 'prop-types';
import './Card.css';

const ResponsiveCard = ({
  children,
  className = '',
  header,
  body,
  footer,
  ...props
}) => {
  const childArray = React.Children.toArray(children);
  const hasCardParts = !body && childArray.some(
    (child) =>
      React.isValidElement(child) &&
      (child.type === ResponsiveCard.Header ||
        child.type === ResponsiveCard.Body ||
        child.type === ResponsiveCard.Footer)
  );

  return (
    <div
      className={`card${className ? ` ${className}` : ''}`}
      {...props}
    >
      {header && <div className="card-header">{header}</div>}
      {hasCardParts ? children : <div className="card-body">{body || children}</div>}
      {footer && <div className="card-footer">{footer}</div>}
    </div>
  );
};

ResponsiveCard.propTypes = {
  children: PropTypes.node,
  className: PropTypes.string,
  header: PropTypes.oneOfType([PropTypes.string, PropTypes.element, PropTypes.node]),
  body: PropTypes.oneOfType([PropTypes.string, PropTypes.element, PropTypes.node]),
  footer: PropTypes.oneOfType([PropTypes.string, PropTypes.element, PropTypes.node])
};

const CardHeader = ({ children, className = '', ...props }) => (
  <div className={`card-header${className ? ` ${className}` : ''}`} {...props}>
    {children}
  </div>
);

const CardBody = ({ children, className = '', ...props }) => (
  <div className={`card-body${className ? ` ${className}` : ''}`} {...props}>
    {children}
  </div>
);

const CardFooter = ({ children, className = '', ...props }) => (
  <div className={`card-footer${className ? ` ${className}` : ''}`} {...props}>
    {children}
  </div>
);

ResponsiveCard.Header = CardHeader;
ResponsiveCard.Body = CardBody;
ResponsiveCard.Footer = CardFooter;

export default ResponsiveCard;