import * as fc from 'fast-check';
import { DynamicValidationService } from './dynamic-validation.service';
import { ColumnDefinition, ColumnType, ValidationRule } from '../types';

/**
 * Property-Based Tests for DynamicValidationService
 * **Feature: dynamic-schema-admin, Property 4: Validation Rule Enforcement**
 * **Validates: Requirements 2.3, 2.4**
 */
describe('DynamicValidationService Property Tests', () => {
  let service: DynamicValidationService;

  beforeEach(() => {
    service = new DynamicValidationService();
  });

  /**
   * Property 4: Validation Rule Enforcement
   * *For any* value and validation rule pair, the validation function SHALL correctly
   * accept valid values and reject invalid values according to the rule specification.
   * **Validates: Requirements 2.3, 2.4**
   */
  describe('Property 4: Validation Rule Enforcement', () => {
    // Helper to create column definition
    const createColumn = (
      name: string,
      type: ColumnType,
      required: boolean = false,
      validation?: ValidationRule,
    ): ColumnDefinition => ({
      name,
      type,
      required,
      indexed: false,
      validation,
    });

    // Arbitrary for valid email addresses
    const validEmailArb = fc
      .tuple(
        fc.stringMatching(/^[a-z][a-z0-9]{2,10}$/),
        fc.stringMatching(/^[a-z]{2,8}$/),
        fc.constantFrom('com', 'org', 'net', 'io'),
      )
      .map(([local, domain, tld]) => `${local}@${domain}.${tld}`);

    // Arbitrary for invalid email addresses
    const invalidEmailArb = fc.oneof(
      fc.string({ minLength: 1, maxLength: 50 }).filter((s) => !s.includes('@')),
      fc.constant('invalid@'),
      fc.constant('@invalid.com'),
      fc.constant('no-domain@.com'),
    );


    // Arbitrary for positive numbers
    const positiveNumberArb = fc.float({ min: Math.fround(0.01), max: Math.fround(1000000), noNaN: true });

    // Arbitrary for non-positive numbers
    const nonPositiveNumberArb = fc.oneof(
      fc.float({ min: Math.fround(-1000000), max: Math.fround(0), noNaN: true }),
      fc.constant(0),
    );

    // Arbitrary for valid URLs
    const validUrlArb = fc
      .tuple(
        fc.constantFrom('http://', 'https://'),
        fc.stringMatching(/^[a-z]{3,10}$/),
        fc.constantFrom('.com', '.org', '.net'),
      )
      .map(([protocol, domain, tld]) => `${protocol}${domain}${tld}`);

    // Arbitrary for invalid URLs
    const invalidUrlArb = fc.oneof(
      fc.string({ minLength: 1, maxLength: 20 }).filter((s) => !s.startsWith('http')),
      fc.constant('ftp://invalid.com'),
      fc.constant('not-a-url'),
    );

    // Arbitrary for valid phone numbers
    const validPhoneArb = fc.oneof(
      fc.stringMatching(/^\d{10}$/),
      fc.stringMatching(/^\+\d{1,3}-\d{3}-\d{3}-\d{4}$/),
      fc.stringMatching(/^\(\d{3}\) \d{3}-\d{4}$/),
    );

    // Arbitrary for invalid phone numbers
    const invalidPhoneArb = fc.oneof(
      fc.string({ minLength: 1, maxLength: 5 }).filter((s) => !/^[\d\s\-+()]+$/.test(s)),
      fc.constant('abc'),
      fc.constant('12'),
    );

    describe('email validation rule', () => {
      it('should accept valid email addresses', () => {
        fc.assert(
          fc.property(validEmailArb, (email) => {
            const column = createColumn('email', ColumnType.EMAIL, false, 'email');
            const result = service.validateValue(email, column);
            expect(result.isValid).toBe(true);
          }),
          { numRuns: 100 },
        );
      });

      it('should reject invalid email addresses', () => {
        fc.assert(
          fc.property(invalidEmailArb, (email) => {
            const column = createColumn('email', ColumnType.STRING, false, 'email');
            const result = service.validateValue(email, column);
            expect(result.isValid).toBe(false);
            expect(result.error).toContain('email');
          }),
          { numRuns: 100 },
        );
      });
    });

    describe('positive validation rule', () => {
      it('should accept positive numbers', () => {
        fc.assert(
          fc.property(positiveNumberArb, (num) => {
            const column = createColumn('price', ColumnType.NUMBER, false, 'positive');
            const result = service.validateValue(num, column);
            expect(result.isValid).toBe(true);
          }),
          { numRuns: 100 },
        );
      });

      it('should reject non-positive numbers', () => {
        fc.assert(
          fc.property(nonPositiveNumberArb, (num) => {
            const column = createColumn('price', ColumnType.NUMBER, false, 'positive');
            const result = service.validateValue(num, column);
            expect(result.isValid).toBe(false);
            expect(result.error).toContain('positive');
          }),
          { numRuns: 100 },
        );
      });
    });

    describe('url validation rule', () => {
      it('should accept valid URLs', () => {
        fc.assert(
          fc.property(validUrlArb, (url) => {
            const column = createColumn('website', ColumnType.STRING, false, 'url');
            const result = service.validateValue(url, column);
            expect(result.isValid).toBe(true);
          }),
          { numRuns: 100 },
        );
      });

      it('should reject invalid URLs', () => {
        fc.assert(
          fc.property(invalidUrlArb, (url) => {
            const column = createColumn('website', ColumnType.STRING, false, 'url');
            const result = service.validateValue(url, column);
            expect(result.isValid).toBe(false);
            expect(result.error).toContain('URL');
          }),
          { numRuns: 100 },
        );
      });
    });

    describe('phone validation rule', () => {
      it('should accept valid phone numbers', () => {
        fc.assert(
          fc.property(validPhoneArb, (phone) => {
            const column = createColumn('phone', ColumnType.STRING, false, 'phone');
            const result = service.validateValue(phone, column);
            expect(result.isValid).toBe(true);
          }),
          { numRuns: 100 },
        );
      });

      it('should reject invalid phone numbers', () => {
        fc.assert(
          fc.property(invalidPhoneArb, (phone) => {
            const column = createColumn('phone', ColumnType.STRING, false, 'phone');
            const result = service.validateValue(phone, column);
            expect(result.isValid).toBe(false);
            expect(result.error).toContain('phone');
          }),
          { numRuns: 100 },
        );
      });
    });

    describe('min validation rule', () => {
      it('should accept values >= min for numbers', () => {
        fc.assert(
          fc.property(
            fc.integer({ min: 10, max: 1000 }),
            fc.integer({ min: 1, max: 9 }),
            (value, minVal) => {
              const column = createColumn('age', ColumnType.INTEGER, false, `min:${minVal}` as ValidationRule);
              const result = service.validateValue(value, column);
              expect(result.isValid).toBe(true);
            },
          ),
          { numRuns: 100 },
        );
      });

      it('should reject values < min for numbers', () => {
        fc.assert(
          fc.property(
            fc.integer({ min: 1, max: 9 }),
            fc.integer({ min: 10, max: 100 }),
            (value, minVal) => {
              const column = createColumn('age', ColumnType.INTEGER, false, `min:${minVal}` as ValidationRule);
              const result = service.validateValue(value, column);
              expect(result.isValid).toBe(false);
              expect(result.error).toContain('at least');
            },
          ),
          { numRuns: 100 },
        );
      });

      it('should accept strings with length >= min', () => {
        fc.assert(
          fc.property(
            fc.string({ minLength: 5, maxLength: 20 }),
            fc.integer({ min: 1, max: 4 }),
            (value, minLen) => {
              const column = createColumn('name', ColumnType.STRING, false, `min:${minLen}` as ValidationRule);
              const result = service.validateValue(value, column);
              expect(result.isValid).toBe(true);
            },
          ),
          { numRuns: 100 },
        );
      });

      it('should reject strings with length < min', () => {
        fc.assert(
          fc.property(
            fc.string({ minLength: 1, maxLength: 4 }),
            fc.integer({ min: 5, max: 10 }),
            (value, minLen) => {
              const column = createColumn('name', ColumnType.STRING, false, `min:${minLen}` as ValidationRule);
              const result = service.validateValue(value, column);
              expect(result.isValid).toBe(false);
              expect(result.error).toContain('characters');
            },
          ),
          { numRuns: 100 },
        );
      });
    });

    describe('max validation rule', () => {
      it('should accept values <= max for numbers', () => {
        fc.assert(
          fc.property(
            fc.integer({ min: 1, max: 50 }),
            fc.integer({ min: 51, max: 100 }),
            (value, maxVal) => {
              const column = createColumn('quantity', ColumnType.INTEGER, false, `max:${maxVal}` as ValidationRule);
              const result = service.validateValue(value, column);
              expect(result.isValid).toBe(true);
            },
          ),
          { numRuns: 100 },
        );
      });

      it('should reject values > max for numbers', () => {
        fc.assert(
          fc.property(
            fc.integer({ min: 51, max: 100 }),
            fc.integer({ min: 1, max: 50 }),
            (value, maxVal) => {
              const column = createColumn('quantity', ColumnType.INTEGER, false, `max:${maxVal}` as ValidationRule);
              const result = service.validateValue(value, column);
              expect(result.isValid).toBe(false);
              expect(result.error).toContain('at most');
            },
          ),
          { numRuns: 100 },
        );
      });

      it('should accept strings with length <= max', () => {
        fc.assert(
          fc.property(
            fc.string({ minLength: 1, maxLength: 10 }),
            fc.integer({ min: 11, max: 20 }),
            (value, maxLen) => {
              const column = createColumn('code', ColumnType.STRING, false, `max:${maxLen}` as ValidationRule);
              const result = service.validateValue(value, column);
              expect(result.isValid).toBe(true);
            },
          ),
          { numRuns: 100 },
        );
      });

      it('should reject strings with length > max', () => {
        fc.assert(
          fc.property(
            fc.string({ minLength: 11, maxLength: 20 }),
            fc.integer({ min: 1, max: 10 }),
            (value, maxLen) => {
              const column = createColumn('code', ColumnType.STRING, false, `max:${maxLen}` as ValidationRule);
              const result = service.validateValue(value, column);
              expect(result.isValid).toBe(false);
              expect(result.error).toContain('characters');
            },
          ),
          { numRuns: 100 },
        );
      });
    });

    describe('required constraint', () => {
      it('should reject null/undefined/empty for required columns', () => {
        fc.assert(
          fc.property(
            fc.constantFrom(null, undefined, ''),
            fc.constantFrom(ColumnType.STRING, ColumnType.NUMBER, ColumnType.INTEGER),
            (value, type) => {
              const column = createColumn('field', type, true);
              const result = service.validateValue(value, column);
              expect(result.isValid).toBe(false);
              expect(result.error).toContain('required');
            },
          ),
          { numRuns: 50 },
        );
      });

      it('should accept null/undefined/empty for non-required columns', () => {
        fc.assert(
          fc.property(
            fc.constantFrom(null, undefined, ''),
            fc.constantFrom(ColumnType.STRING, ColumnType.NUMBER, ColumnType.INTEGER),
            (value, type) => {
              const column = createColumn('field', type, false);
              const result = service.validateValue(value, column);
              expect(result.isValid).toBe(true);
            },
          ),
          { numRuns: 50 },
        );
      });
    });

    describe('type validation', () => {
      it('should accept valid integers for INTEGER type', () => {
        fc.assert(
          fc.property(fc.integer({ min: -1000000, max: 1000000 }), (value) => {
            const column = createColumn('count', ColumnType.INTEGER, false);
            const result = service.validateValue(value, column);
            expect(result.isValid).toBe(true);
          }),
          { numRuns: 100 },
        );
      });

      it('should reject non-integers for INTEGER type', () => {
        fc.assert(
          fc.property(
            fc.float({ min: Math.fround(0.1), max: Math.fround(100), noNaN: true }).filter((n) => !Number.isInteger(n)),
            (value) => {
              const column = createColumn('count', ColumnType.INTEGER, false);
              const result = service.validateValue(value, column);
              expect(result.isValid).toBe(false);
              expect(result.error).toContain('integer');
            },
          ),
          { numRuns: 100 },
        );
      });

      it('should accept valid numbers for NUMBER type', () => {
        fc.assert(
          fc.property(fc.float({ min: Math.fround(-1000000), max: Math.fround(1000000), noNaN: true }), (value) => {
            const column = createColumn('price', ColumnType.NUMBER, false);
            const result = service.validateValue(value, column);
            expect(result.isValid).toBe(true);
          }),
          { numRuns: 100 },
        );
      });

      it('should accept valid booleans for BOOLEAN type', () => {
        fc.assert(
          fc.property(
            fc.oneof(
              fc.boolean(),
              fc.constantFrom('true', 'false', 'yes', 'no', '1', '0'),
            ),
            (value) => {
              const column = createColumn('active', ColumnType.BOOLEAN, false);
              const result = service.validateValue(value, column);
              expect(result.isValid).toBe(true);
            },
          ),
          { numRuns: 100 },
        );
      });
    });
  });
});


