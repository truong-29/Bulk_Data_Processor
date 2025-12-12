/**
 * DataTable Component
 * @description Server-side pagination, sorting, filtering table for dynamic data
 * Requirements: 7.1, 7.2, 7.3, 7.4
 */

import { useState, useEffect, useCallback } from 'react';
import {
  ColumnDefinition,
  QueryOptions,
  PaginatedResult,
  FilterValue,
} from '../types/schema.types';
import { DotsSpinner } from './common';
import './DataTable.css';

const API_BASE_URL = 'http://localhost:3000';

interface DataTableProps {
  datasetId: string;
  columns: ColumnDefinition[];
  onRowSelect?: (row: Record<string, unknown>, selected: boolean) => void;
  onCellEdit?: (rowId: string, column: string, value: unknown) => void;
  selectedRows?: Set<string>;
  editable?: boolean;
}

interface DataRow {
  id: string;
  [key: string]: unknown;
}

export default function DataTable({
  datasetId,
  columns,
  onRowSelect,
  onCellEdit,
  selectedRows = new Set(),
  editable = false,
}: DataTableProps) {
  const [data, setData] = useState<DataRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Pagination state
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  // Sort state
  const [sortField, setSortField] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('ASC');

  // Filter state
  const [filters, setFilters] = useState<Record<string, FilterValue>>({});
  const [searchTerm, setSearchTerm] = useState('');

  // Select all state
  const [selectAll, setSelectAll] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const queryOptions: QueryOptions = {
        page,
        limit,
        filters: Object.keys(filters).length > 0 ? filters : undefined,
        search: searchTerm || undefined,
      };

      if (sortField) {
        queryOptions.sort = sortField;
        queryOptions.order = sortOrder;
      }

      const params = new URLSearchParams();
      params.append('page', page.toString());
      params.append('limit', limit.toString());

      if (sortField) {
        params.append('sort', sortField);
        params.append('order', sortOrder);
      }

      if (searchTerm) {
        params.append('search', searchTerm);
      }

      // Add filters
      Object.entries(filters).forEach(([key, value]) => {
        if (typeof value === 'object' && value !== null) {
          if ('min' in value && value.min !== undefined) {
            params.append(`filter[${key}][min]`, String(value.min));
          }
          if ('max' in value && value.max !== undefined) {
            params.append(`filter[${key}][max]`, String(value.max));
          }
          if ('from' in value && value.from !== undefined) {
            params.append(`filter[${key}][from]`, String(value.from));
          }
          if ('to' in value && value.to !== undefined) {
            params.append(`filter[${key}][to]`, String(value.to));
          }
        } else if (value !== undefined && value !== '') {
          params.append(`filter[${key}]`, String(value));
        }
      });

      const response = await fetch(
        `${API_BASE_URL}/datasets/${datasetId}/data?${params}`
      );

      if (!response.ok) {
        throw new Error('Failed to fetch data');
      }

      const result: PaginatedResult<DataRow> = await response.json();
      setData(result.data);
      setTotal(result.total);
      setTotalPages(result.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  }, [datasetId, page, limit, sortField, sortOrder, filters, searchTerm]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [filters, searchTerm]);

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC');
    } else {
      setSortField(field);
      setSortOrder('ASC');
    }
  };

  const handleFilterChange = (columnName: string, value: FilterValue) => {
    setFilters((prev) => {
      const newFilters = { ...prev };
      if (
        value === '' ||
        value === undefined ||
        (typeof value === 'object' &&
          Object.values(value).every((v) => v === undefined || v === ''))
      ) {
        delete newFilters[columnName];
      } else {
        newFilters[columnName] = value;
      }
      return newFilters;
    });
  };

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
  };

  const handleSelectAll = () => {
    const newSelectAll = !selectAll;
    setSelectAll(newSelectAll);
    data.forEach((row) => {
      onRowSelect?.(row, newSelectAll);
    });
  };

  const handleRowSelect = (row: DataRow) => {
    const isSelected = selectedRows.has(row.id);
    onRowSelect?.(row, !isSelected);
  };

  const handlePageSizeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setLimit(Number(e.target.value));
    setPage(1);
  };

  const formatCellValue = (value: unknown, column: ColumnDefinition): string => {
    if (value === null || value === undefined) return '-';

    switch (column.type) {
      case 'boolean':
        return value ? 'Yes' : 'No';
      case 'date':
        return new Date(value as string).toLocaleDateString('en-US');
      case 'datetime':
        return new Date(value as string).toLocaleString('en-US');
      case 'number':
        return typeof value === 'number' ? value.toLocaleString('en-US') : String(value);
      default:
        return String(value);
    }
  };

  const renderSortIcon = (field: string) => {
    if (sortField !== field) return <span className="sort-icon"><i className="fas fa-sort"></i></span>;
    return (
      <span className="sort-icon active"><i className={`fas fa-sort-${sortOrder === 'ASC' ? 'up' : 'down'}`}></i></span>
    );
  };

  const renderPagination = () => {
    const pages: (number | string)[] = [];
    const maxVisiblePages = 5;

    if (totalPages <= maxVisiblePages) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (page <= 3) {
        pages.push(1, 2, 3, 4, '...', totalPages);
      } else if (page >= totalPages - 2) {
        pages.push(
          1,
          '...',
          totalPages - 3,
          totalPages - 2,
          totalPages - 1,
          totalPages
        );
      } else {
        pages.push(1, '...', page - 1, page, page + 1, '...', totalPages);
      }
    }

    return (
      <div className="data-table-pagination">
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
              <span key={idx} className="pagination-ellipsis">
                {p}
              </span>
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

  return (
    <div className="data-table-container">
      {/* Search Bar */}
      <div className="data-table-toolbar">
        <div className="search-box">
          <input
            type="text"
            placeholder="Search all columns..."
            value={searchTerm}
            onChange={handleSearch}
            className="search-input"
          />
        </div>

        <div className="toolbar-actions">
          <select
            value={limit}
            onChange={handlePageSizeChange}
            className="page-size-select"
          >
            <option value={10}>10 / page</option>
            <option value={20}>20 / page</option>
            <option value={50}>50 / page</option>
            <option value={100}>100 / page</option>
          </select>

          <button className="refresh-btn" onClick={fetchData} disabled={loading}>
            <i className="fas fa-sync-alt"></i> Refresh
          </button>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="data-table-error">
          <span><i className="fas fa-exclamation-triangle"></i> {error}</span>
          <button onClick={() => setError(null)}><i className="fas fa-times"></i></button>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="data-table-loading">
          <DotsSpinner size="md" />
          <span>Loading data...</span>
        </div>
      )}

      {/* Table */}
      {!loading && (
        <div className="data-table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                {onRowSelect && (
                  <th className="checkbox-col">
                    <input
                      type="checkbox"
                      checked={selectAll}
                      onChange={handleSelectAll}
                    />
                  </th>
                )}
                {columns.map((col) => (
                  <th
                    key={col.name}
                    className="sortable"
                    onClick={() => handleSort(col.name)}
                  >
                    <div className="th-content">
                      <span className="th-name">{col.name}</span>
                      {renderSortIcon(col.name)}
                    </div>
                    <span className="th-type">{col.type}</span>
                  </th>
                ))}
                {editable && <th className="actions-col">Thao tác</th>}
              </tr>
              {/* Filter Row */}
              <tr className="filter-row">
                {onRowSelect && <th></th>}
                {columns.map((col) => (
                  <th key={`filter-${col.name}`}>
                    <FilterInput
                      column={col}
                      value={filters[col.name]}
                      onChange={(value) => handleFilterChange(col.name, value)}
                    />
                  </th>
                ))}
                {editable && <th></th>}
              </tr>
            </thead>
            <tbody>
              {data.length === 0 ? (
                <tr>
                  <td
                    colSpan={
                      columns.length + (onRowSelect ? 1 : 0) + (editable ? 1 : 0)
                    }
                    className="empty-cell"
                  >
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
                    {onRowSelect && (
                      <td className="checkbox-col">
                        <input
                          type="checkbox"
                          checked={selectedRows.has(row.id)}
                          onChange={() => handleRowSelect(row)}
                        />
                      </td>
                    )}
                    {columns.map((col) => (
                      <td key={`${row.id}-${col.name}`}>
                        {editable && onCellEdit ? (
                          <EditableCell
                            value={row[col.name]}
                            column={col}
                            onSave={(value) => onCellEdit(row.id, col.name, value)}
                          />
                        ) : (
                          formatCellValue(row[col.name], col)
                        )}
                      </td>
                    ))}
                    {editable && (
                      <td className="actions-col">
                        <button className="row-action-btn" title="Delete">
                          <i className="fas fa-trash-alt"></i>
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination Footer */}
      {!loading && data.length > 0 && (
        <div className="data-table-footer">
          <div className="pagination-info">
            Showing {(page - 1) * limit + 1} -{' '}
            {Math.min(page * limit, total)} of {total} rows
          </div>
          {totalPages > 1 && renderPagination()}
        </div>
      )}
    </div>
  );
}

/**
 * FilterInput Component - Renders appropriate filter input based on column type
 */
interface FilterInputProps {
  column: ColumnDefinition;
  value: FilterValue | undefined;
  onChange: (value: FilterValue) => void;
}

function FilterInput({ column, value, onChange }: FilterInputProps) {
  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(e.target.value);
  };

  const handleRangeChange = (
    field: 'min' | 'max' | 'from' | 'to',
    newValue: string
  ) => {
    const currentValue = (value as Record<string, string | number | undefined>) || {};
    onChange({
      ...currentValue,
      [field]: newValue || undefined,
    });
  };

  switch (column.type) {
    case 'number':
    case 'integer':
      return (
        <div className="filter-range">
          <input
            type="number"
            placeholder="Min"
            value={
              (value as { min?: number | string })?.min ?? ''
            }
            onChange={(e) => handleRangeChange('min', e.target.value)}
            className="filter-input filter-input-small"
          />
          <span>-</span>
          <input
            type="number"
            placeholder="Max"
            value={
              (value as { max?: number | string })?.max ?? ''
            }
            onChange={(e) => handleRangeChange('max', e.target.value)}
            className="filter-input filter-input-small"
          />
        </div>
      );

    case 'date':
    case 'datetime':
      return (
        <div className="filter-range">
          <input
            type="date"
            value={(value as { from?: string })?.from ?? ''}
            onChange={(e) => handleRangeChange('from', e.target.value)}
            className="filter-input filter-input-small"
          />
          <span>-</span>
          <input
            type="date"
            value={(value as { to?: string })?.to ?? ''}
            onChange={(e) => handleRangeChange('to', e.target.value)}
            className="filter-input filter-input-small"
          />
        </div>
      );

    case 'boolean':
      return (
        <select
          value={value as string ?? ''}
          onChange={(e) => onChange(e.target.value)}
          className="filter-input"
        >
          <option value="">Tất cả</option>
          <option value="true">Có</option>
          <option value="false">Không</option>
        </select>
      );

    default:
      return (
        <input
          type="text"
          placeholder="Lọc..."
          value={(value as string) ?? ''}
          onChange={handleTextChange}
          className="filter-input"
        />
      );
  }
}

