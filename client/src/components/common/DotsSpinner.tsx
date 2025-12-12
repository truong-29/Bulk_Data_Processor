/**
 * DotsSpinner Component
 * @description Animated dots spinner for loading states
 */
import React from 'react';
import './DotsSpinner.css';

export interface DotsSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const DotsSpinner: React.FC<DotsSpinnerProps> = ({ size = 'md', className = '' }) => {
  return (
    <div className={`dots-spinner dots-spinner--${size} ${className}`}>
      <div className="dot"></div>
      <div className="dot"></div>
      <div className="dot"></div>
      <div className="dot"></div>
      <div className="dot"></div>
      <div className="dot"></div>
      <div className="dot"></div>
      <div className="dot"></div>
    </div>
  );
};

export default DotsSpinner;