/**
 * Property 10: Row Validation Correctness
 * *For any* row and schema pair, validation SHALL accept rows that conform to all column
 * constraints and reject rows that violate any constraint, with appropriate error details.
 * **Feature: dynamic-schema-admin, Property 10: Row Validation Correctness**
 * **Validates: Requirements 5.1, 5.2, 5.3**
 */
describe('Property 10: Row Validation Correctness', () => {
  let service: DynamicValidationService;

  beforeEach(() => {
    service = new DynamicValidationService();
  });

  // Helper to create column definition
  const createColumn = (
    name: string,
    type: ColumnType,
    required: boolean = false,
    validation?: ValidationRule,
  ): ColumnDefinition => ({
    name,
    type,
    required,
    indexed: false,
    validation,
  });

  // Arbitrary for generating valid string values
  const validStringArb = fc.string({ minLength: 1, maxLength: 100 });

  // Arbitrary for generating valid integer values
  const validIntegerArb = fc.integer({ min: -1000000, max: 1000000 });

  // Arbitrary for generating valid number values
  const validNumberArb = fc.float({ min: Math.fround(-1000000), max: Math.fround(1000000), noNaN: true });

  // Arbitrary for generating valid email values
  const validEmailArb = fc
    .tuple(
      fc.stringMatching(/^[a-z][a-z0-9]{2,10}$/),
      fc.stringMatching(/^[a-z]{2,8}$/),
      fc.constantFrom('com', 'org', 'net'),
    )
    .map(([local, domain, tld]) => `${local}@${domain}.${tld}`);

  // Arbitrary for generating valid boolean values
  const validBooleanArb = fc.oneof(
    fc.boolean(),
    fc.constantFrom('true', 'false', 'yes', 'no', '1', '0'),
  );

  // Arbitrary for generating valid date values
  const validDateArb = fc
    .tuple(
      fc.integer({ min: 1990, max: 2030 }),
      fc.integer({ min: 1, max: 12 }),
      fc.integer({ min: 1, max: 28 }),
    )
    .map(
      ([year, month, day]) =>
        `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    );

  describe('validateRow', () => {
    it('should accept rows that conform to all column constraints', () => {
      fc.assert(
        fc.property(
          validStringArb,
          validIntegerArb,
          validEmailArb,
          (name, age, email) => {
            const schema: ColumnDefinition[] = [
              createColumn('name', ColumnType.STRING, true),
              createColumn('age', ColumnType.INTEGER, true),
              createColumn('email', ColumnType.EMAIL, true, 'email'),
            ];

            const row = { name, age, email };
            const result = service.validateRow(row, schema);

            expect(result.isValid).toBe(true);
            expect(result.errors).toHaveLength(0);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should reject rows with missing required fields', () => {
      fc.assert(
        fc.property(
          fc.constantFrom(null, undefined, ''),
          validIntegerArb,
          (name, age) => {
            const schema: ColumnDefinition[] = [
              createColumn('name', ColumnType.STRING, true),
              createColumn('age', ColumnType.INTEGER, true),
            ];

            const row = { name, age };
            const result = service.validateRow(row, schema);

            expect(result.isValid).toBe(false);
            expect(result.errors.length).toBeGreaterThan(0);
            expect(result.errors.some((e) => e.column === 'name')).toBe(true);
          },
        ),
        { numRuns: 50 },
      );
    });

    it('should reject rows with invalid type values', () => {
      fc.assert(
        fc.property(
          validStringArb,
          fc.string({ minLength: 1, maxLength: 10 }).filter((s) => isNaN(parseInt(s, 10))),
          (name, invalidAge) => {
            const schema: ColumnDefinition[] = [
              createColumn('name', ColumnType.STRING, true),
              createColumn('age', ColumnType.INTEGER, true),
            ];

            const row = { name, age: invalidAge };
            const result = service.validateRow(row, schema);

            expect(result.isValid).toBe(false);
            expect(result.errors.some((e) => e.column === 'age')).toBe(true);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should provide appropriate error details for each violation', () => {
      fc.assert(
        fc.property(
          fc.constantFrom(null, undefined, ''),
          fc.string({ minLength: 1, maxLength: 10 }).filter((s) => !s.includes('@')),
          (emptyName, invalidEmail) => {
            const schema: ColumnDefinition[] = [
              createColumn('name', ColumnType.STRING, true),
              createColumn('email', ColumnType.EMAIL, true, 'email'),
            ];

            const row = { name: emptyName, email: invalidEmail };
            const result = service.validateRow(row, schema);

            expect(result.isValid).toBe(false);
            expect(result.errors.length).toBe(2);

            const nameError = result.errors.find((e) => e.column === 'name');
            const emailError = result.errors.find((e) => e.column === 'email');

            expect(nameError).toBeDefined();
            expect(nameError?.message).toContain('required');
            expect(nameError?.value).toBe(emptyName);

            expect(emailError).toBeDefined();
            expect(emailError?.message).toContain('email');
            expect(emailError?.value).toBe(invalidEmail);
          },
        ),
        { numRuns: 50 },
      );
    });

    it('should accept optional fields with null/undefined values', () => {
      fc.assert(
        fc.property(
          validStringArb,
          fc.constantFrom(null, undefined, ''),
          (name, optionalField) => {
            const schema: ColumnDefinition[] = [
              createColumn('name', ColumnType.STRING, true),
              createColumn('nickname', ColumnType.STRING, false),
            ];

            const row = { name, nickname: optionalField };
            const result = service.validateRow(row, schema);

            expect(result.isValid).toBe(true);
            expect(result.errors).toHaveLength(0);
          },
        ),
        { numRuns: 50 },
      );
    });
  });

  describe('validateBatch', () => {
    it('should correctly separate valid and invalid rows', () => {
      fc.assert(
        fc.property(
          fc.array(validStringArb, { minLength: 1, maxLength: 5 }),
          fc.array(fc.constantFrom(null, undefined, ''), { minLength: 1, maxLength: 5 }),
          (validNames, invalidNames) => {
            const schema: ColumnDefinition[] = [
              createColumn('name', ColumnType.STRING, true),
            ];

            const validRows = validNames.map((name) => [name]);
            const invalidRows = invalidNames.map((name) => [name]);
            const allRows = [...validRows, ...invalidRows];

            const result = service.validateBatch(allRows, schema);

            expect(result.totalValid).toBe(validNames.length);
            expect(result.totalInvalid).toBe(invalidNames.length);
            expect(result.validRows.length).toBe(validNames.length);
            expect(result.invalidRows.length).toBe(invalidNames.length);
          },
        ),
        { numRuns: 50 },
      );
    });

    it('should preserve row indices for invalid rows', () => {
      fc.assert(
        fc.property(
          validStringArb,
          fc.constantFrom(null, undefined, ''),
          validStringArb,
          (valid1, invalid, valid2) => {
            const schema: ColumnDefinition[] = [
              createColumn('name', ColumnType.STRING, true),
            ];

            const rows = [[valid1], [invalid], [valid2]];
            const result = service.validateBatch(rows, schema);

            expect(result.totalValid).toBe(2);
            expect(result.totalInvalid).toBe(1);
            expect(result.invalidRows[0].rowIndex).toBe(1);
          },
        ),
        { numRuns: 50 },
      );
    });

    it('should include error details for each invalid row', () => {
      fc.assert(
        fc.property(
          fc.constantFrom(null, undefined, ''),
          fc.string({ minLength: 1, maxLength: 10 }).filter((s) => isNaN(parseInt(s, 10))),
          (emptyName, invalidAge) => {
            const schema: ColumnDefinition[] = [
              createColumn('name', ColumnType.STRING, true),
              createColumn('age', ColumnType.INTEGER, true),
            ];

            const rows = [[emptyName, invalidAge]];
            const result = service.validateBatch(rows, schema);

            expect(result.totalInvalid).toBe(1);
            expect(result.invalidRows[0].errors.length).toBe(2);
            expect(result.invalidRows[0].errors.some((e) => e.column === 'name')).toBe(true);
            expect(result.invalidRows[0].errors.some((e) => e.column === 'age')).toBe(true);
          },
        ),
        { numRuns: 50 },
      );
    });

    it('should handle empty batch', () => {
      const schema: ColumnDefinition[] = [
        createColumn('name', ColumnType.STRING, true),
      ];

      const result = service.validateBatch([], schema);

      expect(result.totalValid).toBe(0);
      expect(result.totalInvalid).toBe(0);
      expect(result.validRows).toHaveLength(0);
      expect(result.invalidRows).toHaveLength(0);
    });

    it('should handle batch with all valid rows', () => {
      fc.assert(
        fc.property(
          fc.array(validStringArb, { minLength: 1, maxLength: 10 }),
          (names) => {
            const schema: ColumnDefinition[] = [
              createColumn('name', ColumnType.STRING, true),
            ];

            const rows = names.map((name) => [name]);
            const result = service.validateBatch(rows, schema);

            expect(result.totalValid).toBe(names.length);
            expect(result.totalInvalid).toBe(0);
            expect(result.validRows.length).toBe(names.length);
            expect(result.invalidRows).toHaveLength(0);
          },
        ),
        { numRuns: 50 },
      );
    });

    it('should handle batch with all invalid rows', () => {
      fc.assert(
        fc.property(
          fc.array(fc.constantFrom(null, undefined, ''), { minLength: 1, maxLength: 10 }),
          (emptyValues) => {
            const schema: ColumnDefinition[] = [
              createColumn('name', ColumnType.STRING, true),
            ];

            const rows = emptyValues.map((val) => [val]);
            const result = service.validateBatch(rows, schema);

            expect(result.totalValid).toBe(0);
            expect(result.totalInvalid).toBe(emptyValues.length);
            expect(result.validRows).toHaveLength(0);
            expect(result.invalidRows.length).toBe(emptyValues.length);
          },
        ),
        { numRuns: 50 },
      );
    });
  });
});
