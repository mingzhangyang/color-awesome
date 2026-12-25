import js from '@eslint/js'
import globals from 'globals'

export default [
  {
    ignores: ['dist/', 'coverage/', '.wrangler/', 'playwright-report/', 'test-results/']
  },
  js.configs.recommended,
  {
    rules: {
      indent: ['error', 2, { SwitchCase: 1 }],
      'linebreak-style': ['error', 'unix'],
      quotes: ['error', 'single'],
      semi: ['error', 'never'],
      'no-unused-vars': 'warn',
      'no-console': ['warn', { allow: ['warn', 'error'] }]
    }
  },
  {
    files: ['src/**'],
    languageOptions: { globals: globals.browser }
  },
  {
    files: ['worker/**'],
    languageOptions: { globals: globals.serviceworker }
  },
  {
    files: ['scripts/**', '*.config.{js,mjs}'],
    languageOptions: { globals: globals.node },
    rules: { 'no-console': 'off' }
  },
  {
    // Tests run in Node but also describe code that runs in the page
    files: ['tests/**'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } }
  }
]
