/**
 * **Feature: ui-ux-redesign, Property 7: Column drag-and-drop reorders correctly**
 * **Validates: Requirements 4.3**
 *
 * *For any* drag operation moving column from index A to index B,
 * the resulting columns array should have the dragged column at index B
 * and all other columns shifted accordingly.
 */
import * as fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { ColumnDefinition, ColumnType, ValidationRule } from '../types/schema.types';
import { reorderColumns, validateSchemaForm, hasValidationErrors, hasUnsavedChanges } from './SchemaEditor';

// Valid validation rules - shared across all tests
const validationRules: ValidationRule[] = ['email', 'positive', 'url', 'phone'];

// Arbitrary for generating valid column definition - shared across all tests
const columnArb: fc.Arbitrary<ColumnDefinition> = fc.record({
  name: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
  type: fc.constantFrom(...Object.values(ColumnType)),
  required: fc.boolean(),
  indexed: fc.boolean(),
  validation: fc.option(fc.constantFrom(...validationRules), { nil: undefined }),
  defaultValue: fc.option(fc.oneof(fc.string(), fc.integer(), fc.boolean()), { nil: undefined }),
});

// Arbitrary for generating array of columns with at least 2 elements
const columnsArb = fc.array(columnArb, { minLength: 2, maxLength: 20 });

