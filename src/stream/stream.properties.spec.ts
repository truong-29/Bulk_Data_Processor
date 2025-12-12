import * as fc from 'fast-check';
import {
  recordToCsvLine,
  parseCsvLine,
  ProductRecord,
} from './stream-processor.service';

/**
 * **Feature: bulk-data-processor, Property 1: CSV Parsing Round-Trip**
 * **Validates: Requirements 1.2**
 *
 * For any valid product data object, converting it to CSV format and then
 * parsing it back should produce an equivalent object with the same field values.
 */
describe('Stream Processing Properties', () => {
  describe('Property 1: CSV Parsing Round-Trip', () => {
    // Generator for valid product record fields (excluding rowNumber)
    const productFieldsArb = fc.record({
      name: fc.string({ minLength: 0, maxLength: 100 }).filter((s) => !s.includes('\r')),
      email: fc.string({ minLength: 0, maxLength: 100 }).filter((s) => !s.includes('\r')),
      price: fc.oneof(
        fc.integer({ min: 0, max: 1000000 }).map(String),
        fc.double({ min: 0, max: 1000000, noNaN: true }).map((n) => n.toFixed(2)),
      ),
      category: fc.string({ minLength: 0, maxLength: 50 }).filter((s) => !s.includes('\r')),
    });

    it('should preserve field values after CSV round-trip', () => {
      fc.assert(
        fc.property(productFieldsArb, (fields) => {
          // Convert to CSV line
          const csvLine = recordToCsvLine(fields);

          // Parse back
          const parsed = parseCsvLine(csvLine, 1);

          // Verify round-trip preserves values
          expect(parsed).not.toBeNull();
          expect(parsed!.name).toBe(fields.name);
          expect(parsed!.email).toBe(fields.email);
          expect(parsed!.price).toBe(fields.price);
          expect(parsed!.category).toBe(fields.category);
        }),
        { numRuns: 100 },
      );
    });

    it('should handle special characters in fields', () => {
      fc.assert(
        fc.property(
          fc.record({
            name: fc.constantFrom(
              'John, Doe',
              'Jane "The Great" Smith',
              'Line1\nLine2',
              'Normal Name',
              '',
            ),
            email: fc.constantFrom(
              'test@example.com',
              'user,name@domain.com',
              '"quoted"@test.com',
              '',
            ),
            price: fc.constantFrom('100', '99.99', '0', '1000000'),
            category: fc.constantFrom(
              'Electronics',
              'Home, Garden',
              'Books "Fiction"',
              '',
            ),
          }),
          (fields) => {
            const csvLine = recordToCsvLine(fields);
            const parsed = parseCsvLine(csvLine, 1);

            expect(parsed).not.toBeNull();
            expect(parsed!.name).toBe(fields.name);
            expect(parsed!.email).toBe(fields.email);
            expect(parsed!.price).toBe(fields.price);
            expect(parsed!.category).toBe(fields.category);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should handle empty fields correctly', () => {
      fc.assert(
        fc.property(
          fc.record({
            name: fc.constantFrom('', 'ValidName'),
            email: fc.constantFrom('', 'test@test.com'),
            price: fc.constantFrom('', '0', '100'),
            category: fc.constantFrom('', 'Category'),
          }),
          (fields) => {
            const csvLine = recordToCsvLine(fields);
            const parsed = parseCsvLine(csvLine, 1);

            expect(parsed).not.toBeNull();
            expect(parsed!.name).toBe(fields.name);
            expect(parsed!.email).toBe(fields.email);
            expect(parsed!.price).toBe(fields.price);
            expect(parsed!.category).toBe(fields.category);
          },
        ),
        { numRuns: 100 },
      );
    });
  });
});
