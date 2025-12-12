import { useState } from 'react';
import { ImportError } from '../types';
import './ErrorTable.css';

interface ErrorTableProps {
  errors: ImportError[];
  pageSize?: number;
}

function ErrorTable({ errors, pageSize = 10 }: ErrorTableProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  const totalPages = Math.ceil(errors.length / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const currentErrors = errors.slice(startIndex, endIndex);

  const handlePrevPage = () => {
    setCurrentPage((prev) => Math.max(prev - 1, 1));
  };

  const handleNextPage = () => {
    setCurrentPage((prev) => Math.min(prev + 1, totalPages));
  };

  const toggleRowExpand = (id: string) => {
    setExpandedRows((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const goToPage = (page: number) => {
    setCurrentPage(page);
  };

  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    const maxVisible = 5;
    
    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (currentPage <= 3) {
        for (let i = 1; i <= 4; i++) pages.push(i);
        pages.push('...');
        pages.push(totalPages);
      } else if (currentPage >= totalPages - 2) {
        pages.push(1);
        pages.push('...');
        for (let i = totalPages - 3; i <= totalPages; i++) pages.push(i);
      } else {
        pages.push(1);
        pages.push('...');
        for (let i = currentPage - 1; i <= currentPage + 1; i++) pages.push(i);
        pages.push('...');
        pages.push(totalPages);
      }
    }
    
    return pages;
  };

  return (
    <div className="error-table-container">
      <div className="error-table-header">
        <div className="error-header-left">
          <span className="error-icon"><i className="fas fa-exclamation-triangle"></i></span>
          <h3 className="error-table-title">Import Errors</h3>
        </div>
        <div className="error-count-badge">
          <span className="error-count">{errors.length}</span>
          <span className="error-count-label">errors</span>
        </div>
      </div>

      <div className="error-table-wrapper">
        <table className="error-table">
          <thead>
            <tr>
              <th className="th-row">Row</th>
              <th className="th-message">Error Message</th>
              <th className="th-action">Details</th>
            </tr>
          </thead>
          <tbody>
            {currentErrors.map((error) => {
              const isExpanded = expandedRows.has(error.id);
              return (
                <tr key={error.id} className={isExpanded ? 'expanded' : ''}>
                  <td className="row-number">
                    <span className="row-badge">{error.rowNumber}</span>
                  </td>
                  <td className="error-message-cell">
                    <div className="error-message">{error.errorMessage}</div>
                    {isExpanded && (
                      <div className="raw-data-container">
                        <span className="raw-data-label">Raw Data:</span>
                        <pre className="raw-data-content">
                          {JSON.stringify(error.rawData, null, 2)}
                        </pre>
                      </div>
                    )}
                  </td>
                  <td className="action-cell">
                    <button
                      className={`expand-btn ${isExpanded ? 'expanded' : ''}`}
                      onClick={() => toggleRowExpand(error.id)}
                      title="View details"
                    >
                      <span className="expand-icon"><i className="fas fa-chevron-down"></i></span>
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="pagination">
          <button
            onClick={handlePrevPage}
            disabled={currentPage === 1}
            className="pagination-btn pagination-nav"
          >
            <i className="fas fa-chevron-left"></i> Previous
          </button>
          
          <div className="pagination-pages">
            {getPageNumbers().map((page, index) => (
              typeof page === 'number' ? (
                <button
                  key={index}
                  onClick={() => goToPage(page)}
                  className={`pagination-btn pagination-page ${currentPage === page ? 'active' : ''}`}
                >
                  {page}
                </button>
              ) : (
                <span key={index} className="pagination-ellipsis">{page}</span>
              )
            ))}
          </div>

          <button
            onClick={handleNextPage}
            disabled={currentPage === totalPages}
            className="pagination-btn pagination-nav"
          >
            Next <i className="fas fa-chevron-right"></i>
          </button>
        </div>
      )}

      <div className="pagination-info">
        Showing {startIndex + 1}-{Math.min(endIndex, errors.length)} of {errors.length} errors
      </div>
    </div>
  );
}

export default ErrorTable;
