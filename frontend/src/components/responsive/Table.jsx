import React from 'react';
import PropTypes from 'prop-types';
import './Table.css';

const ResponsiveTable = ({
  columns,
  data,
  loading = false,
  emptyMessage = 'No data found',
  className = '',
  children,
  ...props
}) => {
  if (loading) {
    return <div className="table-loading">Loading...</div>;
  }

  // Declarative children mode (<table><thead>...</thead><tbody>...</tbody></table>)
  if (!columns && children) {
    return (
      <div className="table-responsive">
        <table className={`table table-striped table-hover${className ? ` ${className}` : ''}`} {...props}>
          {children}
        </table>
      </div>
    );
  }

  if (!data || data.length === 0) {
    return <div className="table-empty">{emptyMessage}</div>;
  }

  const safeColumns = Array.isArray(columns) ? columns : [];

  // Merge any <ResponsiveTable.Column accessor="..." Cell={...} /> overrides
  const columnOverrides = {};
  React.Children.toArray(children).forEach((child) => {
    if (React.isValidElement(child) && child.type === ResponsiveTable.Column && child.props?.accessor) {
      columnOverrides[child.props.accessor] = child.props;
    }
  });

  const mergedColumns = safeColumns.map((col) => {
    const key = col.accessor || (typeof col.Header === 'string' ? col.Header.toLowerCase().replace(/\s+/g, '-') : '');
    const override = columnOverrides[key];
    return {
      ...col,
      ...(override || {}),
      _key: key,
    };
  });

  return (
    <div className="table-responsive">
      <table className={`table table-striped table-hover${className ? ` ${className}` : ''}`} {...props}>
        <thead>
          <tr>
            {mergedColumns.map((col, index) => (
              <th key={col._key || index} scope="col">
                {col.Header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, rowIndex) => {
            const originalRow = row && row.original ? row.original : row;
            return (
              <tr key={originalRow?.id ?? rowIndex}>
                {mergedColumns.map((col, colIndex) => {
                  const key = col._key;
                  const value = row[key];
                  const dataLabel = typeof col.Header === 'string' ? col.Header : '';
                  if (typeof col.Cell === 'function') {
                    const rowArg = { original: originalRow, values: row };
                    const cellArg = { value, row: rowArg, column: col };
                    return (
                      <td key={colIndex} data-label={dataLabel}>
                        {col.Cell({ value, row: rowArg, cell: cellArg })}
                      </td>
                    );
                  }
                  return (
                    <td key={colIndex} data-label={dataLabel}>
                      {value !== undefined && value !== null ? value : ''}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

ResponsiveTable.Column = () => null;

ResponsiveTable.propTypes = {
  columns: PropTypes.arrayOf(
    PropTypes.shape({
      Header: PropTypes.node.isRequired,
      accessor: PropTypes.string,
      Cell: PropTypes.func,
    })
  ),
  data: PropTypes.arrayOf(PropTypes.object),
  loading: PropTypes.bool,
  emptyMessage: PropTypes.node,
  className: PropTypes.string,
  children: PropTypes.node,
};

export default ResponsiveTable;
