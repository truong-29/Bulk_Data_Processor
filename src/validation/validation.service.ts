import { Injectable } from '@nestjs/common';

export interface ValidationError {
  field: string;
  message: string;
  value: any;
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
}

export interface ProductRecord {
  name?: string | null;
  email?: string | null;
  price?: string | number | null;
  [key: string]: any;
}

@Injectable()
export class ValidationService {
  private readonly emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  /**
   * Validates that a required field is not empty or null
   * Requirements: 5.1
   */
  validateRequired(value: any, fieldName: string): ValidationError | null {
    if (value === null || value === undefined) {
      return {
        field: fieldName,
        message: `${fieldName} is required`,
        value,
      };
    }

    if (typeof value === 'string' && value.trim() === '') {
      return {
        field: fieldName,
        message: `${fieldName} is required`,
        value,
      };
    }

    return null;
  }

  /**
   * Validates email format using regex pattern
   * Requirements: 5.2
   */
  validateEmail(email: string): boolean {
    if (typeof email !== 'string') {
      return false;
    }
    return this.emailRegex.test(email);
  }

  /**
   * Validates that price is a positive number greater than zero
   * Requirements: 5.3
   */
  validatePrice(price: number | string): boolean {
    const numPrice = typeof price === 'string' ? parseFloat(price) : price;
    
    if (typeof numPrice !== 'number' || isNaN(numPrice)) {
      return false;
    }

    return numPrice > 0;
  }

  /**
   * Validates a complete product record
   * Requirements: 5.1, 5.2, 5.3
   */
  validateRecord(record: ProductRecord): ValidationResult {
    const errors: ValidationError[] = [];

    // Validate required fields
    const nameError = this.validateRequired(record.name, 'name');
    if (nameError) {
      errors.push(nameError);
    }

    const emailError = this.validateRequired(record.email, 'email');
    if (emailError) {
      errors.push(emailError);
    }

    const priceError = this.validateRequired(record.price, 'price');
    if (priceError) {
      errors.push(priceError);
    }

    // Validate email format (only if email is present)
    if (!emailError && record.email && !this.validateEmail(record.email)) {
      errors.push({
        field: 'email',
        message: 'email must be a valid email format',
        value: record.email,
      });
    }

    // Validate price value (only if price is present)
    if (!priceError && record.price !== null && record.price !== undefined) {
      if (!this.validatePrice(record.price)) {
        errors.push({
          field: 'price',
          message: 'price must be a positive number greater than zero',
          value: record.price,
        });
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }
}
