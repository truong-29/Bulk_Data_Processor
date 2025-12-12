# Bulk Data Processor

A high-performance bulk data processing system with Event-Driven architecture and asynchronous processing. Supports importing CSV/Excel files up to millions of rows with real-time progress tracking and dynamic schema management.

## Key Features

- **Large File Upload**: Support CSV/Excel files up to 100MB with stream processing
- **Asynchronous Processing**: Queue-based processing with BullMQ, non-blocking API server
- **Batch Processing**: Group data (500 rows/batch) to optimize database operations
- **Real-time Progress**: WebSocket with adaptive throttling and client-side interpolation
- **Dynamic Schema**: Auto-detect column types, create/manage schemas, match existing schemas
- **Dataset Management**: CRUD operations, inline editing, filtering, sorting, export
- **Validation**: Data validation with detailed error reporting per row
- **Fault Tolerance**: Retry mechanism with exponential backoff
- **Memory Efficient**: Backpressure handling, maintains RAM < 100MB
- **Auto-Scaling**: Automatic resource-based scaling to keep CPU/RAM < 80%

## Tech Stack

| Layer | Technology |
|-------|------------|
| Backend | NestJS 10, TypeORM, BullMQ |
| Database | PostgreSQL 15 |
| Cache/Queue | Redis 7 |
| Real-time | Socket.IO |
| Frontend | React 18, Vite 5, TypeScript 5 |
| Testing | Jest, Vitest, fast-check (PBT) |

## System Requirements

- Node.js >= 18
- Docker & Docker Compose
- npm or yarn

## Quick Start

```bash
# 1. Clone repository
git clone <repository-url>
cd bulk-data-processor

# 2. Install dependencies
npm install
cd client && npm install && cd ..

# 3. Configure environment
cp .env.example .env

# 4. Start services (PostgreSQL + Redis)
docker-compose up -d

# 5. Run application
npm run start:dev          # Backend (port 3000)
cd client && npm run dev   # Frontend (port 3001)
```

Or use the control panel:
```bash
# Windows
app.bat

# Linux/macOS
chmod +x app.sh
./app.sh
```
Interactive menu: Start/Stop/Restart/Status/Setup/Metrics/Auto-Scaling

## Environment Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Backend server port | 3000 |
| `NODE_ENV` | Environment mode | development |
| `FRONTEND_URL` | Frontend URL for CORS | http://localhost:3001 |
| `DB_HOST` | PostgreSQL host | localhost |
| `DB_PORT` | PostgreSQL port | 5432 |
| `DB_USERNAME` | Database username | postgres |
| `DB_PASSWORD` | Database password | postgres |
| `DB_DATABASE` | Database name | bulk_data_processor |
| `REDIS_HOST` | Redis host | localhost |
| `REDIS_PORT` | Redis port | 6379 |
| `QUEUE_BATCH_SIZE` | Rows per batch | 500 |
| `QUEUE_RETRY_ATTEMPTS` | Retry attempts on failure | 3 |
| `MAX_FILE_SIZE` | Max file size (bytes) | 104857600 |
| `UPLOAD_DIR` | Upload directory | ./uploads |
| `AUTO_SCALING_ENABLED` | Enable auto-scaling | true |
| `AUTO_SCALE_CPU_HIGH` | CPU threshold to scale down (%) | 80 |
| `AUTO_SCALE_CPU_LOW` | CPU threshold to scale up (%) | 40 |
| `AUTO_SCALE_MEMORY_HIGH` | Memory threshold to scale down (%) | 80 |
| `AUTO_SCALE_MEMORY_LOW` | Memory threshold to scale up (%) | 50 |
| `AUTO_SCALE_MIN_WORKERS` | Minimum worker concurrency | 1 |
| `AUTO_SCALE_MAX_WORKERS` | Maximum worker concurrency | 10 |
| `AUTO_SCALE_MIN_BATCH` | Minimum batch size | 50 |
| `AUTO_SCALE_MAX_BATCH` | Maximum batch size | 1000 |
| `AUTO_SCALE_MIN_DB_POOL` | Minimum DB pool size | 2 |
| `AUTO_SCALE_MAX_DB_POOL` | Maximum DB pool size | 20 |
| `AUTO_SCALE_CHECK_INTERVAL` | Check interval (ms) | 5000 |
| `AUTO_SCALE_COOLDOWN` | Cooldown between scaling (ms) | 10000 |
| `AUTO_SCALE_STEP` | Scaling step percentage | 20 |

## API Reference

