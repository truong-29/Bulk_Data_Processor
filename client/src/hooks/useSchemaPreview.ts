import { useState, useCallback } from 'react';
import {
  PreviewResponse,
  ColumnDefinition,
  SchemaMatch,
  ImportOptions,
  Dataset,
} from '../types/schema.types';
import { datasetApi, ApiError } from '../services/api';

/**
 * useSchemaPreview hook
 * @description Handle preview API call và state management cho schema detection
 * Requirements: 1.1, 1.3, 3.1
 */

export interface SchemaPreviewState {
  /** File đang được preview */
  file: File | null;
  /** Đang loading preview */
  isLoading: boolean;
  /** Error message nếu có */
  error: string | null;
  /** Headers từ file */
  headers: string[];
  /** Sample data rows */
  sampleData: Record<string, unknown>[];
  /** Schema được suggest từ type detection */
  suggestedSchema: ColumnDefinition[];
  /** Các schema matching với file */
  matchingSchemas: SchemaMatch[];
  /** Schema đã được user configure */
  configuredSchema: ColumnDefinition[];
  /** Import đang được thực hiện */
  isImporting: boolean;
  /** Dataset đã được tạo */
  createdDataset: Dataset | null;
}

export interface UseSchemaPreviewReturn extends SchemaPreviewState {
  /** Upload file và lấy preview */
  uploadForPreview: (file: File) => Promise<void>;
  /** Update configured schema */
  updateSchema: (schema: ColumnDefinition[]) => void;
  /** Import data với options - returns sessionId for WebSocket tracking */
  importData: (options: ImportOptions) => Promise<{ sessionId: string }>;
  /** Reset state */
  reset: () => void;
  /** Clear error */
  clearError: () => void;
}

const initialState: SchemaPreviewState = {
  file: null,
  isLoading: false,
  error: null,
  headers: [],
  sampleData: [],
  suggestedSchema: [],
  matchingSchemas: [],
  configuredSchema: [],
  isImporting: false,
  createdDataset: null,
};

/**
 * Hook để handle schema preview và import flow
 * Requirements: 1.1, 1.3, 3.1
 */
export function useSchemaPreview(): UseSchemaPreviewReturn {
  const [state, setState] = useState<SchemaPreviewState>(initialState);

  /**
   * Upload file để lấy preview
   * Requirements: 1.1, 1.3
   */
  const uploadForPreview = useCallback(async (file: File) => {
    setState((prev) => ({
      ...prev,
      file,
      isLoading: true,
      error: null,
      headers: [],
      sampleData: [],
      suggestedSchema: [],
      matchingSchemas: [],
      configuredSchema: [],
      createdDataset: null,
    }));

    try {
      const response: PreviewResponse = await datasetApi.preview(file);

      const { headers, sampleData, suggestedSchema, matchingSchemas } = response;

      setState((prev) => ({
        ...prev,
        isLoading: false,
        headers,
        sampleData,
        suggestedSchema,
        matchingSchemas,
        // Initialize configured schema với suggested schema
        configuredSchema: suggestedSchema,
      }));
    } catch (err) {
      let errorMessage = 'Failed to preview file. Please try again.';

      if (err instanceof ApiError) {
        errorMessage = err.message;
      } else if (err instanceof Error) {
        errorMessage = err.message;
      }

      setState((prev) => ({
        ...prev,
        isLoading: false,
        error: errorMessage,
      }));

      throw new Error(errorMessage);
    }
  }, []);

  /**
   * Update configured schema
   * Requirements: 2.1
   */
  const updateSchema = useCallback((schema: ColumnDefinition[]) => {
    setState((prev) => ({
      ...prev,
      configuredSchema: schema,
    }));
  }, []);

  /**
   * Import data với options - returns sessionId for WebSocket tracking
   * Requirements: 10.2, 10.3
   */
  const importData = useCallback(
    async (options: ImportOptions): Promise<{ sessionId: string }> => {
      if (!state.file) {
        throw new Error('No file selected for import');
      }

      setState((prev) => ({
        ...prev,
        isImporting: true,
        error: null,
      }));

      try {
        let result: { sessionId: string };

        if (options.mode === 'append' && options.targetDatasetId) {
          // Append to existing dataset
          result = await datasetApi.append(options.targetDatasetId, state.file);
        } else {
          // Create new dataset
          result = await datasetApi.create(state.file, options);
        }

        // Note: isImporting stays true until WebSocket reports completion
        return result;
      } catch (err) {
        let errorMessage = 'Failed to import data. Please try again.';

        if (err instanceof ApiError) {
          errorMessage = err.message;
        } else if (err instanceof Error) {
          errorMessage = err.message;
        }

        setState((prev) => ({
          ...prev,
          isImporting: false,
          error: errorMessage,
        }));

        throw new Error(errorMessage);
      }
    },
    [state.file],
  );

  /**
   * Reset state về initial
   */
  const reset = useCallback(() => {
    setState(initialState);
  }, []);

  /**
   * Clear error
   */
  const clearError = useCallback(() => {
    setState((prev) => ({
      ...prev,
      error: null,
    }));
  }, []);

  return {
    ...state,
    uploadForPreview,
    updateSchema,
    importData,
    reset,
    clearError,
  };
}

export default useSchemaPreview;
