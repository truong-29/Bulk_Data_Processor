import { useState, useRef, useEffect } from 'react';
import { BrowserRouter, Routes, Route, NavLink, useNavigate, useParams } from 'react-router-dom';
import ProgressBar from './components/ProgressBar';
import ErrorTable from './components/ErrorTable';
import SystemMetrics from './components/SystemMetrics';
import DynamicFileUpload from './components/DynamicFileUpload';
import { DatasetList, DatasetDetail, SchemaList, SchemaEditor } from './pages';
import { DotsSpinner } from './components/common';
import { useWebSocket } from './hooks/useWebSocket';
import { DataSchema } from './types/schema.types';
import { useSystemMetrics } from './hooks/useSystemMetrics';
import { ProgressData, ImportError, UploadStatus } from './types';

/**
 * Home Page - Bulk Data Processor with Dynamic Schema Upload
 */
function HomePage() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [progress, setProgress] = useState<ProgressData | null>(null);
  const [errors, setErrors] = useState<ImportError[]>([]);
  const lastProcessedRef = useRef<number>(0);
  const startTimeRef = useRef<number>(0);

  const isProcessing =
    progress?.status === UploadStatus.PROCESSING ||
    progress?.status === UploadStatus.PENDING;

  const { metrics, thresholds, error: metricsError } = useSystemMetrics(true, 2000);

  useWebSocket(sessionId, {
    onProgress: (data) => {
      if (data.processedRows >= lastProcessedRef.current) {
        lastProcessedRef.current = data.processedRows;
        setProgress({
          ...data,
          startTime: startTimeRef.current,
        });
      }
    },
    onComplete: (data) => {
      const statusLower = String(data.status).toLowerCase();
      const finalData: ProgressData = {
        ...data,
        percentage: 100,
        processedRows: data.totalRows,
        startTime: startTimeRef.current,
        status: statusLower === 'completed' ? UploadStatus.COMPLETED : 
                statusLower === 'failed' ? UploadStatus.FAILED : data.status,
      };
      lastProcessedRef.current = finalData.processedRows;
      setProgress(finalData);
      if (data.errors) {
        setErrors(data.errors);
      }
    },
  });

  const handleImportStart = (newSessionId: string) => {
    lastProcessedRef.current = 0;
    startTimeRef.current = Date.now();
    setSessionId(newSessionId);
    setProgress({
      sessionId: newSessionId,
      percentage: 0,
      processedRows: 0,
      totalRows: 0,
      status: UploadStatus.PENDING,
      startTime: startTimeRef.current,
    });
    setErrors([]);
  };

  const handleImportComplete = (_datasetId: string) => {
    // Don't auto-navigate - let user stay on success screen
    // User can click "Upload Another File" or navigate manually
  };

  const handleProgressReset = () => {
    setSessionId(null);
    setProgress(null);
    setErrors([]);
    lastProcessedRef.current = 0;
    startTimeRef.current = 0;
  };

  const displayProgress = progress || {
    sessionId: '',
    percentage: 0,
    processedRows: 0,
    totalRows: 0,
    status: UploadStatus.PENDING,
  };

  return (
    <div className="dashboard-grid">
      {/* Left Column - Upload & Progress */}
      <div className="left-column">
        <section className="card upload-card">
          <div className="card-header">
            <h2><i className="fas fa-cloud-upload-alt"></i> Dynamic Schema Upload</h2>
          </div>
          <DynamicFileUpload 
            onImportStart={handleImportStart} 
            onImportComplete={handleImportComplete}
            onReset={handleProgressReset}
            disabled={isProcessing}
            importProgress={progress}
          />
        </section>

        <section className="card progress-card">
          <div className="card-header">
            <h2><i className="fas fa-chart-line"></i> Import Progress</h2>
            {progress && (
              <span className={`status-badge ${displayProgress.status.toLowerCase()}`}>
                {displayProgress.status}
              </span>
            )}
          </div>
          <ProgressBar progress={displayProgress} />
        </section>
      </div>

      {/* Right Column - System Info */}
      <div className="right-column">
        <section className="card metrics-card">
          <div className="card-header">
            <h2><i className="fas fa-desktop"></i> System Monitor</h2>
          </div>
          <SystemMetrics metrics={metrics} error={metricsError} thresholds={thresholds} />
        </section>

        <section className="card info-card">
          <div className="card-header">
            <h2><i className="fas fa-info-circle"></i> Quick Guide</h2>
          </div>
          <div className="info-content">
            <div className="info-item">
              <span className="info-icon"><i className="fas fa-upload"></i></span>
              <span>Upload CSV or Excel file</span>
            </div>
            <div className="info-item">
              <span className="info-icon"><i className="fas fa-cog"></i></span>
              <span>Preview & configure schema</span>
            </div>
            <div className="info-item">
              <span className="info-icon"><i className="fas fa-tasks"></i></span>
              <span>Monitor real-time progress</span>
            </div>
            <div className="info-tip">
              <span className="tip-icon"><i className="fas fa-lightbulb"></i></span>
              <span>Auto-detect schema or match with existing datasets</span>
            </div>
          </div>
        </section>
      </div>

      {/* Error Table - Full Width */}
      {errors.length > 0 && (
        <section className="card error-card full-width">
          <ErrorTable errors={errors} />
        </section>
      )}
    </div>
  );
}