describe('SchemaEditor Property Tests', () => {

  describe('Property 7: Column drag-and-drop reorders correctly', () => {
    it('should move dragged column to target position', () => {
      fc.assert(
        fc.property(
          columnsArb.chain(columns => 
            fc.tuple(
              fc.constant(columns),
              fc.integer({ min: 0, max: columns.length - 1 }),
              fc.integer({ min: 0, max: columns.length - 1 })
            )
          ),
          ([columns, sourceIndex, targetIndex]) => {
            const originalColumn = columns[sourceIndex];
            const result = reorderColumns(columns, sourceIndex, targetIndex);
            
            // The dragged column should be at the target position
            expect(result[targetIndex]).toEqual(originalColumn);
            
            return true;
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should preserve all columns after reorder', () => {
      fc.assert(
        fc.property(
          columnsArb.chain(columns => 
            fc.tuple(
              fc.constant(columns),
              fc.integer({ min: 0, max: columns.length - 1 }),
              fc.integer({ min: 0, max: columns.length - 1 })
            )
          ),
          ([columns, sourceIndex, targetIndex]) => {
            const result = reorderColumns(columns, sourceIndex, targetIndex);
            
            // Length should be preserved
            expect(result.length).toBe(columns.length);
            
            // All original columns should still exist (by name)
            const originalNames = columns.map(c => c.name).sort();
            const resultNames = result.map(c => c.name).sort();
            expect(resultNames).toEqual(originalNames);
            
            return true;
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should not modify original array', () => {
      fc.assert(
        fc.property(
          columnsArb.chain(columns => 
            fc.tuple(
              fc.constant(columns),
              fc.integer({ min: 0, max: columns.length - 1 }),
              fc.integer({ min: 0, max: columns.length - 1 })
            )
          ),
          ([columns, sourceIndex, targetIndex]) => {
            const originalCopy = [...columns];
            reorderColumns(columns, sourceIndex, targetIndex);
            
            // Original array should not be modified
            expect(columns).toEqual(originalCopy);
            
            return true;
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should return same array when source equals target', () => {
      fc.assert(
        fc.property(
          columnsArb.chain(columns => 
            fc.tuple(
              fc.constant(columns),
              fc.integer({ min: 0, max: columns.length - 1 })
            )
          ),
          ([columns, index]) => {
            const result = reorderColumns(columns, index, index);
            
            // When source equals target, result should equal original
            expect(result).toEqual(columns);
            
            return true;
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should correctly shift other columns when moving forward', () => {
      fc.assert(
        fc.property(
          fc.array(columnArb, { minLength: 3, maxLength: 10 }).chain(columns => 
            fc.tuple(
              fc.constant(columns),
              fc.integer({ min: 0, max: Math.floor(columns.length / 2) - 1 }),
              fc.integer({ min: Math.floor(columns.length / 2), max: columns.length - 1 })
            )
          ),
          ([columns, sourceIndex, targetIndex]) => {
            // Ensure sourceIndex < targetIndex
            if (sourceIndex >= targetIndex) return true;
            
            const result = reorderColumns(columns, sourceIndex, targetIndex);
            
            // Columns between source and target should shift left by 1
            for (let i = sourceIndex; i < targetIndex; i++) {
              expect(result[i]).toEqual(columns[i + 1]);
            }
            
            return true;
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should correctly shift other columns when moving backward', () => {
      fc.assert(
        fc.property(
          fc.array(columnArb, { minLength: 3, maxLength: 10 }).chain(columns => 
            fc.tuple(
              fc.constant(columns),
              fc.integer({ min: Math.floor(columns.length / 2), max: columns.length - 1 }),
              fc.integer({ min: 0, max: Math.floor(columns.length / 2) - 1 })
            )
          ),
          ([columns, sourceIndex, targetIndex]) => {
            // Ensure sourceIndex > targetIndex
            if (sourceIndex <= targetIndex) return true;
            
            const result = reorderColumns(columns, sourceIndex, targetIndex);
            
            // Columns between target and source should shift right by 1
            for (let i = targetIndex + 1; i <= sourceIndex; i++) {
              expect(result[i]).toEqual(columns[i - 1]);
            }
            
            return true;
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle invalid indices gracefully', () => {
      fc.assert(
        fc.property(
          columnsArb,
          fc.integer({ min: -100, max: -1 }),
          fc.integer({ min: 0, max: 100 }),
          (columns, negativeIndex, targetIndex) => {
            // Invalid source index should return original array
            const result = reorderColumns(columns, negativeIndex, targetIndex);
            expect(result).toEqual(columns);
            
            return true;
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle out of bounds target index gracefully', () => {
      fc.assert(
        fc.property(
          columnsArb.chain(columns => 
            fc.tuple(
              fc.constant(columns),
              fc.integer({ min: 0, max: columns.length - 1 }),
              fc.integer({ min: columns.length, max: columns.length + 100 })
            )
          ),
          ([columns, sourceIndex, outOfBoundsTarget]) => {
            // Out of bounds target should return original array
            const result = reorderColumns(columns, sourceIndex, outOfBoundsTarget);
            expect(result).toEqual(columns);
            
            return true;
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});


/**
 * **Feature: ui-ux-redesign, Property 8: Validation errors display on correct fields**
 * **Validates: Requirements 4.4**
 *
 * *For any* validation error object mapping field names to error messages,
 * each field with an error should display the corresponding error message below it.
 */

// Arbitrary for generating column with potentially empty name
const columnWithPotentialErrorArb: fc.Arbitrary<ColumnDefinition> = fc.record({
  name: fc.oneof(
    fc.constant(''),
    fc.constant('   '),
    fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0)
  ),
  type: fc.constantFrom(...Object.values(ColumnType)),
  required: fc.boolean(),
  indexed: fc.boolean(),
  validation: fc.option(fc.constantFrom(...validationRules), { nil: undefined }),
  defaultValue: fc.option(fc.oneof(fc.string(), fc.integer(), fc.boolean()), { nil: undefined }),
});

describe('Property 8: Validation errors display on correct fields', () => {

  it('should return name error when name is empty', () => {
    fc.assert(
      fc.property(
        fc.oneof(fc.constant(''), fc.constant('   '), fc.constant('\t\n')),
        fc.array(columnArb, { minLength: 1, maxLength: 5 }),
        (emptyName, columns) => {
          const errors = validateSchemaForm(emptyName, columns);
          
          // Should have name error
          expect(errors.name).toBeDefined();
          expect(errors.name).toBe('Tên schema là bắt buộc');
          
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should not return name error when name is valid', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
        fc.array(columnArb, { minLength: 1, maxLength: 5 }),
        (validName, columns) => {
          const errors = validateSchemaForm(validName, columns);
          
          // Should not have name error
          expect(errors.name).toBeUndefined();
          
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should return column error for empty column names at correct index', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
        fc.array(columnWithPotentialErrorArb, { minLength: 1, maxLength: 10 }),
        (validName, columns) => {
          const errors = validateSchemaForm(validName, columns);
          
          // Check each column
          for (let i = 0; i < columns.length; i++) {
            const col = columns[i];
            const hasEmptyName = !col.name.trim();
            
            if (hasEmptyName) {
              // Should have error at this index
              expect(errors.columns?.[i]?.name).toBeDefined();
            }
          }
          
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should return duplicate column error at correct index', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
        fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.trim().length > 0),
        (validName, duplicateName) => {
          // Create columns with duplicate names
          const columns: ColumnDefinition[] = [
            { name: duplicateName, type: ColumnType.STRING, required: false, indexed: false },
            { name: duplicateName, type: ColumnType.NUMBER, required: true, indexed: false },
          ];
          
          const errors = validateSchemaForm(validName, columns);
          
          // Second column should have duplicate error
          expect(errors.columns?.[1]?.name).toContain('trùng lặp');
          
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should return general error when columns array is empty', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
        (validName) => {
          const errors = validateSchemaForm(validName, []);
          
          // Should have general error
          expect(errors.general).toBeDefined();
          expect(errors.general).toBe('Schema phải có ít nhất một cột');
          
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should return no errors for valid form data', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
        fc.array(columnArb, { minLength: 1, maxLength: 5 }).filter(cols => {
          // Ensure unique column names
          const names = cols.map(c => c.name.toLowerCase());
          return new Set(names).size === names.length;
        }),
        (validName, validColumns) => {
          const errors = validateSchemaForm(validName, validColumns);
          
          // Should have no errors
          expect(hasValidationErrors(errors)).toBe(false);
          
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should correctly identify when validation errors exist', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.constant(''),
          fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0)
        ),
        fc.array(columnWithPotentialErrorArb, { minLength: 0, maxLength: 5 }),
        (name, columns) => {
          const errors = validateSchemaForm(name, columns);
          const hasErrors = hasValidationErrors(errors);
          
          // Check if there should be errors
          const shouldHaveNameError = !name.trim();
          const shouldHaveGeneralError = columns.length === 0;
          const shouldHaveColumnErrors = columns.some((c, i) => {
            if (!c.name.trim()) return true;
            // Check for duplicates
            const prevNames = columns.slice(0, i).map(col => col.name.toLowerCase());
            return prevNames.includes(c.name.toLowerCase());
          });
          
          const expectedHasErrors = shouldHaveNameError || shouldHaveGeneralError || shouldHaveColumnErrors;
          
          expect(hasErrors).toBe(expectedHasErrors);
          
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should return false for hasValidationErrors when no errors', () => {
    const emptyErrors = {};
    expect(hasValidationErrors(emptyErrors)).toBe(false);
    
    const errorsWithEmptyColumns = { columns: {} };
    expect(hasValidationErrors(errorsWithEmptyColumns)).toBe(false);
  });
});

/**
 * **Feature: ui-ux-redesign, Property 9: Unsaved changes trigger confirmation**
 * **Validates: Requirements 4.6**
 *
 * *For any* navigation attempt when the form has unsaved changes (isDirty === true),
 * a confirmation dialog should be displayed before navigation proceeds.
 */
describe('Property 9: Unsaved changes trigger confirmation', () => {

  // Arbitrary for generating column definition
  const columnForComparisonArb: fc.Arbitrary<ColumnDefinition> = fc.record({
    name: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
    type: fc.constantFrom(...Object.values(ColumnType)),
    required: fc.boolean(),
    indexed: fc.boolean(),
    validation: fc.option(fc.constantFrom(...validationRules), { nil: undefined }),
    defaultValue: fc.option(fc.oneof(fc.string(), fc.integer(), fc.boolean()), { nil: undefined }),
  });

  it('should return false when all values are identical', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 0, maxLength: 50 }),
        fc.string({ minLength: 0, maxLength: 200 }),
        fc.boolean(),
        fc.array(columnForComparisonArb, { minLength: 1, maxLength: 5 }),
        (name, description, isTemplate, columns) => {
          const result = hasUnsavedChanges(
            name, description, isTemplate, columns,
            name, description, isTemplate, columns
          );
          
          expect(result).toBe(false);
          
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should return true when name changes', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }),
        fc.string({ minLength: 1, maxLength: 50 }),
        fc.string({ minLength: 0, maxLength: 200 }),
        fc.boolean(),
        fc.array(columnForComparisonArb, { minLength: 1, maxLength: 5 }),
        (name1, name2, description, isTemplate, columns) => {
          // Skip if names are the same
          if (name1 === name2) return true;
          
          const result = hasUnsavedChanges(
            name1, description, isTemplate, columns,
            name2, description, isTemplate, columns
          );
          
          expect(result).toBe(true);
          
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should return true when description changes', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }),
        fc.string({ minLength: 0, maxLength: 200 }),
        fc.string({ minLength: 0, maxLength: 200 }),
        fc.boolean(),
        fc.array(columnForComparisonArb, { minLength: 1, maxLength: 5 }),
        (name, desc1, desc2, isTemplate, columns) => {
          // Skip if descriptions are the same
          if (desc1 === desc2) return true;
          
          const result = hasUnsavedChanges(
            name, desc1, isTemplate, columns,
            name, desc2, isTemplate, columns
          );
          
          expect(result).toBe(true);
          
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should return true when isTemplate changes', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }),
        fc.string({ minLength: 0, maxLength: 200 }),
        fc.array(columnForComparisonArb, { minLength: 1, maxLength: 5 }),
        (name, description, columns) => {
          const result = hasUnsavedChanges(
            name, description, true, columns,
            name, description, false, columns
          );
          
          expect(result).toBe(true);
          
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should return true when columns length changes', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }),
        fc.string({ minLength: 0, maxLength: 200 }),
        fc.boolean(),
        fc.array(columnForComparisonArb, { minLength: 2, maxLength: 5 }),
        (name, description, isTemplate, columns) => {
          const shorterColumns = columns.slice(0, -1);
          
          const result = hasUnsavedChanges(
            name, description, isTemplate, columns,
            name, description, isTemplate, shorterColumns
          );
          
          expect(result).toBe(true);
          
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should return true when column name changes', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }),
        fc.string({ minLength: 0, maxLength: 200 }),
        fc.boolean(),
        fc.array(columnForComparisonArb, { minLength: 1, maxLength: 5 }),
        fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
        (name, description, isTemplate, columns, newColumnName) => {
          // Skip if new name is same as first column
          if (columns[0].name === newColumnName) return true;
          
          const modifiedColumns = [...columns];
          modifiedColumns[0] = { ...modifiedColumns[0], name: newColumnName };
          
          const result = hasUnsavedChanges(
            name, description, isTemplate, modifiedColumns,
            name, description, isTemplate, columns
          );
          
          expect(result).toBe(true);
          
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should return true when column type changes', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }),
        fc.string({ minLength: 0, maxLength: 200 }),
        fc.boolean(),
        fc.array(columnForComparisonArb, { minLength: 1, maxLength: 5 }),
        (name, description, isTemplate, columns) => {
          // Change the type of first column
          const originalType = columns[0].type;
          const newType = originalType === ColumnType.STRING ? ColumnType.NUMBER : ColumnType.STRING;
          
          const modifiedColumns = [...columns];
          modifiedColumns[0] = { ...modifiedColumns[0], type: newType };
          
          const result = hasUnsavedChanges(
            name, description, isTemplate, modifiedColumns,
            name, description, isTemplate, columns
          );
          
          expect(result).toBe(true);
          
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should return true when column required flag changes', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }),
        fc.string({ minLength: 0, maxLength: 200 }),
        fc.boolean(),
        fc.array(columnForComparisonArb, { minLength: 1, maxLength: 5 }),
        (name, description, isTemplate, columns) => {
          const modifiedColumns = [...columns];
          modifiedColumns[0] = { ...modifiedColumns[0], required: !columns[0].required };
          
          const result = hasUnsavedChanges(
            name, description, isTemplate, modifiedColumns,
            name, description, isTemplate, columns
          );
          
          expect(result).toBe(true);
          
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });
});
