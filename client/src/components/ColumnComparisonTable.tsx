import {
  ColumnDefinition,
  SchemaMatch,
  COLUMN_TYPE_LABELS,
} from '../types/schema.types';
import './ColumnComparisonTable.css';

interface ColumnComparisonTableProps {
  fileColumns: ColumnDefinition[];
  schemaMatch: SchemaMatch;
  existingColumns?: ColumnDefinition[];
}

type ColumnStatus = 'matched' | 'missing' | 'extra' | 'type_mismatch';

interface ComparisonRow {
  columnName: string;
  status: ColumnStatus;
  fileColumn?: ColumnDefinition;
  schemaColumn?: ColumnDefinition;
}

/**
 * ColumnComparisonTable Component
 * So sánh columns giữa file upload và existing schema
 * Requirements: 3.4, 3.6
 */
function ColumnComparisonTable({
  fileColumns,
  schemaMatch,
  existingColumns = [],
}: ColumnComparisonTableProps) {
  const buildComparisonRows = (): ComparisonRow[] => {
    const rows: ComparisonRow[] = [];
    const fileColumnMap = new Map(fileColumns.map((c) => [c.name.toLowerCase(), c]));
    const schemaColumnMap = new Map(
      existingColumns.map((c) => [c.name.toLowerCase(), c])
    );

    // Matched columns
    for (const colName of schemaMatch.matchedColumns) {
      const fileCol = fileColumnMap.get(colName.toLowerCase());
      const schemaCol = schemaColumnMap.get(colName.toLowerCase());

      let status: ColumnStatus = 'matched';
      if (fileCol && schemaCol && fileCol.type !== schemaCol.type) {
        status = 'type_mismatch';
      }

      rows.push({
        columnName: colName,
        status,
        fileColumn: fileCol,
        schemaColumn: schemaCol,
      });
    }

    // Missing columns (in schema but not in file)
    for (const colName of schemaMatch.missingColumns) {
      const schemaCol = schemaColumnMap.get(colName.toLowerCase());
      rows.push({
        columnName: colName,
        status: 'missing',
        schemaColumn: schemaCol,
      });
    }

    // Extra columns (in file but not in schema)
    for (const colName of schemaMatch.extraColumns) {
      const fileCol = fileColumnMap.get(colName.toLowerCase());
      rows.push({
        columnName: colName,
        status: 'extra',
        fileColumn: fileCol,
      });
    }

    return rows;
  };

  const rows = buildComparisonRows();

  const getStatusIcon = (status: ColumnStatus): JSX.Element => {
    const icons: Record<ColumnStatus, JSX.Element> = {
      matched: <i className="fas fa-check-circle"></i>,
      missing: <i className="fas fa-times-circle"></i>,
      extra: <i className="fas fa-plus-circle"></i>,
      type_mismatch: <i className="fas fa-exclamation-triangle"></i>,
    };
    return icons[status];
  };

  const getStatusClass = (status: ColumnStatus): string => {
    return `status-${status.replace('_', '-')}`;
  };

  const stats = {
    matched: rows.filter((r) => r.status === 'matched').length,
    missing: rows.filter((r) => r.status === 'missing').length,
    extra: rows.filter((r) => r.status === 'extra').length,
    typeMismatch: rows.filter((r) => r.status === 'type_mismatch').length,
  };

  return (
    <div className="column-comparison">
      {/* Header */}
      <div className="comparison-header">
        <h3 className="comparison-title"><i className="fas fa-exchange-alt"></i> Column Comparison</h3>
        <div className="comparison-stats">
          <span className="stat matched">
            <i className="fas fa-check-circle"></i> {stats.matched} matched
          </span>
          {stats.typeMismatch > 0 && (
            <span className="stat type-mismatch">
              <i className="fas fa-exclamation-triangle"></i> {stats.typeMismatch} type mismatch
            </span>
          )}
          {stats.missing > 0 && (
            <span className="stat missing">
              <i className="fas fa-times-circle"></i> {stats.missing} missing
            </span>
          )}
          {stats.extra > 0 && (
            <span className="stat extra">
              <i className="fas fa-plus-circle"></i> {stats.extra} extra
            </span>
          )}
        </div>
      </div>

      {/* Schema Info */}
      <div className="schema-info-bar">
        <span className="schema-label">Comparing with:</span>
        <span className="schema-name">{schemaMatch.schemaName}</span>
        <span className="match-badge">
          {schemaMatch.matchPercentage}% match
        </span>
      </div>

      {/* Table */}
      <div className="comparison-table-wrapper">
        <table className="comparison-table">
          <thead>
            <tr>
              <th className="col-status">Status</th>
              <th className="col-name">Column Name</th>
              <th className="col-file">File Type</th>
              <th className="col-schema">Schema Type</th>
              <th className="col-action">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.columnName} className={getStatusClass(row.status)}>
                <td className="col-status">
                  <span className={`status-badge ${getStatusClass(row.status)}`}>
                    {getStatusIcon(row.status)}
                  </span>
                </td>
                <td className="col-name">
                  <span className="column-name">{row.columnName}</span>
                </td>
                <td className="col-file">
                  {row.fileColumn ? (
                    <span className="type-badge file">
                      {COLUMN_TYPE_LABELS[row.fileColumn.type]}
                    </span>
                  ) : (
                    <span className="type-empty">—</span>
                  )}
                </td>
                <td className="col-schema">
                  {row.schemaColumn ? (
                    <span className="type-badge schema">
                      {COLUMN_TYPE_LABELS[row.schemaColumn.type]}
                    </span>
                  ) : (
                    <span className="type-empty">—</span>
                  )}
                </td>
                <td className="col-action">
                  <span className={`action-text ${getStatusClass(row.status)}`}>
                    {row.status === 'matched' && 'Will import'}
                    {row.status === 'type_mismatch' && 'Will convert'}
                    {row.status === 'missing' && 'Will be NULL'}
                    {row.status === 'extra' && 'Will ignore'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Legend */}
      <div className="comparison-legend">
        <div className="legend-item">
          <span className="legend-icon"><i className="fas fa-check-circle"></i></span>
          <span className="legend-text">
            <strong>Matched:</strong> Column exists in both file and schema
          </span>
        </div>
        <div className="legend-item">
          <span className="legend-icon"><i className="fas fa-exclamation-triangle"></i></span>
          <span className="legend-text">
            <strong>Type Mismatch:</strong> Column exists but types differ (will convert)
          </span>
        </div>
        <div className="legend-item">
          <span className="legend-icon"><i className="fas fa-times-circle"></i></span>
          <span className="legend-text">
            <strong>Missing:</strong> Column in schema but not in file (will be NULL)
          </span>
        </div>
        <div className="legend-item">
          <span className="legend-icon"><i className="fas fa-plus-circle"></i></span>
          <span className="legend-text">
            <strong>Extra:</strong> Column in file but not in schema (will be ignored)
          </span>
        </div>
      </div>

      {/* Warnings */}
      {(stats.missing > 0 || stats.typeMismatch > 0) && (
        <div className="comparison-warnings">
          {stats.missing > 0 && (
            <div className="warning-item">
              <span className="warning-icon"><i className="fas fa-exclamation-triangle"></i></span>
              <span>
                {stats.missing} column(s) are missing from your file. These will be
                set to NULL during import.
              </span>
            </div>
          )}
          {stats.typeMismatch > 0 && (
            <div className="warning-item">
              <span className="warning-icon"><i className="fas fa-exclamation-triangle"></i></span>
              <span>
                {stats.typeMismatch} column(s) have different types. Data will be
                converted to match the schema type.
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default ColumnComparisonTable;