### Schema Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/schemas` | List all schemas |
| `POST` | `/api/schemas` | Create new schema |
| `GET` | `/api/schemas/:id` | Get schema by ID |
| `PUT` | `/api/schemas/:id` | Update schema |
| `DELETE` | `/api/schemas/:id` | Delete schema |
| `POST` | `/api/schemas/preview` | Preview file and detect schema |
| `POST` | `/api/schemas/match` | Find matching schemas for file |

### Dataset Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/datasets` | List all datasets |
| `POST` | `/api/datasets` | Create dataset with import |
| `GET` | `/api/datasets/:id` | Get dataset by ID |
| `DELETE` | `/api/datasets/:id` | Delete dataset |

### Data Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/datasets/:id/data` | Get dataset data (paginated) |
| `PUT` | `/api/datasets/:id/data/:rowId` | Update single row |
| `DELETE` | `/api/datasets/:id/data` | Bulk delete rows |

### Export Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/datasets/:id/export` | Export dataset (CSV/Excel) |

### System Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/health` | Health check |
| `GET` | `/system/metrics` | System metrics (CPU, Memory) |
| `GET` | `/system/auto-scaling` | Auto-scaling info & state |
| `POST` | `/system/auto-scaling/toggle` | Enable/disable auto-scaling |
| `PATCH` | `/system/auto-scaling/config` | Update auto-scaling config |
| `POST` | `/system/auto-scaling/force` | Force scale up/down |
| `GET` | `/system/auto-scaling/can-accept` | Check if can accept new job |

### WebSocket Events

| Event | Direction | Description |
|-------|-----------|-------------|
| `joinSession` | Client → Server | Join session tracking |
| `progress` | Server → Client | Progress update |
| `completed` | Server → Client | Processing completed |
| `error` | Server → Client | Error notification |

## Project Structure

```
bulk-data-processor/
├── src/                          # Backend source code
│   ├── config/                   # Configuration (database, redis, queue)
│   │   ├── database.config.ts
│   │   ├── queue.config.ts
│   │   └── redis.config.ts
│   ├── database/                 # Database module
│   │   └── database.module.ts
│   ├── entities/                 # TypeORM entities
│   │   ├── import-error.entity.ts
│   │   ├── product.entity.ts
│   │   ├── upload-session.entity.ts
│   │   └── upload-status.enum.ts
│   ├── repositories/             # Data access layer
│   │   ├── import-error.repository.ts
│   │   ├── product.repository.ts
│   │   └── upload-session.repository.ts
│   ├── queue/                    # BullMQ queue & workers
│   │   ├── adaptive-worker.service.ts
│   │   ├── queue.service.ts
│   │   └── worker.service.ts
│   ├── stream/                   # Stream processing & batching
│   │   ├── batch.service.ts
│   │   └── stream-processor.service.ts
│   ├── upload/                   # Upload controller & service
│   │   ├── upload.controller.ts
│   │   └── upload.service.ts
│   ├── validation/               # Data validation rules
│   │   └── validation.service.ts
│   ├── websocket/                # WebSocket gateway & progress
│   │   ├── adaptive-interval.service.ts
│   │   ├── db-batch-updater.service.ts
│   │   ├── optimized-progress.service.ts
│   │   ├── percentage-threshold.service.ts
│   │   ├── progress.service.ts
│   │   ├── throttler.service.ts
│   │   └── websocket.gateway.ts
│   ├── system/                   # System metrics & auto-scaling
│   │   ├── auto-scaling.config.ts
│   │   ├── auto-scaling.service.ts
│   │   ├── scaling-coordinator.service.ts
│   │   ├── system.controller.ts
│   │   └── system.service.ts
│   ├── dynamic-schema/           # Dynamic schema management
│   │   ├── controllers/
│   │   │   ├── data.controller.ts
│   │   │   ├── dataset.controller.ts
│   │   │   ├── export.controller.ts
│   │   │   └── schema.controller.ts
│   │   ├── services/
│   │   │   ├── dataset.service.ts
│   │   │   ├── dynamic-data.service.ts
│   │   │   ├── dynamic-table.service.ts
│   │   │   ├── dynamic-validation.service.ts
│   │   │   ├── schema-matching.service.ts
│   │   │   ├── schema.service.ts
│   │   │   └── type-detection.service.ts
│   │   ├── repositories/
│   │   │   ├── dataset.repository.ts
│   │   │   └── schema.repository.ts
│   │   ├── entities/
│   │   │   ├── data-schema.entity.ts
│   │   │   └── dataset.entity.ts
│   │   ├── dto/
│   │   └── types/
│   │       └── column-definition.types.ts
│   ├── app.module.ts
│   ├── app.controller.ts
│   ├── app.service.ts
│   └── main.ts
├── client/                       # Frontend source code
│   └── src/
│       ├── components/           # React components
│       │   ├── common/           # Shared components
│       │   │   ├── DotsSpinner.tsx
│       │   │   ├── EmptyState.tsx
│       │   │   ├── FloatingActionBar.tsx
│       │   │   ├── MobileActionsDropdown.tsx
│       │   │   ├── SkeletonCard.tsx
│       │   │   └── StatsCard.tsx
│       │   ├── datasets/         # Dataset components
│       │   │   ├── DatasetCard.tsx
│       │   │   └── DatasetHeader.tsx
│       │   ├── schemas/          # Schema components
│       │   │   └── SchemaCard.tsx
│       │   ├── AutoScalingStatus.tsx
│       │   ├── ColumnComparisonTable.tsx
│       │   ├── DataTable.tsx
│       │   ├── DynamicFileUpload.tsx
│       │   ├── ErrorTable.tsx
│       │   ├── FileUpload.tsx
│       │   ├── FilterPanel.tsx
│       │   ├── ImportProgress.tsx
│       │   ├── InlineEditor.tsx
│       │   ├── ProgressBar.tsx
│       │   ├── SchemaConfigurator.tsx
│       │   ├── SchemaMatchSelector.tsx
│       │   └── SystemMetrics.tsx
│       ├── pages/                # Page components
│       │   ├── DatasetDetail.tsx
│       │   ├── DatasetList.tsx
│       │   ├── SchemaEditor.tsx
│       │   └── SchemaList.tsx
│       ├── hooks/                # Custom hooks
│       │   ├── useOptimizedProgress.ts
│       │   ├── useSchemaPreview.ts
│       │   ├── useSystemMetrics.ts
│       │   └── useWebSocket.ts
│       ├── services/             # API services
│       │   └── api.ts
│       ├── styles/               # Global styles
│       │   ├── cross-browser.css
│       │   ├── responsive.css
│       │   └── variables.css
│       ├── types/                # TypeScript definitions
│       │   ├── index.ts
│       │   └── schema.types.ts
│       ├── test/                 # Test setup
│       │   └── setup.ts
│       ├── App.tsx
│       ├── main.tsx
│       └── index.css
├── test_data/                    # Sample test files
├── uploads/                      # Uploaded files storage
├── app.bat                       # Control panel script (Windows)
├── app.sh                        # Control panel script (Linux/macOS)
├── docker-compose.yml            # PostgreSQL & Redis services
├── .env.example                  # Environment template
├── package.json                  # Backend dependencies
└── client/package.json           # Frontend dependencies
```

