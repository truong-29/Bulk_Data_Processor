import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FileUpload, { validateFileType } from './FileUpload';

// Mock axios
vi.mock('axios', () => ({
  default: {
    post: vi.fn(),
  },
}));

describe('FileUpload Component', () => {
  describe('validateFileType', () => {
    it('should accept .csv files', () => {
      expect(validateFileType('data.csv')).toBe(true);
      expect(validateFileType('DATA.CSV')).toBe(true);
    });

    it('should accept .xlsx files', () => {
      expect(validateFileType('data.xlsx')).toBe(true);
      expect(validateFileType('DATA.XLSX')).toBe(true);
    });

    it('should accept .xls files', () => {
      expect(validateFileType('data.xls')).toBe(true);
      expect(validateFileType('DATA.XLS')).toBe(true);
    });

    it('should reject invalid file types', () => {
      expect(validateFileType('data.txt')).toBe(false);
      expect(validateFileType('data.pdf')).toBe(false);
      expect(validateFileType('data.json')).toBe(false);
    });
  });

  describe('Rendering', () => {
    it('should render upload dropzone', () => {
      const onUploadStart = vi.fn();
      render(<FileUpload onUploadStart={onUploadStart} />);

      expect(
        screen.getByText(/drag and drop file here/i),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/or click to select file/i),
      ).toBeInTheDocument();
    });

    it('should show error for invalid file type', () => {
      const onUploadStart = vi.fn();
      render(<FileUpload onUploadStart={onUploadStart} />);

      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      const file = new File(['content'], 'test.txt', { type: 'text/plain' });

      fireEvent.change(input, { target: { files: [file] } });

      expect(
        screen.getByText(/invalid file type/i),
      ).toBeInTheDocument();
    });
  });
});
