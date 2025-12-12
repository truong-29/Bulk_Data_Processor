/**
 * DatasetList Page - Redesigned with card-based layout
 * @description Hiển thị danh sách datasets với card grid layout, statistics cards, và filter bar
 * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dataset, PaginatedResult } from '../types/schema.types';
import { datasetApi, ApiError } from '../services/api';
import { DatasetCard } from '../components/datasets';
import { StatsCard, EmptyState, SkeletonCard } from '../components/common';
import './DatasetList.css';

interface DatasetListProps {
  onSelectDataset?: (dataset: Dataset) => void;
}

export default function DatasetList({ onSelectDataset }: DatasetListProps) {
  const navigate = useNavigate();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Pagination state
  const [page, setPage] = useState(1);
  const [limit] = useState(12); // 12 cards per page for grid layout
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  
  // Filter/Sort state
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [sortField, setSortField] = useState<string>('createdAt');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');

  // Statistics
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    totalRows: 0,
  });

  const fetchDatasets = useCallback(async () => {
    setLoading(true);
    setError(null);
    
    try {
      const filters: Record<string, string> = {};
      if (statusFilter) {
        filters.status = statusFilter;
      }

      const result: PaginatedResult<Dataset> = await datasetApi.findAll({
        page,
        limit,
        sort: sortField,
        order: sortOrder,
        search: searchTerm || undefined,
        filters: Object.keys(filters).length > 0 ? filters : undefined,
      });
      
      setDatasets(result.data);
      setTotal(result.total);
      setTotalPages(result.totalPages);

      // Calculate statistics from all datasets (not just current page)
      // For now, use current page data - in production, this would be a separate API call
      const activeCount = result.data.filter(d => d.status.toLowerCase() === 'active').length;
      const rowsSum = result.data.reduce((sum, d) => sum + d.rowCount, 0);
      
      setStats({
        total: result.total,
        active: activeCount,
        totalRows: rowsSum,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'An error occurred');
      }
    } finally {
      setLoading(false);
    }
  }, [page, limit, searchTerm, statusFilter, sortField, sortOrder]);

  useEffect(() => {
    fetchDatasets();
  }, [fetchDatasets]);

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
    setPage(1);
  };

  const handleStatusFilter = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setStatusFilter(e.target.value);
    setPage(1);
  };

  const handleSortChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    const [field, order] = value.split('-');
    setSortField(field);
    setSortOrder(order as 'ASC' | 'DESC');
    setPage(1);
  };

  const handleDatasetClick = (dataset: Dataset) => {
    if (onSelectDataset) {
      onSelectDataset(dataset);
    } else {
      navigate(`/datasets/${dataset.id}`);
    }
  };

  const handleImportClick = () => {
    navigate('/');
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

  // Check if filters are applied
  const hasFilters = useMemo(() => {
    return searchTerm !== '' || statusFilter !== '';
  }, [searchTerm, statusFilter]);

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

  const renderSkeletonCards = () => {
    return Array.from({ length: 6 }, (_, index) => (
      <SkeletonCard key={index} size="md" layout="card" lines={4} showIcon={false} />
    ));
  };

  return (
    <div className="dataset-list-container">
      {/* Header Section */}
      <div className="dataset-list-header">
        <div className="header-left">
          <h1><i className="fas fa-database"></i> Dataset Management</h1>
          <p className="dataset-list-subtitle">Total {total} datasets</p>
        </div>
        <button className="import-btn" onClick={handleImportClick}>
          <i className="fas fa-plus"></i> Import Data
        </button>
      </div>

      {/* Statistics Cards - Requirements: 1.1 */}
      <div className="stats-row">
        <StatsCard
          icon="fas fa-folder"
          label="Total Datasets"
          value={stats.total}
          color="blue"
        />
        <StatsCard
          icon="fas fa-check-circle"
          label="Active Datasets"
          value={stats.active}
          color="green"
        />
        <StatsCard
          icon="fas fa-chart-line"
          label="Total Rows"
          value={formatRowCount(stats.totalRows)}
          color="yellow"
        />
      </div>

      {/* Filter Bar - Requirements: 1.5 */}
      <div className="filter-bar">
        <div className="dataset-search-wrapper">
          <input
            type="text"
            className="dataset-search-input"
            placeholder="Search datasets..."
            value={searchTerm}
            onChange={handleSearch}
          />
        </div>
        
        <select
          className="filter-select"
          value={statusFilter}
          onChange={handleStatusFilter}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="importing">Importing</option>
          <option value="error">Error</option>
        </select>
        
        <select
          className="filter-select"
          value={`${sortField}-${sortOrder}`}
          onChange={handleSortChange}
        >
          <option value="createdAt-DESC">Newest first</option>
          <option value="createdAt-ASC">Oldest first</option>
          <option value="name-ASC">Name A-Z</option>
          <option value="name-DESC">Name Z-A</option>
          <option value="rowCount-DESC">Most rows</option>
          <option value="rowCount-ASC">Fewest rows</option>
        </select>
        
        <button className="dataset-refresh-btn" onClick={fetchDatasets} disabled={loading}>
          <i className="fas fa-sync-alt"></i> Refresh
        </button>
      </div>

      {/* Error Message */}
      {error && (
        <div className="dataset-error">
          <span><i className="fas fa-exclamation-triangle"></i> {error}</span>
          <button onClick={() => setError(null)}><i className="fas fa-times"></i></button>
        </div>
      )}

      {/* Loading State - Requirements: 1.7 */}
      {loading && (
        <div className="dataset-grid">
          {renderSkeletonCards()}
        </div>
      )}

      {/* Dataset Cards Grid - Requirements: 1.2, 1.3, 1.4 */}
      {!loading && datasets.length > 0 && (
        <>
          <div className="dataset-grid" data-testid="dataset-grid">
            {datasets.map((dataset) => (
              <DatasetCard
                key={dataset.id}
                dataset={dataset}
                onClick={handleDatasetClick}
              />
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="dataset-pagination-wrapper">
              <div className="pagination-info">
                Showing {(page - 1) * limit + 1} - {Math.min(page * limit, total)} of {total} datasets
              </div>
              {renderPagination()}
            </div>
          )}
        </>
      )}

      {/* Empty State - Requirements: 1.6 */}
      {!loading && datasets.length === 0 && (
        <EmptyState
          icon="fas fa-inbox"
          title="No datasets found"
          description={
            hasFilters
              ? 'No datasets match your filters. Try adjusting your search criteria.'
              : 'Get started by importing a CSV or Excel file to create your first dataset.'
          }
          action={
            hasFilters
              ? {
                  label: 'Clear filters',
                  onClick: () => {
                    setSearchTerm('');
                    setStatusFilter('');
                    setPage(1);
                  },
                }
              : {
                  label: 'Import Data',
                  onClick: handleImportClick,
                }
          }
        />
      )}
    </div>
  );
}
