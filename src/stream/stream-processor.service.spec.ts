import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import {
  StreamProcessorService,
  ProductRecord,
  recordToCsvLine,
  recordsToCsv,
  parseCsvLine,
} from './stream-processor.service';

describe('StreamProcessorService', () => {
  let service: StreamProcessorService;
  let tempDir: string;

  beforeEach(() => {
    service = new StreamProcessorService();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stream-test-'));
  });

  afterEach(() => {
    service.destroy();
    // Clean up temp files
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  const createTempCsvFile = (content: string): string => {
    const filePath = path.join(tempDir, `test-${Date.now()}.csv`);
    fs.writeFileSync(filePath, content);
    return filePath;
  };

  describe('processFile', () => {
    it('should handle empty file (only headers)', async () => {
      const filePath = createTempCsvFile('name,email,price,category\n');
      const batches: ProductRecord[][] = [];

      service.on('batch', (records: ProductRecord[]) => {
        batches.push(records);
      });

      await service.processFile(filePath, 'session-1');

      expect(batches).toHaveLength(0);
    });

    it('should handle single row file', async () => {
      const content = 'name,email,price,category\nJohn,john@test.com,100,Electronics';
      const filePath = createTempCsvFile(content);
      const batches: ProductRecord[][] = [];
      let completedRows = 0;

      service.on('batch', (records: ProductRecord[]) => {
        batches.push(records);
      });

      service.on('complete', (totalRows: number) => {
        completedRows = totalRows;
      });

      await service.processFile(filePath, 'session-1');

      expect(batches).toHaveLength(1);
      expect(batches[0]).toHaveLength(1);
      expect(batches[0][0].name).toBe('John');
      expect(batches[0][0].email).toBe('john@test.com');
      expect(batches[0][0].price).toBe('100');
      expect(batches[0][0].category).toBe('Electronics');
      expect(completedRows).toBe(1);
    });

    it('should handle file with only headers (no data rows)', async () => {
      const filePath = createTempCsvFile('name,email,price,category');
      const batches: ProductRecord[][] = [];
      let completedRows = 0;

      service.on('batch', (records: ProductRecord[]) => {
        batches.push(records);
      });

      service.on('complete', (totalRows: number) => {
        completedRows = totalRows;
      });

      await service.processFile(filePath, 'session-1');

      expect(batches).toHaveLength(0);
      expect(completedRows).toBe(0);
    });

    it('should process multiple rows correctly', async () => {
      const content = `name,email,price,category
John,john@test.com,100,Electronics
Jane,jane@test.com,200,Books
Bob,bob@test.com,300,Clothing`;
      const filePath = createTempCsvFile(content);
      const batches: ProductRecord[][] = [];

      service.on('batch', (records: ProductRecord[]) => {
        batches.push(records);
      });

      await service.processFile(filePath, 'session-1');

      expect(batches).toHaveLength(1);
      expect(batches[0]).toHaveLength(3);
      expect(batches[0][0].rowNumber).toBe(1);
      expect(batches[0][1].rowNumber).toBe(2);
      expect(batches[0][2].rowNumber).toBe(3);
    });

    it('should batch records when exceeding batch size', async () => {
      service.setConfig({ batchSize: 2 });

      const content = `name,email,price,category
John,john@test.com,100,Electronics
Jane,jane@test.com,200,Books
Bob,bob@test.com,300,Clothing`;
      const filePath = createTempCsvFile(content);
      const batches: ProductRecord[][] = [];
      const batchNumbers: number[] = [];

      service.on('batch', (records: ProductRecord[], batchNumber: number) => {
        batches.push(records);
        batchNumbers.push(batchNumber);
      });

      await service.processFile(filePath, 'session-1');

      expect(batches).toHaveLength(2);
      expect(batches[0]).toHaveLength(2);
      expect(batches[1]).toHaveLength(1);
      expect(batchNumbers).toEqual([1, 2]);
    });
  });

  describe('pauseStream and resumeStream', () => {
    it('should track pause state correctly', () => {
      expect(service.isStreamPaused()).toBe(false);

      // Can't pause without active stream, but state should remain false
      service.pauseStream();
      expect(service.isStreamPaused()).toBe(false);
    });
  });

  describe('setConfig', () => {
    it('should update configuration', () => {
      service.setConfig({ batchSize: 100, highWaterMark: 32 * 1024 });

      const config = service.getConfig();
      expect(config.batchSize).toBe(100);
      expect(config.highWaterMark).toBe(32 * 1024);
    });

    it('should merge with existing config', () => {
      const originalConfig = service.getConfig();
      service.setConfig({ batchSize: 100 });

      const config = service.getConfig();
      expect(config.batchSize).toBe(100);
      expect(config.highWaterMark).toBe(originalConfig.highWaterMark);
    });
  });
});

describe('CSV Utility Functions', () => {
  describe('recordToCsvLine', () => {
    it('should convert simple record to CSV line', () => {
      const record = {
        name: 'John',
        email: 'john@test.com',
        price: '100',
        category: 'Electronics',
      };

      const csvLine = recordToCsvLine(record);
      expect(csvLine).toBe('John,john@test.com,100,Electronics');
    });

    it('should escape fields with commas', () => {
      const record = {
        name: 'John, Jr.',
        email: 'john@test.com',
        price: '100',
        category: 'Electronics',
      };

      const csvLine = recordToCsvLine(record);
      expect(csvLine).toBe('"John, Jr.",john@test.com,100,Electronics');
    });

    it('should escape fields with quotes', () => {
      const record = {
        name: 'John "The Great"',
        email: 'john@test.com',
        price: '100',
        category: 'Electronics',
      };

      const csvLine = recordToCsvLine(record);
      expect(csvLine).toBe('"John ""The Great""",john@test.com,100,Electronics');
    });

    it('should handle empty fields', () => {
      const record = {
        name: '',
        email: 'john@test.com',
        price: '',
        category: 'Electronics',
      };

      const csvLine = recordToCsvLine(record);
      expect(csvLine).toBe(',john@test.com,,Electronics');
    });
  });

  describe('recordsToCsv', () => {
    it('should create CSV with header and records', () => {
      const records = [
        { name: 'John', email: 'john@test.com', price: '100', category: 'Electronics' },
        { name: 'Jane', email: 'jane@test.com', price: '200', category: 'Books' },
      ];

      const csv = recordsToCsv(records);
      const lines = csv.split('\n');

      expect(lines[0]).toBe('name,email,price,category');
      expect(lines[1]).toBe('John,john@test.com,100,Electronics');
      expect(lines[2]).toBe('Jane,jane@test.com,200,Books');
    });
  });

  describe('parseCsvLine', () => {
    it('should parse simple CSV line', () => {
      const line = 'John,john@test.com,100,Electronics';
      const record = parseCsvLine(line, 1);

      expect(record).not.toBeNull();
      expect(record!.name).toBe('John');
      expect(record!.email).toBe('john@test.com');
      expect(record!.price).toBe('100');
      expect(record!.category).toBe('Electronics');
      expect(record!.rowNumber).toBe(1);
    });

    it('should parse quoted fields', () => {
      const line = '"John, Jr.",john@test.com,100,Electronics';
      const record = parseCsvLine(line, 1);

      expect(record).not.toBeNull();
      expect(record!.name).toBe('John, Jr.');
    });

    it('should parse escaped quotes', () => {
      const line = '"John ""The Great""",john@test.com,100,Electronics';
      const record = parseCsvLine(line, 1);

      expect(record).not.toBeNull();
      expect(record!.name).toBe('John "The Great"');
    });

    it('should return null for empty line', () => {
      const record = parseCsvLine('', 1);
      expect(record).toBeNull();
    });

    it('should return null for whitespace-only line', () => {
      const record = parseCsvLine('   ', 1);
      expect(record).toBeNull();
    });
  });
});
