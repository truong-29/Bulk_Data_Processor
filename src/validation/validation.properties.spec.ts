import * as fc from 'fast-check';
import { ValidationService, ProductRecord } from './validation.service';

/**
 * Property-Based Tests for ValidationService
 * **Feature: bulk-data-processor, Property 3: Validation Rules Completeness**
 * **Validates: Requirements 5.1, 5.2, 5.3**
 */
describe('ValidationService Property Tests', () => {
  let validationService: ValidationService;

  beforeEach(() => {
    validationService = new ValidationService();
  });

  // Arbitrary for valid email
  const validEmailArb = fc
    .tuple(
      fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), { minLength: 1, maxLength: 10 }),
      fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), { minLength: 1, maxLength: 10 }),
      fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')), { minLength: 2, maxLength: 4 }),
    )
    .map(([local, domain, tld]) => `${local}@${domain}.${tld}`);

  // Arbitrary for invalid email (missing @, missing domain, etc.)
  const invalidEmailArb = fc.oneof(
    fc.string({ minLength: 1 }).filter((s) => !s.includes('@')), // No @
    fc.string({ minLength: 1 }).map((s) => `${s}@`), // No domain
    fc.string({ minLength: 1 }).map((s) => `@${s}`), // No local part
    fc.constant(''), // Empty
  );

  // Arbitrary for valid price (positive number > 0, using Math.fround for 32-bit float compatibility)
  const validPriceArb = fc.float({ min: Math.fround(0.01), max: Math.fround(1000000), noNaN: true });

  // Arbitrary for invalid price (zero, negative, NaN)
  const invalidPriceArb = fc.oneof(
    fc.constant(0),
    fc.float({ max: Math.fround(-0.01), noNaN: true }),
    fc.constant(NaN),
  );

  // Arbitrary for non-empty string
  const nonEmptyStringArb = fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0);

  // Arbitrary for empty/null values
  const emptyValueArb = fc.oneof(
    fc.constant(null),
    fc.constant(undefined),
    fc.constant(''),
    fc.stringOf(fc.constant(' '), { minLength: 1, maxLength: 5 }), // Whitespace only
  );

  /**
   * Property 3: Validation Rules Completeness
   * For any product record:
   * - If any required field (name, email, price) is empty or null, validation should fail
   */
  describe('Property 3: Validation Rules Completeness', () => {
    it('should fail validation when name is empty or null', () => {
      fc.assert(
        fc.property(
          emptyValueArb,
          validEmailArb,
          validPriceArb,
          (name, email, price) => {
            const record: ProductRecord = { name, email, price };
            const result = validationService.validateRecord(record);
            
            expect(result.isValid).toBe(false);
            expect(result.errors.some((e) => e.field === 'name')).toBe(true);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should fail validation when email is empty or null', () => {
      fc.assert(
        fc.property(
          nonEmptyStringArb,
          emptyValueArb,
          validPriceArb,
          (name, email, price) => {
            const record: ProductRecord = { name, email, price };
            const result = validationService.validateRecord(record);
            
            expect(result.isValid).toBe(false);
            expect(result.errors.some((e) => e.field === 'email')).toBe(true);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should fail validation when price is empty or null', () => {
      fc.assert(
        fc.property(
          nonEmptyStringArb,
          validEmailArb,
          fc.oneof(fc.constant(null), fc.constant(undefined), fc.constant('')),
          (name, email, price) => {
            const record: ProductRecord = { name, email, price };
            const result = validationService.validateRecord(record);
            
            expect(result.isValid).toBe(false);
            expect(result.errors.some((e) => e.field === 'price')).toBe(true);
          },
        ),
        { numRuns: 100 },
      );
    });

    /**
     * If email does not match the email regex pattern, validation should fail
     */
    it('should fail validation when email format is invalid', () => {
      fc.assert(
        fc.property(
          nonEmptyStringArb,
          invalidEmailArb,
          validPriceArb,
          (name, email, price) => {
            const record: ProductRecord = { name, email, price };
            const result = validationService.validateRecord(record);
            
            expect(result.isValid).toBe(false);
            expect(result.errors.some((e) => e.field === 'email')).toBe(true);
          },
        ),
        { numRuns: 100 },
      );
    });

    /**
     * If price is not a positive number greater than zero, validation should fail
     */
    it('should fail validation when price is not positive', () => {
      fc.assert(
        fc.property(
          nonEmptyStringArb,
          validEmailArb,
          invalidPriceArb,
          (name, email, price) => {
            const record: ProductRecord = { name, email, price };
            const result = validationService.validateRecord(record);
            
            expect(result.isValid).toBe(false);
            expect(result.errors.some((e) => e.field === 'price')).toBe(true);
          },
        ),
        { numRuns: 100 },
      );
    });

    /**
     * If all fields are valid, validation should pass
     */
    it('should pass validation when all fields are valid', () => {
      fc.assert(
        fc.property(
          nonEmptyStringArb,
          validEmailArb,
          validPriceArb,
          (name, email, price) => {
            const record: ProductRecord = { name, email, price };
            const result = validationService.validateRecord(record);
            
            expect(result.isValid).toBe(true);
            expect(result.errors).toHaveLength(0);
          },
        ),
        { numRuns: 100 },
      );
    });
  });
});
