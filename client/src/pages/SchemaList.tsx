/**
 * SchemaList Page
 * @description Hiển thị danh sách schemas với CRUD operations
 * Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6
 */

import { useState, useEffect, useCallback } from 'react';
import { DataSchema, PaginatedResult } from '../types/schema.types';
import { schemaApi, ApiError } from '../services/api';
import { DotsSpinner } from '../components/common';
import './SchemaList.css';

interface SchemaListProps {
  onSelectSchema?: (schema: DataSchema) => void;
  onCreateSchema?: () => void;
  onEditSchema?: (schema: DataSchema) => void;
}

export default function SchemaList({ onSelectSchema, onCreateSchema, onEditSchema }: SchemaListProps) {
  const [schemas, setSchemas] = useState<DataSchema[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Pagination state
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  
  // Filter/Sort state
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState<string>('createdAt');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');

  const fetchSchemas = useCallback(async () => {
    setLoading(true);
    setError(null);
    
    try {
      const result: PaginatedResult<DataSchema> = await schemaApi.findAll({
        page,
        limit,
        sort: sortField,
        order: sortOrder,
        search: searchTerm || undefined,
      });
      
      setSchemas(result.data);
      setTotal(result.total);
      setTotalPages(result.totalPages);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'An error occurred');
      }
    } finally {
      setLoading(false);
    }
  }, [page, limit, searchTerm, sortField, sortOrder]);

  useEffect(() => {
    fetchSchemas();
  }, [fetchSchemas]);

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
    setPage(1);
  };

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC');
    } else {
      setSortField(field);
      setSortOrder('ASC');
    }
    setPage(1);
  };

  const handleDelete = async (schemaId: string, schemaName: string) => {
    if (!confirm(`Are you sure you want to delete schema "${schemaName}"? This action cannot be undone.`)) {
      return;
    }
    
    try {
      await schemaApi.delete(schemaId);
      fetchSchemas();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setError(`Cannot delete schema "${schemaName}" because it is being used by a dataset.`);
        } else {
          setError(err.message);
        }
      } else {
        setError(err instanceof Error ? err.message : 'Failed to delete schema');
      }
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const renderSortIcon = (field: string) => {
    if (sortField !== field) return <span className="sort-icon"><i className="fas fa-sort"></i></span>;
    return <span className="sort-icon active"><i className={`fas fa-sort-${sortOrder === 'ASC' ? 'up' : 'down'}`}></i></span>;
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
        pages.push(1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
      } else {
        pages.push(1, '...', page - 1, page, page + 1, '...', totalPages);
      }
    }
    
    return (
      <div className="pagination">
        <button
          className="pagination-btn"
          onClick={() => setPage(p => Math.max(1, p - 1))}
          disabled={page === 1}
        >
          <i className="fas fa-chevron-left"></i> Previous
        </button>
        
        <div className="pagination-pages">
          {pages.map((p, idx) => (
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
          ))}
        </div>
        
        <button
          className="pagination-btn"
          onClick={() => setPage(p => Math.min(totalPages, p + 1))}
          disabled={page === totalPages}
        >
          Next <i className="fas fa-chevron-right"></i>
        </button>
      </div>
    );
  };

  return (
    <div className="schema-list-container">
      <div className="schema-list-header">
        <div className="header-title">
          <h1><i className="fas fa-project-diagram"></i> Schema Management</h1>
          <p className="schema-list-subtitle">
            Total {total} schemas
          </p>
        </div>
        <button className="create-btn" onClick={onCreateSchema}>
          <i className="fas fa-plus"></i> Create New Schema
        </button>
      </div>

      {/* Filters */}
      <div className="schema-filters">
        <div className="filter-group">
          <div className="search-input-wrapper">
            <i className="fas fa-search search-icon"></i>
            <input
              type="text"
              className="filter-search"
              placeholder="Search by name..."
              value={searchTerm}
              onChange={handleSearch}
            />
          </div>
        </div>
        
        <button className="schema-refresh-btn" onClick={fetchSchemas} disabled={loading}>
          <i className="fas fa-sync-alt"></i> Refresh
        </button>
      </div>

      {/* Error Message */}
      {error && (
        <div className="schema-error">
          <span><i className="fas fa-exclamation-triangle"></i> {error}</span>
          <button onClick={() => setError(null)}><i className="fas fa-times"></i></button>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="schema-loading">
          <DotsSpinner size="md" />
          <span>Loading...</span>
        </div>
      )}

      {/* Schema Table */}
      {!loading && schemas.length > 0 && (
        <>
          <div className="schema-table-wrapper">
            <table className="schema-table">
              <thead>
                <tr>
                  <th onClick={() => handleSort('name')} className="sortable">
                    Schema Name {renderSortIcon('name')}
                  </th>
                  <th>Description</th>
                  <th>Columns</th>
                  <th>Template</th>
                  <th onClick={() => handleSort('createdAt')} className="sortable">
                    Created At {renderSortIcon('createdAt')}
                  </th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {schemas.map((schema) => (
                  <tr key={schema.id}>
                    <td>
                      <div className="schema-name-cell">
                        <span className="schema-name">{schema.name}</span>
                      </div>
                    </td>
                    <td>
                      <span className="schema-description">
                        {schema.description || <em className="no-desc">No description</em>}
                      </span>
                    </td>
                    <td>
                      <span className="column-count">{schema.columns.length} columns</span>
                    </td>
                    <td>
                      {schema.isTemplate ? (
                        <span className="template-badge"><i className="fas fa-check"></i> Template</span>
                      ) : (
                        <span className="no-template">-</span>
                      )}
                    </td>
                    <td>
                      <span className="date-cell">{formatDate(schema.createdAt)}</span>
                    </td>
                    <td>
                      <div className="action-buttons">
                        <button
                          className="action-btn view-btn"
                          onClick={() => onSelectSchema?.(schema)}
                          title="View details"
                        >
                          <i className="fas fa-eye"></i>
                        </button>
                        <button
                          className="action-btn edit-btn"
                          onClick={() => onEditSchema?.(schema)}
                          title="Edit"
                        >
                          <i className="fas fa-edit"></i>
                        </button>
                        <button
                          className="action-btn delete-btn"
                          onClick={() => handleDelete(schema.id, schema.name)}
                          title="Delete schema"
                        >
                          <i className="fas fa-trash-alt"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="schema-pagination-wrapper">
            <div className="pagination-info">
              Showing {(page - 1) * limit + 1} - {Math.min(page * limit, total)} of {total} schemas
            </div>
            {totalPages > 1 && renderPagination()}
          </div>
        </>
      )}

      {/* Empty State */}
      {!loading && schemas.length === 0 && (
        <div className="schema-empty">
          <div className="empty-icon"><i className="fas fa-project-diagram"></i></div>
          <h3>No schemas found</h3>
          <p>
            {searchTerm
              ? 'No schemas match your search criteria.'
              : 'Get started by creating a new schema or uploading a file to auto-generate one.'}
          </p>
          <button className="create-btn-empty" onClick={onCreateSchema}>
            <i className="fas fa-plus"></i> Create First Schema
          </button>
        </div>
      )}
    </div>
  );
}
