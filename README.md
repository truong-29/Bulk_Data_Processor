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
| Frontend | React 18, Vite, TypeScript |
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
| `DB_HOST` | PostgreSQL host | localhost |
| `DB_PORT` | PostgreSQL port | 5432 |
| `DB_USERNAME` | Database username | postgres |
| `DB_PASSWORD` | Database password | postgres |
| `DB_DATABASE` | Database name | bulk_data_processor |
| `REDIS_HOST` | Redis host | localhost |
| `REDIS_PORT` | Redis port | 6379 |
| `QUEUE_BATCH_SIZE` | Rows per batch | 500 |
| `MAX_FILE_SIZE` | Max file size (bytes) | 104857600 |
| `AUTO_SCALING_ENABLED` | Enable auto-scaling | true |
| `AUTO_SCALE_CPU_HIGH` | CPU threshold to scale down (%) | 80 |
| `AUTO_SCALE_MEMORY_HIGH` | Memory threshold to scale down (%) | 80 |
| `AUTO_SCALE_MIN_WORKERS` | Minimum worker concurrency | 1 |
| `AUTO_SCALE_MAX_WORKERS` | Maximum worker concurrency | 10 |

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
├── src/
│   ├── config/              # Configuration (database, redis, queue)
│   ├── database/            # Database module & migrations
│   ├── entities/            # TypeORM entities
│   ├── repositories/        # Data access layer
│   ├── queue/               # BullMQ queue & workers
│   ├── stream/              # Stream processing & batching
│   ├── upload/              # Upload controller & service
│   ├── validation/          # Data validation rules
│   ├── websocket/           # WebSocket gateway & progress
│   ├── system/              # System metrics
│   └── dynamic-schema/      # Dynamic schema management
│       ├── controllers/     # REST API controllers
│       ├── services/        # Business logic
│       ├── repositories/    # Data access
│       ├── entities/        # Schema & Dataset entities
│       └── dto/             # Data transfer objects
├── client/
│   └── src/
│       ├── components/      # React components
│       │   ├── common/      # Shared components
│       │   ├── datasets/    # Dataset components
│       │   └── schemas/     # Schema components
│       ├── pages/           # Page components
│       ├── hooks/           # Custom hooks
│       ├── services/        # API services
│       ├── styles/          # Global styles
│       └── types/           # TypeScript definitions
├── test_data/               # Sample test files
├── uploads/                 # Uploaded files storage
├── app.bat                  # Control panel script (Windows)
├── app.sh                   # Control panel script (Linux/macOS)
└── docker-compose.yml       # PostgreSQL & Redis services
```

## Scripts

### Backend

```bash
npm run start:dev    # Development with hot-reload
npm run start:prod   # Production mode
npm run build        # Build production
npm run test         # Run unit tests
npm run test:cov     # Tests with coverage report
npm run lint         # ESLint check & fix
npm run format       # Prettier format
```

### Frontend

```bash
cd client
npm run dev          # Development server
npm run build        # Production build
npm run test         # Run tests
npm run preview      # Preview production build
```

## Testing

The project uses a combination of Unit Tests and Property-Based Testing (PBT):

```bash
# Backend tests
npm run test                         # All tests
npm run test -- --grep "spec"        # Unit tests only
npm run test -- --grep "properties"  # PBT tests only

# Frontend tests
cd client && npm run test
```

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

Hệ thống tự động điều chỉnh tải dựa trên CPU và RAM để đảm bảo hiệu suất ổn định.

### Cách hoạt động

- **Monitoring**: Kiểm tra CPU/RAM mỗi 5 giây (có thể cấu hình)
- **Scale Down**: Khi CPU > 80% hoặc RAM > 80%, giảm workers, batch size, DB pool
- **Scale Up**: Khi CPU < 40% và RAM < 50%, tăng tài nguyên để xử lý nhanh hơn
- **Cooldown**: Chờ 10 giây giữa các lần điều chỉnh để tránh dao động

### Các thông số điều chỉnh

| Thông số | Mô tả | Min | Max |
|----------|-------|-----|-----|
| Worker Concurrency | Số workers xử lý đồng thời | 1 | 10 |
| Batch Size | Số records mỗi batch | 50 | 1000 |
| DB Pool Size | Số connections database | 2 | 20 |
| Throttle Interval | Khoảng cách giữa WebSocket messages | 50ms | 500ms |

### API Endpoints

```bash
# Xem trạng thái auto-scaling
GET /system/auto-scaling

# Bật/tắt auto-scaling
POST /system/auto-scaling/toggle
Body: { "enabled": true }

# Cập nhật ngưỡng
PATCH /system/auto-scaling/config
Body: { "cpuHighThreshold": 75, "memoryHighThreshold": 75 }

# Force scale (để test)
POST /system/auto-scaling/force
Body: { "action": "down" }  # hoặc "up"
```

### Cấu hình qua Environment Variables

```env
AUTO_SCALING_ENABLED=true
AUTO_SCALE_CPU_HIGH=80        # Giảm tải khi CPU > 80%
AUTO_SCALE_CPU_LOW=40         # Tăng tải khi CPU < 40%
AUTO_SCALE_MEMORY_HIGH=80     # Giảm tải khi RAM > 80%
AUTO_SCALE_MEMORY_LOW=50      # Tăng tải khi RAM < 50%
AUTO_SCALE_CHECK_INTERVAL=5000  # Kiểm tra mỗi 5 giây
AUTO_SCALE_COOLDOWN=10000     # Chờ 10 giây giữa các lần scale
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

## License

MIT

## Contributing

1. Fork repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Create Pull Request