## Scripts

### Backend

```bash
npm run build        # Build production
npm run start        # Start production
npm run start:dev    # Development with hot-reload
npm run start:debug  # Debug mode with hot-reload
npm run start:prod   # Production mode
npm run test         # Run unit tests
npm run test:watch   # Run tests in watch mode
npm run test:cov     # Tests with coverage report
npm run test:e2e     # End-to-end tests
npm run lint         # ESLint check & fix
npm run format       # Prettier format
```

### Frontend

```bash
cd client
npm run dev          # Development server (port 3001)
npm run build        # Production build
npm run preview      # Preview production build
npm run test         # Run tests (single run)
npm run test:watch   # Run tests in watch mode
```

## Testing

The project uses a combination of Unit Tests and Property-Based Testing (PBT) with fast-check:

```bash
# Backend tests
npm run test                         # All tests
npm run test -- --grep "spec"        # Unit tests only
npm run test -- --grep "properties"  # PBT tests only
npm run test:cov                     # With coverage

# Frontend tests
cd client && npm run test
```

### Test Files Structure
- `*.spec.ts` - Unit tests
- `*.properties.spec.ts` - Property-based tests
- `*.test.tsx` - React component tests

## Data Flow

```
┌─────────┐    ┌─────────┐    ┌─────────┐    ┌─────────┐
│  User   │───▶│ Schema  │───▶│ Upload  │───▶│  Queue  │
│ (File)  │    │ Preview │    │ API     │    │ (Redis) │
└─────────┘    └─────────┘    └─────────┘    └────┬────┘
                                                  │
┌─────────┐    ┌─────────┐    ┌─────────┐    ┌────▼────┐
│ Client  │◀───│WebSocket│◀───│Progress │◀───│ Worker  │
│   UI    │    │ Gateway │    │ Service │    │(Process)│
└─────────┘    └─────────┘    └─────────┘    └────┬────┘
                                                  │
┌─────────┐    ┌─────────┐    ┌─────────┐    ┌────▼────┐
│ Dataset │◀───│ Dynamic │◀───│ Schema  │◀───│Database │
│  View   │    │  Table  │    │ Service │    │(Postgres)│
└─────────┘    └─────────┘    └─────────┘    └─────────┘
```

