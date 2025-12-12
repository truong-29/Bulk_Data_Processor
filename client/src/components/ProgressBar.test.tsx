import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ProgressBar from './ProgressBar';
import { ProgressData, UploadStatus } from '../types';

describe('ProgressBar Component', () => {
  const createProgress = (overrides: Partial<ProgressData> = {}): ProgressData => ({
    sessionId: 'test-session',
    percentage: 50,
    processedRows: 500,
    totalRows: 1000,
    status: UploadStatus.PROCESSING,
    startTime: Date.now() - 10000, // Started 10 seconds ago
    ...overrides,
  });

  it('should display percentage', () => {
    render(<ProgressBar progress={createProgress({ percentage: 75.5 })} />);
    expect(screen.getByText('75.5%')).toBeInTheDocument();
  });

  it('should display processed and total rows', () => {
    render(
      <ProgressBar
        progress={createProgress({ processedRows: 1500, totalRows: 3000 })}
      />,
    );
    expect(screen.getByText('1,500 / 3,000')).toBeInTheDocument();
  });

  it('should display PROCESSING status via progress bar class', () => {
    const { container } = render(<ProgressBar progress={createProgress({ status: UploadStatus.PROCESSING })} />);
    const progressFill = container.querySelector('.progress-bar-fill');
    expect(progressFill).toHaveClass('processing');
  });

  it('should display COMPLETED status via progress bar class', () => {
    const { container } = render(
      <ProgressBar
        progress={createProgress({
          status: UploadStatus.COMPLETED,
          percentage: 100,
          processedRows: 1000,
        })}
      />,
    );
    const progressFill = container.querySelector('.progress-bar-fill');
    expect(progressFill).toHaveClass('completed');
  });

  it('should display FAILED status via progress bar class', () => {
    const { container } = render(<ProgressBar progress={createProgress({ status: UploadStatus.FAILED })} />);
    const progressFill = container.querySelector('.progress-bar-fill');
    expect(progressFill).toHaveClass('failed');
  });

  it('should set progress bar width based on percentage', () => {
    const { container } = render(
      <ProgressBar progress={createProgress({ percentage: 60 })} />,
    );
    const progressFill = container.querySelector('.progress-bar-fill');
    expect(progressFill).toHaveStyle({ width: '60%' });
  });

  // Tests for CSS transitions (Requirements 5.1)
  describe('CSS Transitions', () => {
    it('should apply default transition duration of 300ms', () => {
      const { container } = render(
        <ProgressBar progress={createProgress({ percentage: 50 })} />,
      );
      const progressFill = container.querySelector('.progress-bar-fill');
      expect(progressFill).toHaveStyle({ transitionDuration: '300ms' });
    });

    it('should apply custom animation duration when provided', () => {
      const { container } = render(
        <ProgressBar 
          progress={createProgress({ percentage: 50 })} 
          animationDuration={500}
        />,
      );
      const progressFill = container.querySelector('.progress-bar-fill');
      expect(progressFill).toHaveStyle({ transitionDuration: '500ms' });
    });
  });

  // Tests for stale indicator (Requirements 5.3)
  describe('Stale Indicator', () => {
    it('should show stale indicator when isStale is true and processing', () => {
      render(
        <ProgressBar 
          progress={createProgress({ status: UploadStatus.PROCESSING })} 
          isStale={true}
        />,
      );
      expect(screen.getByText('Syncing...')).toBeInTheDocument();
    });

    it('should not show stale indicator when isStale is false', () => {
      render(
        <ProgressBar 
          progress={createProgress({ status: UploadStatus.PROCESSING })} 
          isStale={false}
        />,
      );
      expect(screen.queryByText('Syncing...')).not.toBeInTheDocument();
    });

    it('should not show stale indicator when completed even if isStale is true', () => {
      render(
        <ProgressBar 
          progress={createProgress({ 
            status: UploadStatus.COMPLETED, 
            percentage: 100 
          })} 
          isStale={true}
        />,
      );
      expect(screen.queryByText('Syncing...')).not.toBeInTheDocument();
    });

    it('should contain stale-dot element when stale', () => {
      const { container } = render(
        <ProgressBar 
          progress={createProgress({ status: UploadStatus.PROCESSING })} 
          isStale={true}
        />,
      );
      expect(container.querySelector('.stale-dot')).toBeInTheDocument();
    });
  });

  // Tests for completion animation (Requirements 5.4)
  describe('Completion Animation', () => {
    it('should apply completion-animation class when completed at 100%', () => {
      const { container } = render(
        <ProgressBar 
          progress={createProgress({ 
            status: UploadStatus.COMPLETED, 
            percentage: 100,
            processedRows: 1000,
          })} 
        />,
      );
      const progressFill = container.querySelector('.progress-bar-fill');
      expect(progressFill).toHaveClass('completion-animation');
    });

    it('should not apply completion-animation class when processing', () => {
      const { container } = render(
        <ProgressBar 
          progress={createProgress({ 
            status: UploadStatus.PROCESSING, 
            percentage: 50,
          })} 
        />,
      );
      const progressFill = container.querySelector('.progress-bar-fill');
      expect(progressFill).not.toHaveClass('completion-animation');
    });

    it('should apply completion-animation class to progress fill when completed', () => {
      const { container } = render(
        <ProgressBar 
          progress={createProgress({ 
            status: UploadStatus.COMPLETED, 
            percentage: 100,
            processedRows: 1000,
          })} 
        />,
      );
      const progressFill = container.querySelector('.progress-bar-fill');
      expect(progressFill).toHaveClass('completion-animation');
    });

    it('should not apply completion classes when COMPLETED but percentage < 100', () => {
      const { container } = render(
        <ProgressBar 
          progress={createProgress({ 
            status: UploadStatus.COMPLETED, 
            percentage: 95,
          })} 
        />,
      );
      const progressFill = container.querySelector('.progress-bar-fill');
      expect(progressFill).not.toHaveClass('completion-animation');
    });
  });
});