/**
 * EditableCell Component - Inline cell editing
 */
interface EditableCellProps {
  value: unknown;
  column: ColumnDefinition;
  onSave: (value: unknown) => void;
}

function EditableCell({ value, column, onSave }: EditableCellProps) {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState<string>(
    value !== null && value !== undefined ? String(value) : ''
  );

  const handleDoubleClick = () => {
    setEditing(true);
    setEditValue(value !== null && value !== undefined ? String(value) : '');
  };

  const handleBlur = () => {
    setEditing(false);
    // Convert value based on type
    let finalValue: unknown = editValue;
    switch (column.type) {
      case 'number':
        finalValue = editValue ? parseFloat(editValue) : null;
        break;
      case 'integer':
        finalValue = editValue ? parseInt(editValue, 10) : null;
        break;
      case 'boolean':
        finalValue = editValue === 'true';
        break;
    }
    if (finalValue !== value) {
      onSave(finalValue);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleBlur();
    } else if (e.key === 'Escape') {
      setEditing(false);
      setEditValue(value !== null && value !== undefined ? String(value) : '');
    }
  };

  const formatDisplayValue = (): string => {
    if (value === null || value === undefined) return '-';
    switch (column.type) {
      case 'boolean':
        return value ? 'Có' : 'Không';
      case 'date':
        return new Date(value as string).toLocaleDateString('vi-VN');
      case 'datetime':
        return new Date(value as string).toLocaleString('vi-VN');
      case 'number':
        return typeof value === 'number' ? value.toLocaleString('vi-VN') : String(value);
      default:
        return String(value);
    }
  };

  if (editing) {
    return (
      <input
        type={
          column.type === 'number' || column.type === 'integer'
            ? 'number'
            : column.type === 'date'
            ? 'date'
            : column.type === 'datetime'
            ? 'datetime-local'
            : 'text'
        }
        value={editValue}
        onChange={(e) => setEditValue(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        autoFocus
        className="cell-edit-input"
      />
    );
  }

  return (
    <span className="editable-cell" onDoubleClick={handleDoubleClick}>
      {formatDisplayValue()}
    </span>
  );
}
