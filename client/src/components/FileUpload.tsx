import { useState, useRef, DragEvent, ChangeEvent } from 'react';
import axios from 'axios';
import { UploadResponse } from '../types';
import './FileUpload.css';

interface FileUploadProps {
  onUploadStart: (sessionId: string) => void;
  disabled?: boolean;
}

const ALLOWED_EXTENSIONS = ['.csv', '.xlsx', '.xls'];

export function validateFileType(filename: string): boolean {
  const ext = filename.toLowerCase().slice(filename.lastIndexOf('.'));
  return ALLOWED_EXTENSIONS.includes(ext);
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function FileUpload({ onUploadStart, disabled = false }: FileUploadProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isDisabled = disabled || isUploading;

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDisabled) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    
    if (isDisabled) return;
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleFile(files[0]);
    }
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    if (isDisabled) return;
    
    const files = e.target.files;
    if (files && files.length > 0) {
      handleFile(files[0]);
    }
    
    // Reset input value to allow selecting the same file again
    e.target.value = '';
  };

  const handleFile = async (file: File) => {
    if (isDisabled) return;
    
    setError(null);
    setSelectedFile(file);

    if (!validateFileType(file.name)) {
      setError('Invalid file type. Only CSV and Excel files are accepted.');
      setSelectedFile(null);
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await axios.post<UploadResponse>('http://localhost:3000/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            setUploadProgress(progress);
          }
        },
      });

      onUploadStart(response.data.sessionId);
    } catch (err) {
      setError('Upload failed. Please try again.');
      setSelectedFile(null);
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const handleClick = () => {
    if (!isDisabled) {
      fileInputRef.current?.click();
    }
  };

  const getFileIcon = (filename: string) => {
    const ext = filename.toLowerCase();
    if (ext.endsWith('.csv')) return <i className="fas fa-file-csv"></i>;
    if (ext.endsWith('.xlsx') || ext.endsWith('.xls')) return <i className="fas fa-file-excel"></i>;
    return <i className="fas fa-file"></i>;
  };

  return (
    <div className="file-upload-container">
      <div
        className={`file-upload-dropzone ${isDragging ? 'dragging' : ''} ${isUploading ? 'uploading' : ''} ${disabled ? 'disabled' : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={handleClick}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.xlsx,.xls"
          onChange={handleFileSelect}
          className="file-input"
          disabled={isDisabled}
        />
        
        {isUploading ? (
          <div className="upload-progress-section">
            <div className="upload-spinner"></div>
            <p className="upload-status-text">Uploading...</p>
            <div className="upload-progress-bar">
              <div 
                className="upload-progress-fill" 
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <p className="upload-progress-text">{uploadProgress}%</p>
          </div>
        ) : disabled ? (
          <div className="disabled-section">
            <span className="disabled-icon"><i className="fas fa-hourglass-half"></i></span>
            <p className="disabled-title">Import in progress</p>
            <p className="disabled-subtitle">Please wait for the current import to complete</p>
          </div>
        ) : (
          <>
            <div className="upload-icon-wrapper">
              <span className="upload-icon"><i className="fas fa-cloud-upload-alt"></i></span>
            </div>
            <p className="upload-title">Drag and drop file here</p>
            <p className="upload-subtitle">or click to select file</p>
            <div className="file-types-badges">
              <span className="file-badge csv">CSV</span>
              <span className="file-badge excel">XLSX</span>
              <span className="file-badge excel">XLS</span>
            </div>
          </>
        )}
      </div>

      {selectedFile && !error && (
        <div className={`selected-file-info ${isUploading ? 'uploading' : ''} ${disabled ? 'processing' : ''}`}>
          <span className="file-icon">{getFileIcon(selectedFile.name)}</span>
          <div className="file-details">
            <span className="file-name">{selectedFile.name}</span>
            <span className="file-size">{formatFileSize(selectedFile.size)}</span>
          </div>
          {isUploading ? (
            <span className="file-status uploading"><i className="fas fa-spinner fa-spin"></i></span>
          ) : disabled ? (
            <span className="file-status processing"><i className="fas fa-cog fa-spin"></i></span>
          ) : (
            <span className="file-check"><i className="fas fa-check"></i></span>
          )}
        </div>
      )}

      {error && (
        <div className="upload-error">
          <span className="error-icon"><i className="fas fa-exclamation-triangle"></i></span>
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

export default FileUpload;
