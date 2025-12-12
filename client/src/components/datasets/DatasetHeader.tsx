/**
 * DatasetHeader Component
 * @description Header card for dataset detail page with back button, info, stats and export
 * Requirements: 2.1, 2.6
 */
import React, { useState } from 'react';
import './DatasetHeader.css';

export interface DatasetHeaderProps {
  dataset: {
    id: string;
    name: string;
    description?: string;
    status: string;
    rowCount: number;
    createdAt: string;
    schema?: {
      name: string;
    };
  };
  onBack: () => void;
  onExport: (format: 'csv' | 'xlsx') => void;
  exporting?: boolean;
}

export const DatasetHeader: React.FC<DatasetHeaderProps> = ({
  dataset,
  onBack,
  onExport,
  exporting = false,
}) => {
  const [showExportMenu, setShowExportMenu] = useState(false);

  const formatDate = (dateString: string): string => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const formatRowCount = (count: number): string => {
    if (count >= 1000000) {
      return `${(count / 1000000).toFixed(1)}M`;
    }
    if (count >= 1000) {
      return `${(count / 1000).toFixed(1)}K`;
    }
    return count.toLocaleString();
  };

  const getStatusClass = (status: string): string => {
    const statusLower = status.toLowerCase();
    if (statusLower === 'active' || statusLower === 'completed') return 'success';
    if (statusLower === 'importing' || statusLower === 'pending') return 'warning';
    if (statusLower === 'error' || statusLower === 'failed') return 'error';
    return 'default';
  };

  const handleExportClick = (format: 'csv' | 'xlsx') => {
    setShowExportMenu(false);
    onExport(format);
  };

  return (
    <div className="dataset-header">
      <div className="dataset-header__top">
        <button className="dataset-header__back-btn" onClick={onBack}>
          <i className="fas fa-arrow-left"></i>
          <span>Go back</span>
        </button>
        
        <div className="dataset-header__actions">
          <div className="dataset-header__export-dropdown">
            <button
              className="dataset-header__export-btn"
              onClick={() => setShowExportMenu(!showExportMenu)}
              disabled={exporting}
            >
              {exporting ? (
                <>
                  <i className="fas fa-spinner fa-spin"></i>
                  <span>Exporting...</span>
                </>
              ) : (
                <>
                  <i className="fas fa-download"></i>
                  <span>Export</span>
                  <i className="fas fa-chevron-down"></i>
                </>
              )}
            </button>
            
            {showExportMenu && !exporting && (
              <div className="dataset-header__export-menu">
                <button onClick={() => handleExportClick('csv')}>
                  <i className="fas fa-file-csv"></i>
                  <span>Export CSV</span>
                </button>
                <button onClick={() => handleExportClick('xlsx')}>
                  <i className="fas fa-file-excel"></i>
                  <span>Export Excel</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="dataset-header__content">
        <div className="dataset-header__info">
          <div className="dataset-header__title-row">
            <h1 className="dataset-header__name">{dataset.name}</h1>
            <span className={`dataset-header__status dataset-header__status--${getStatusClass(dataset.status)}`}>
              {dataset.status}
            </span>
          </div>
          
          {dataset.description && (
            <p className="dataset-header__description">{dataset.description}</p>
          )}
        </div>

        <div className="dataset-header__stats">
          <div className="dataset-header__stat">
            <i className="dataset-header__stat-icon fas fa-table"></i>
            <div className="dataset-header__stat-content">
              <span className="dataset-header__stat-value">{formatRowCount(dataset.rowCount)}</span>
              <span className="dataset-header__stat-label">rows</span>
            </div>
          </div>

          <div className="dataset-header__stat-divider"></div>

          <div className="dataset-header__stat">
            <i className="dataset-header__stat-icon fas fa-clipboard-list"></i>
            <div className="dataset-header__stat-content">
              <span className="dataset-header__stat-value">{dataset.schema?.name || 'N/A'}</span>
              <span className="dataset-header__stat-label">Schema</span>
            </div>
          </div>

          <div className="dataset-header__stat-divider"></div>

          <div className="dataset-header__stat">
            <i className="dataset-header__stat-icon fas fa-calendar-alt"></i>
            <div className="dataset-header__stat-content">
              <span className="dataset-header__stat-value">{formatDate(dataset.createdAt)}</span>
              <span className="dataset-header__stat-label">Created</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DatasetHeader;