/**
 * Datasets Page - List all datasets
 */
function DatasetsPage() {
  const navigate = useNavigate();

  const handleSelectDataset = (dataset: { id: string }) => {
    navigate(`/datasets/${dataset.id}`);
  };

  return (
    <div className="page-container">
      <DatasetList onSelectDataset={handleSelectDataset} />
    </div>
  );
}

/**
 * Dataset Detail Page
 */
function DatasetDetailPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();

  const handleBack = () => {
    navigate('/datasets');
  };

  if (!id) {
    return (
      <div className="page-container">
        <p>Dataset not found</p>
      </div>
    );
  }

  return (
    <div className="page-container full-width">
      <DatasetDetail datasetId={id} onBack={handleBack} />
    </div>
  );
}

/**
 * Schemas Page - List all schemas
 */
function SchemasPage() {
  const navigate = useNavigate();

  const handleSelectSchema = (schema: DataSchema) => {
    navigate(`/schemas/${schema.id}`);
  };

  const handleCreateSchema = () => {
    navigate('/schemas/new');
  };

  const handleEditSchema = (schema: DataSchema) => {
    navigate(`/schemas/${schema.id}/edit`);
  };

  return (
    <div className="page-container">
      <SchemaList 
        onSelectSchema={handleSelectSchema}
        onCreateSchema={handleCreateSchema}
        onEditSchema={handleEditSchema}
      />
    </div>
  );
}

/**
 * Schema Create Page
 */
function SchemaCreatePage() {
  const navigate = useNavigate();

  const handleSave = () => {
    navigate('/schemas');
  };

  const handleCancel = () => {
    navigate('/schemas');
  };

  return (
    <div className="page-container">
      <SchemaEditor onSave={handleSave} onCancel={handleCancel} />
    </div>
  );
}

/**
 * Schema Edit Page
 */
function SchemaEditPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [schema, setSchema] = useState<DataSchema | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (id) {
      import('./services/api').then(({ schemaApi }) => {
        schemaApi.findOne(id)
          .then(setSchema)
          .catch(() => navigate('/schemas'))
          .finally(() => setLoading(false));
      });
    }
  }, [id, navigate]);

  const handleSave = () => {
    navigate('/schemas');
  };

  const handleCancel = () => {
    navigate('/schemas');
  };

  if (loading) {
    return (
      <div className="page-container">
        <div style={{ textAlign: 'center', padding: '4rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
          <DotsSpinner size="md" />
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <SchemaEditor schema={schema} onSave={handleSave} onCancel={handleCancel} />
    </div>
  );
}

/**
 * Main App Component with Routing
 */
function AppContent() {
  return (
    <div className="app">
      <header className="app-header">
        <div className="header-content">
          <div className="header-left">
            <div className="header-logo"><i className="fas fa-database"></i></div>
            <div className="header-text">
              <h1>Bulk Data Processor</h1>
              <p className="header-subtitle">Fast bulk data import solution</p>
            </div>
          </div>
          <nav className="header-nav">
            <NavLink to="/" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'} end>
              <i className="fas fa-home"></i> Home
            </NavLink>
            <NavLink to="/datasets" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>
              <i className="fas fa-table"></i> Datasets
            </NavLink>
            <NavLink to="/schemas" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>
              <i className="fas fa-project-diagram"></i> Schemas
            </NavLink>
          </nav>
          <div className="header-right">
            <div className="header-status">
              <span className="status-dot"></span>
              <span>System Online</span>
            </div>
            <span className="version-badge">v1.0</span>
          </div>
        </div>
      </header>

      <main className="app-main">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/datasets" element={<DatasetsPage />} />
          <Route path="/datasets/:id" element={<DatasetDetailPage />} />
          <Route path="/schemas" element={<SchemasPage />} />
          <Route path="/schemas/new" element={<SchemaCreatePage />} />
          <Route path="/schemas/:id/edit" element={<SchemaEditPage />} />
        </Routes>
      </main>

      <footer className="app-footer">
        <p>© 2025 Bulk Data Processor. All rights reserved.</p>
      </footer>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}

export default App;
