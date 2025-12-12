import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ErrorTable from './ErrorTable';
import { ImportError } from '../types';

describe('ErrorTable Component', () => {
  const createErrors = (count: number): ImportError[] =>
    Array.from({ length: count }, (_, i) => ({
      id: `error-${i + 1}`,
      rowNumber: i + 1,
      errorMessage: `Error message ${i + 1}`,
      rawData: { field: `value-${i + 1}` },
    }));

  it('should display error count', () => {
    const { container } = render(<ErrorTable errors={createErrors(5)} />);
    expect(screen.getByText('Import Errors')).toBeInTheDocument();
    // Use specific selector for error count badge
    const errorCount = container.querySelector('.error-count');
    expect(errorCount).toHaveTextContent('5');
    expect(screen.getByText('errors')).toBeInTheDocument();
  });

  it('should display row numbers and error messages', () => {
    const errors = createErrors(3);
    render(<ErrorTable errors={errors} />);

    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('Error message 1')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('Error message 2')).toBeInTheDocument();
  });

  it('should not show pagination for small lists', () => {
    render(<ErrorTable errors={createErrors(5)} pageSize={10} />);
    expect(screen.queryByText(/page/i)).not.toBeInTheDocument();
  });

  it('should show pagination for large lists', () => {
    const { container } = render(<ErrorTable errors={createErrors(25)} pageSize={10} />);
    // Check pagination buttons exist
    expect(screen.getByText(/Previous/)).toBeInTheDocument();
    expect(screen.getByText(/Next/)).toBeInTheDocument();
    // Check pagination pages container exists with page buttons
    const paginationPages = container.querySelector('.pagination-pages');
    expect(paginationPages).toBeInTheDocument();
    const pageButtons = paginationPages?.querySelectorAll('.pagination-page');
    expect(pageButtons?.length).toBe(3);
  });

  it('should navigate to next page', () => {
    render(<ErrorTable errors={createErrors(25)} pageSize={10} />);

    const nextButton = screen.getByText(/Next/);
    fireEvent.click(nextButton);

    // Check we're on page 2 by verifying row 11 is visible
    expect(screen.getByText('11')).toBeInTheDocument();
    expect(screen.getByText('Error message 11')).toBeInTheDocument();
  });

  it('should navigate to previous page', () => {
    render(<ErrorTable errors={createErrors(25)} pageSize={10} />);

    // Go to page 2
    fireEvent.click(screen.getByText(/Next/));
    expect(screen.getByText('11')).toBeInTheDocument();

    // Go back to page 1
    fireEvent.click(screen.getByText(/Previous/));
    expect(screen.getByText('Error message 1')).toBeInTheDocument();
  });

  it('should disable Previous button on first page', () => {
    render(<ErrorTable errors={createErrors(25)} pageSize={10} />);
    const prevButton = screen.getByText(/Previous/);
    expect(prevButton).toBeDisabled();
  });

  it('should disable Next button on last page', () => {
    render(<ErrorTable errors={createErrors(25)} pageSize={10} />);

    // Go to last page
    fireEvent.click(screen.getByText(/Next/));
    fireEvent.click(screen.getByText(/Next/));

    const nextButton = screen.getByText(/Next/);
    expect(nextButton).toBeDisabled();
  });
});
