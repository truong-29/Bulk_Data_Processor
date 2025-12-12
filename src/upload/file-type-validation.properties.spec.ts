import * as fc from 'fast-check';

/**
 * File type validation function - same logic as frontend
 * This is duplicated here for testing purposes
 */
const ALLOWED_EXTENSIONS = ['.csv', '.xlsx', '.xls'];

export function validateFileType(filename: string): boolean {
  const ext = filename.toLowerCase().slice(filename.lastIndexOf('.'));
  return ALLOWED_EXTENSIONS.includes(ext);
}

/**
 * **Feature: bulk-data-processor, Property 9: File Type Validation**
 * **Validates: Requirements 7.5**
 *
 * *For any* file selected for upload:
 * - If file extension is .csv or .xlsx or .xls, validation should pass
 * - If file extension is anything else, validation should fail
 */
describe('File Type Validation Property Tests', () => {
  const VALID_EXTENSIONS = ['.csv', '.xlsx', '.xls'];
  const INVALID_EXTENSIONS = [
    '.txt',
    '.pdf',
    '.doc',
    '.docx',
    '.json',
    '.xml',
    '.png',
    '.jpg',
    '.gif',
    '.zip',
    '.exe',
    '.html',
    '.js',
    '.ts',
  ];

  // Arbitrary for generating valid filenames
  const validFilenameArb = fc
    .tuple(
      fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789_-'), {
        minLength: 1,
        maxLength: 50,
      }),
      fc.constantFrom(...VALID_EXTENSIONS),
    )
    .map(([name, ext]) => name + ext);

  // Arbitrary for generating invalid filenames
  const invalidFilenameArb = fc
    .tuple(
      fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789_-'), {
        minLength: 1,
        maxLength: 50,
      }),
      fc.constantFrom(...INVALID_EXTENSIONS),
    )
    .map(([name, ext]) => name + ext);

  describe('Property 9: File Type Validation', () => {
    it('should accept files with valid extensions (.csv, .xlsx, .xls)', () => {
      fc.assert(
        fc.property(validFilenameArb, (filename) => {
          return validateFileType(filename) === true;
        }),
        { numRuns: 100 },
      );
    });

    it('should reject files with invalid extensions', () => {
      fc.assert(
        fc.property(invalidFilenameArb, (filename) => {
          return validateFileType(filename) === false;
        }),
        { numRuns: 100 },
      );
    });

    it('should handle case-insensitive extensions', () => {
      const caseVariantArb = fc
        .tuple(
          fc.stringOf(
            fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789_-'),
            { minLength: 1, maxLength: 50 },
          ),
          fc.constantFrom('.CSV', '.XLSX', '.XLS', '.Csv', '.Xlsx', '.Xls'),
        )
        .map(([name, ext]) => name + ext);

      fc.assert(
        fc.property(caseVariantArb, (filename) => {
          return validateFileType(filename) === true;
        }),
        { numRuns: 100 },
      );
    });

    it('should reject files without extensions', () => {
      const noExtensionArb = fc.stringOf(
        fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789_-'),
        { minLength: 1, maxLength: 50 },
      );

      fc.assert(
        fc.property(noExtensionArb, (filename) => {
          // Files without dots should be rejected
          if (!filename.includes('.')) {
            return validateFileType(filename) === false;
          }
          return true; // Skip if filename happens to contain a dot
        }),
        { numRuns: 100 },
      );
    });

    it('should correctly identify extension from last dot in filename', () => {
      // Test filenames with multiple dots like "file.backup.csv"
      const multiDotArb = fc
        .tuple(
          fc.stringOf(
            fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789_-'),
            { minLength: 1, maxLength: 20 },
          ),
          fc.constantFrom('.backup', '.old', '.temp'),
          fc.constantFrom(...VALID_EXTENSIONS),
        )
        .map(([name, middle, ext]) => name + middle + ext);

      fc.assert(
        fc.property(multiDotArb, (filename) => {
          return validateFileType(filename) === true;
        }),
        { numRuns: 100 },
      );
    });
  });
});
