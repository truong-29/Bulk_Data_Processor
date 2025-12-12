/**
 * DatasetDetail Page
 * @description Dataset detail view with data table, filters, inline editing, bulk delete and export
 * Requirements: 2.1, 2.2, 2.5, 6.2, 7.5, 8.4, 8.5, 8.6
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Dataset,
  FilterValue,
  PaginatedResult,
} from '../types/schema.types';
import { datasetApi, dataApi, exportApi, ApiError } from '../services/api';
import FilterPanel from '../components/FilterPanel';
import InlineEditor from '../components/InlineEditor';
import { DatasetHeader } from '../components/datasets';
import { FloatingActionBar, FloatingActionBarAction, MobileActionsDropdown, MobileAction, DotsSpinner } from '../components/common';
import './DatasetDetail.css';

interface DatasetDetailProps {
  datasetId: string;
  onBack?: () => void;
}

interface DataRow {
  id: string;
  [key: string]: unknown;
}

export default function DatasetDetail({ datasetId, onBack }: DatasetDetailProps) {
  // Dataset metadata
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [loadingDataset, setLoadingDataset] = useState(true);

  // Data state
  const [data, setData] = useState<DataRow[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Pagination
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  // Sort
  const [sortField, setSortField] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('ASC');

  // Filters
  const [filters, setFilters] = useState<Record<string, FilterValue>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [showFilterPanel, setShowFilterPanel] = useState(false);

  // Selection
  const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set());
  const [selectAll, setSelectAll] = useState(false);

  // Export
  const [exporting, setExporting] = useState(false);

  // Fetch dataset metadata
  useEffect(() => {
    const fetchDataset = async () => {
      setLoadingDataset(true);
      try {
        const result = await datasetApi.findOne(datasetId);
        setDataset(result);
      } catch (err) {
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError(err instanceof Error ? err.message : 'Error loading dataset');
        }
      } finally {
        setLoadingDataset(false);
      }
    };
    fetchDataset();
  }, [datasetId]);

  // Fetch data
  const fetchData = useCallback(async () => {
    setLoadingData(true);
    setError(null);

    try {
      const result: PaginatedResult<DataRow> = await dataApi.findAll(datasetId, {
        page,
        limit,
        sort: sortField || undefined,
        order: sortField ? sortOrder : undefined,
        search: searchTerm || undefined,
        filters: Object.keys(filters).length > 0 ? filters : undefined,
      });
      
      setData(result.data);
      setTotal(result.total);
      setTotalPages(result.totalPages);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Error loading data');
      }
    } finally {
      setLoadingData(false);
    }
  }, [datasetId, page, limit, sortField, sortOrder, filters, searchTerm]);

  useEffect(() => {
    if (dataset) {
      fetchData();
    }
  }, [dataset, fetchData]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [filters, searchTerm]);

  // Handlers
  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC');
    } else {
      setSortField(field);
      setSortOrder('ASC');
    }
  };

  const handleFilterChange = (newFilters: Record<string, FilterValue>) => {
    setFilters(newFilters);
  };

  const handleClearFilters = () => {
    setFilters({});
    setSearchTerm('');
  };

  const handleSelectAll = () => {
    const newSelectAll = !selectAll;
    setSelectAll(newSelectAll);
    if (newSelectAll) {
      setSelectedRows(new Set(data.map((row) => row.id)));
    } else {
      setSelectedRows(new Set());
    }
  };

  const handleRowSelect = (rowId: string) => {
    setSelectedRows((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(rowId)) {
        newSet.delete(rowId);
      } else {
        newSet.add(rowId);
      }
      return newSet;
    });
  };

  const handleCellEdit = async (rowId: string, column: string, value: unknown) => {
    try {
      await dataApi.update(datasetId, rowId, { [column]: value });

      // Update local data
      setData((prev) =>
        prev.map((row) =>
          row.id === rowId ? { ...row, [column]: value } : row
        )
      );
    } catch (err) {
      throw err;
    }
  };

  const handleBulkDelete = async () => {
    if (selectedRows.size === 0) return;

    const confirmMessage = `Are you sure you want to delete ${selectedRows.size} selected rows? This action cannot be undone.`;
    if (!confirm(confirmMessage)) return;

    try {
      const result = await dataApi.deleteMany(datasetId, Array.from(selectedRows));

      // Clear selection and refresh
      setSelectedRows(new Set());
      setSelectAll(false);
      fetchData();

      // Update dataset row count
      if (dataset) {
        setDataset({
          ...dataset,
          rowCount: dataset.rowCount - result.deleted,
        });
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Error deleting rows');
      }
    }
  };

  const handleExport = async (format: 'csv' | 'xlsx', exportFiltered: boolean) => {
    setExporting(true);
    try {
      const blob = await exportApi.exportData(datasetId, {
        format,
        search: exportFiltered ? searchTerm || undefined : undefined,
        filters: exportFiltered && Object.keys(filters).length > 0 ? filters : undefined,
      });

      // Download file
      exportApi.downloadFile(blob, `${dataset?.name || 'export'}.${format}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Error exporting data');
      }
    } finally {
      setExporting(false);
    }
  };

  // Handle export from DatasetHeader component
  const handleHeaderExport = (format: 'csv' | 'xlsx') => {
    handleExport(format, false);
  };

  // Handle back navigation
  const handleBack = () => {
    if (onBack) {
      onBack();
    }
  };

  // Handle clear selection for FloatingActionBar
  const handleClearSelection = () => {
    setSelectedRows(new Set());
    setSelectAll(false);
  };

  // Build floating action bar actions
  const floatingActions: FloatingActionBarAction[] = [
    {
      id: 'delete',
      label: `Delete ${selectedRows.size} rows`,
      icon: 'fas fa-trash-alt',
      variant: 'danger',
      onClick: handleBulkDelete,
      disabled: selectedRows.size === 0,
    },
  ];

  const renderSortIcon = (field: string) => {
    if (sortField !== field) return <span className="sort-icon"><i className="fas fa-sort"></i></span>;
    return <span className="sort-icon active"><i className={`fas fa-sort-${sortOrder === 'ASC' ? 'up' : 'down'}`}></i></span>;
  };

  const renderPagination = () => {
    const pages: (number | string)[] = [];
    const maxVisiblePages = 5;

    if (totalPages <= maxVisiblePages) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      if (page <= 3) {
        pages.push(1, 2, 3, 4, '...', totalPages);
      } else if (page >= totalPages - 2) {
        pages.push(1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
      } else {
        pages.push(1, '...', page - 1, page, page + 1, '...', totalPages);
      }
    }

    return (
      <div className="pagination">
        <button
          className="pagination-btn"
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          disabled={page === 1}
        >
          <i className="fas fa-chevron-left"></i> Previous
        </button>
        <div className="pagination-pages">
          {pages.map((p, idx) =>
            typeof p === 'number' ? (
              <button
                key={idx}
                className={`pagination-page ${page === p ? 'active' : ''}`}
                onClick={() => setPage(p)}
              >
                {p}
              </button>
            ) : (
              <span key={idx} className="pagination-ellipsis">{p}</span>
            )
          )}
        </div>
        <button
          className="pagination-btn"
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          disabled={page === totalPages || totalPages === 0}
        >
          Next <i className="fas fa-chevron-right"></i>
        </button>
      </div>
    );
  };

  if (loadingDataset) {
    return (
      <div className="dataset-detail-loading">
        <DotsSpinner size="md" />
        <span>Loading dataset information...</span>
      </div>
    );
  }

  if (!dataset) {
    return (
      <div className="dataset-detail-error">
        <span><i className="fas fa-exclamation-triangle"></i> Dataset not found</span>
        {onBack && <button onClick={onBack}><i className="fas fa-arrow-left"></i> Go back</button>}
      </div>
    );
  }

  const columns = dataset.schema?.columns || [];

  return (
    <div className="dataset-detail-container">
      {/* Header - Using DatasetHeader component */}
      <DatasetHeader
        dataset={dataset}
        onBack={handleBack}
        onExport={handleHeaderExport}
        exporting={exporting}
      />

      {/* Toolbar */}
      <div className="dataset-detail-toolbar">
        <div className="toolbar-left">
          <input
            type="text"
            placeholder="Search..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="search-input"
          />
          <button
            className={`filter-toggle-btn ${showFilterPanel ? 'active' : ''}`}
            onClick={() => setShowFilterPanel(!showFilterPanel)}
          >
            <i className="fas fa-filter"></i> Filters {Object.keys(filters).length > 0 && `(${Object.keys(filters).length})`}
          </button>
        </div>

        <div className="toolbar-right">
          {/* Desktop actions - hidden on mobile */}
          <div className="desktop-actions">
            {selectedRows.size > 0 && (
              <button className="bulk-delete-btn" onClick={handleBulkDelete}>
                <i className="fas fa-trash-alt"></i> Delete {selectedRows.size} rows
              </button>
            )}

            <div className="export-dropdown">
              <button className="export-btn" disabled={exporting}>
                {exporting ? <><i className="fas fa-spinner fa-spin"></i> Exporting...</> : <><i className="fas fa-download"></i> Export</>}
              </button>
              <div className="export-menu">
                <button onClick={() => handleExport('csv', false)}>
                  <i className="fas fa-file-csv"></i> Export all (CSV)
                </button>
                <button onClick={() => handleExport('xlsx', false)}>
                  <i className="fas fa-file-excel"></i> Export all (Excel)
                </button>
                {Object.keys(filters).length > 0 && (
                  <>
                    <hr />
                    <button onClick={() => handleExport('csv', true)}>
                      <i className="fas fa-file-csv"></i> Export filtered (CSV)
                    </button>
                    <button onClick={() => handleExport('xlsx', true)}>
                      <i className="fas fa-file-excel"></i> Export filtered (Excel)
                    </button>
                  </>
                )}
              </div>
            </div>

            <select
              value={limit}
              onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }}
              className="page-size-select"
            >
              <option value={10}>10 / page</option>
              <option value={20}>20 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>

            <button className="refresh-btn" onClick={fetchData} disabled={loadingData}>
              <i className="fas fa-sync-alt"></i>
            </button>
          </div>

          {/* Mobile actions dropdown - Requirements: 6.5 */}
          <MobileActionsDropdown
            actions={[
              ...(selectedRows.size > 0 ? [{
                id: 'delete',
                label: `Delete ${selectedRows.size} rows`,
                icon: 'fa-trash-alt',
                onClick: handleBulkDelete,
                variant: 'danger' as const,
              }] : []),
              {
                id: 'export-csv',
                label: 'Export CSV',
                icon: 'fa-file-csv',
                onClick: () => handleExport('csv', false),
                disabled: exporting,
              },
              {
                id: 'export-xlsx',
                label: 'Export Excel',
                icon: 'fa-file-excel',
                onClick: () => handleExport('xlsx', false),
                disabled: exporting,
              },
              {
                id: 'refresh',
                label: 'Refresh',
                icon: 'fa-sync-alt',
                onClick: fetchData,
                disabled: loadingData,
              },
            ] as MobileAction[]}
          />
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="dataset-detail-error-banner">
          <span><i className="fas fa-exclamation-triangle"></i> {error}</span>
          <button onClick={() => setError(null)}><i className="fas fa-times"></i></button>
        </div>
      )}

      {/* Filter Panel Sidebar Overlay */}
      {showFilterPanel && (
        <div 
          className={`filter-panel-overlay ${showFilterPanel ? 'visible' : ''}`}
          onClick={() => setShowFilterPanel(false)}
        />
      )}

      {/* Filter Panel Sidebar */}
      <div className={`filter-panel-sidebar ${showFilterPanel ? 'open' : ''}`}>
        <div className="filter-panel-sidebar-header">
          <h3><i className="fas fa-filter"></i> Advanced Filters</h3>
          <button 
            className="filter-panel-close-btn"
            onClick={() => setShowFilterPanel(false)}
            aria-label="Close filters"
          >
            <i className="fas fa-times"></i>
          </button>
        </div>
        <div className="filter-panel-sidebar-content">
          <FilterPanel
            columns={columns}
            filters={filters}
            onFilterChange={handleFilterChange}
            onClear={handleClearFilters}
          />
        </div>
      </div>

      {/* Main Content */}
      <div className="dataset-detail-content">
        {/* Data Table */}
        <div className="data-table-section">
          {loadingData ? (
            <div className="table-loading">
              <DotsSpinner size="md" />
              <span>Loading data...</span>
            </div>
          ) : (
            <>
              <div className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th className="checkbox-col">
                        <input
                          type="checkbox"
                          checked={selectAll}
                          onChange={handleSelectAll}
                        />
                      </th>
                      {columns.map((col) => (
                        <th
                          key={col.name}
                          className="sortable"
                          onClick={() => handleSort(col.name)}
                        >
                          <div className="th-content">
                            <span>{col.name}</span>
                            {renderSortIcon(col.name)}
                          </div>
                          <span className="th-type">{col.type}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.length === 0 ? (
                      <tr>
                        <td colSpan={columns.length + 1} className="empty-cell">
                          <div className="empty-state">
                            <span className="empty-icon"><i className="fas fa-inbox"></i></span>
                            <span>No data available</span>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      data.map((row) => (
                        <tr
                          key={row.id}
                          className={selectedRows.has(row.id) ? 'selected' : ''}
                        >
                          <td className="checkbox-col">
                            <input
                              type="checkbox"
                              checked={selectedRows.has(row.id)}
                              onChange={() => handleRowSelect(row.id)}
                            />
                          </td>
                          {columns.map((col) => (
                            <td key={`${row.id}-${col.name}`}>
                              <InlineEditor
                                value={row[col.name]}
                                column={col}
                                onSave={(value) => handleCellEdit(row.id, col.name, value)}
                              />
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Footer */}
              {data.length > 0 && (
                <div className="table-footer">
                  <div className="pagination-info">
                    Showing {(page - 1) * limit + 1} - {Math.min(page * limit, total)} of {total} rows
                    {Object.keys(filters).length > 0 && ' (filtered)'}
                  </div>
                  {totalPages > 1 && renderPagination()}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Schema Info Sidebar */}
      <div className="schema-info-sidebar">
        <h3><i className="fas fa-clipboard-list"></i> Schema ({columns.length} columns)</h3>
        <div className="schema-columns">
          {columns.map((col) => (
            <div key={col.name} className="schema-column-item">
              <div className="column-header">
                <span className="column-name" title={col.name}>{col.name}</span>
                <span className="column-type">{col.type}</span>
              </div>
              {(col.required || col.indexed || col.validation) && (
                <div className="column-meta">
                  {col.required && <span className="meta-badge required" title="Required">*</span>}
                  {col.indexed && <span className="meta-badge indexed" title="Indexed">idx</span>}
                  {col.validation && <span className="meta-badge validation" title={col.validation}>{col.validation}</span>}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Floating Action Bar - Shows when rows are selected */}
      <FloatingActionBar
        selectedCount={selectedRows.size}
        actions={floatingActions}
        onClearSelection={handleClearSelection}
      />
    </div>
  );
}
