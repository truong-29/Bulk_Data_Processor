import { ValidationService } from './validation.service';

/**
 * Unit Tests for ValidationService
 * Tests edge cases for validation methods
 * Requirements: 5.1, 5.2, 5.3
 */
describe('ValidationService', () => {
  let validationService: ValidationService;

  beforeEach(() => {
    validationService = new ValidationService();
  });

  describe('validateRequired', () => {
    it('should return error for null value', () => {
      const result = validationService.validateRequired(null, 'testField');
      expect(result).not.toBeNull();
      expect(result?.field).toBe('testField');
      expect(result?.message).toBe('testField is required');
    });

    it('should return error for undefined value', () => {
      const result = validationService.validateRequired(undefined, 'testField');
      expect(result).not.toBeNull();
      expect(result?.field).toBe('testField');
    });

    it('should return error for empty string', () => {
      const result = validationService.validateRequired('', 'testField');
      expect(result).not.toBeNull();
    });

    it('should return error for whitespace-only string', () => {
      const result = validationService.validateRequired('   ', 'testField');
      expect(result).not.toBeNull();
    });

    it('should return null for valid non-empty string', () => {
      const result = validationService.validateRequired('valid', 'testField');
      expect(result).toBeNull();
    });

    it('should return null for number zero', () => {
      const result = validationService.validateRequired(0, 'testField');
      expect(result).toBeNull();
    });
  });

  describe('validateEmail', () => {
    // Valid email formats
    it('should return true for simple valid email', () => {
      expect(validationService.validateEmail('test@example.com')).toBe(true);
    });

    it('should return true for email with subdomain', () => {
      expect(validationService.validateEmail('test@mail.example.com')).toBe(true);
    });

    it('should return true for email with numbers', () => {
      expect(validationService.validateEmail('test123@example123.com')).toBe(true);
    });

    it('should return true for email with dots in local part', () => {
      expect(validationService.validateEmail('test.user@example.com')).toBe(true);
    });

    it('should return true for email with plus sign', () => {
      expect(validationService.validateEmail('test+tag@example.com')).toBe(true);
    });

    it('should return true for email with hyphen in domain', () => {
      expect(validationService.validateEmail('test@my-domain.com')).toBe(true);
    });

    // Invalid email formats
    it('should return false for email without @', () => {
      expect(validationService.validateEmail('testexample.com')).toBe(false);
    });

    it('should return false for email without domain', () => {
      expect(validationService.validateEmail('test@')).toBe(false);
    });

    it('should return false for email without local part', () => {
      expect(validationService.validateEmail('@example.com')).toBe(false);
    });

    it('should return false for email without TLD', () => {
      expect(validationService.validateEmail('test@example')).toBe(false);
    });

    it('should return false for empty string', () => {
      expect(validationService.validateEmail('')).toBe(false);
    });

    it('should return false for email with spaces', () => {
      expect(validationService.validateEmail('test @example.com')).toBe(false);
    });

    it('should return false for non-string input', () => {
      expect(validationService.validateEmail(123 as any)).toBe(false);
      expect(validationService.validateEmail(null as any)).toBe(false);
    });
  });

  describe('validatePrice', () => {
    // Valid prices
    it('should return true for positive integer', () => {
      expect(validationService.validatePrice(100)).toBe(true);
    });

    it('should return true for positive decimal', () => {
      expect(validationService.validatePrice(99.99)).toBe(true);
    });

    it('should return true for small positive number', () => {
      expect(validationService.validatePrice(0.01)).toBe(true);
    });

    it('should return true for large positive number', () => {
      expect(validationService.validatePrice(1000000)).toBe(true);
    });

    it('should return true for string number', () => {
      expect(validationService.validatePrice('99.99')).toBe(true);
    });

    // Invalid prices
    it('should return false for zero', () => {
      expect(validationService.validatePrice(0)).toBe(false);
    });

    it('should return false for negative number', () => {
      expect(validationService.validatePrice(-10)).toBe(false);
    });

    it('should return false for negative decimal', () => {
      expect(validationService.validatePrice(-0.01)).toBe(false);
    });

    it('should return false for NaN', () => {
      expect(validationService.validatePrice(NaN)).toBe(false);
    });

    it('should return false for non-numeric string', () => {
      expect(validationService.validatePrice('abc')).toBe(false);
    });

    it('should return false for empty string', () => {
      expect(validationService.validatePrice('')).toBe(false);
    });
  });

  describe('validateRecord', () => {
    it('should pass for valid record', () => {
      const record = {
        name: 'Product Name',
        email: 'test@example.com',
        price: 99.99,
      };
      const result = validationService.validateRecord(record);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should fail with multiple errors for completely invalid record', () => {
      const record = {
        name: '',
        email: 'invalid-email',
        price: -10,
      };
      const result = validationService.validateRecord(record);
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThanOrEqual(2);
    });

    it('should include all field errors in result', () => {
      const record = {
        name: null,
        email: null,
        price: null,
      };
      const result = validationService.validateRecord(record);
      expect(result.isValid).toBe(false);
      expect(result.errors.some((e) => e.field === 'name')).toBe(true);
      expect(result.errors.some((e) => e.field === 'email')).toBe(true);
      expect(result.errors.some((e) => e.field === 'price')).toBe(true);
    });

    it('should handle string price correctly', () => {
      const record = {
        name: 'Product',
        email: 'test@example.com',
        price: '50.00',
      };
      const result = validationService.validateRecord(record);
      expect(result.isValid).toBe(true);
    });
  });
});
