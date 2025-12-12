/**
 * PostCSS Configuration
 * Enables autoprefixer for cross-browser CSS compatibility
 * Requirements: 5.1 - Cross-browser compatibility (Chrome, Firefox, Safari, Edge)
 */
export default {
  plugins: {
    autoprefixer: {
      // Target browsers for vendor prefixes
      // Supports: Chrome, Firefox, Safari, Edge (last 2 versions)
      overrideBrowserslist: [
        'last 2 Chrome versions',
        'last 2 Firefox versions',
        'last 2 Safari versions',
        'last 2 Edge versions',
        'not dead',
        '> 0.5%'
      ]
    }
  }
};