## Auto-Scaling

The system automatically adjusts load based on CPU and RAM to ensure stable performance.

### How It Works

- **Monitoring**: Check CPU/RAM every 5 seconds (configurable)
- **Scale Down**: When CPU > 80% or RAM > 80%, reduce workers, batch size, DB pool
- **Scale Up**: When CPU < 40% and RAM < 50%, increase resources for faster processing
- **Cooldown**: Wait 10 seconds between adjustments to avoid fluctuations

### Adjustable Parameters

| Parameter | Description | Min | Max |
|-----------|-------------|-----|-----|
| Worker Concurrency | Number of concurrent workers | 1 | 10 |
| Batch Size | Records per batch | 50 | 1000 |
| DB Pool Size | Database connections | 2 | 20 |
| Throttle Interval | Interval between WebSocket messages | 50ms | 500ms |

### API Endpoints

```bash
# View auto-scaling status
GET /system/auto-scaling

# Enable/disable auto-scaling
POST /system/auto-scaling/toggle
Body: { "enabled": true }

# Update thresholds
PATCH /system/auto-scaling/config
Body: { "cpuHighThreshold": 75, "memoryHighThreshold": 75 }

# Force scale (for testing)
POST /system/auto-scaling/force
Body: { "action": "down" }  # or "up"
```

### Configuration via Environment Variables

```env
AUTO_SCALING_ENABLED=true
AUTO_SCALE_CPU_HIGH=80        # Scale down when CPU > 80%
AUTO_SCALE_CPU_LOW=40         # Scale up when CPU < 40%
AUTO_SCALE_MEMORY_HIGH=80     # Scale down when RAM > 80%
AUTO_SCALE_MEMORY_LOW=50      # Scale up when RAM < 50%
AUTO_SCALE_CHECK_INTERVAL=5000  # Check every 5 seconds
AUTO_SCALE_COOLDOWN=10000     # Wait 10 seconds between scaling
AUTO_SCALE_STEP=20            # Scaling step percentage
```

## Features Overview

### Schema Management
- Auto-detect column types from file preview
- Create reusable schema templates
- Match uploaded files with existing schemas
- Column mapping and type configuration

### Dataset Management
- Card-based grid layout with statistics
- Search, filter, and sort datasets
- Inline cell editing with validation
- Bulk row selection and deletion
- Export to CSV/Excel (all or filtered)

### Import Process
- Step-by-step wizard interface
- Schema preview and configuration
- Real-time progress tracking
- Error reporting with row details

### Progress Optimization
- Adaptive throttling based on system load
- Percentage threshold filtering
- Database batch updates
- Client-side interpolation

## Test Data

The `test_data/` folder contains sample files for testing:

| File | Rows | Format |
|------|------|--------|
| data_1k.csv/xlsx | 1,000 | CSV/Excel |
| data_10k.csv/xlsx | 10,000 | CSV/Excel |
| data_100k.csv/xlsx | 100,000 | CSV/Excel |
| data_1m.csv/xlsx | 1,000,000 | CSV/Excel |

## Troubleshooting

### Docker services won't start
```bash
docker-compose down -v
docker-compose up -d
```

### Database connection error
- Check PostgreSQL is running: `docker ps`
- Verify configuration in `.env`

### WebSocket not connecting
- Ensure `FRONTEND_URL` in `.env` matches frontend URL
- Check CORS settings

### Memory issues with large files
- Reduce `QUEUE_BATCH_SIZE` in `.env`
- Enable auto-scaling: `AUTO_SCALING_ENABLED=true`

## Dependencies

### Backend (NestJS)
- @nestjs/common, @nestjs/core, @nestjs/config
- @nestjs/typeorm, @nestjs/websockets, @nestjs/platform-socket.io
- @nestjs/event-emitter
- bullmq, ioredis
- typeorm, pg
- csv-parser, xlsx
- multer

### Frontend (React)
- react, react-dom, react-router-dom
- axios
- socket.io-client

### Testing
- jest, vitest
- @testing-library/react, @testing-library/jest-dom
- fast-check (Property-Based Testing)

## License

MIT

## Contributing

1. Fork repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Create Pull Request
