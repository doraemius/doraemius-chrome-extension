// ESLint flat config. Strict on purpose: the extension is small, plain JavaScript, and maintained by
// humans and agents alike, so every rule here should catch a real class of bug, not style taste.
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/', 'dist/', 'src/content/ai-probe-auto.js', 'coverage/'] },
  js.configs.recommended,
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module' },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
      'no-var': 'error',
      'no-empty': ['error', { allowEmptyCatch: true }],
      'prefer-const': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-implicit-globals': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-shadow': ['error', { builtinGlobals: false }],
      'no-throw-literal': 'error',
      'no-return-assign': ['error', 'except-parens'],
      'no-promise-executor-return': 'off',
      'require-atomic-updates': 'off',
      'no-await-in-loop': 'off',
      'consistent-return': 'off',
      // A promise-returning onMessage listener answers every message (see TESTING.md, bug #1).
      'no-restricted-syntax': ['error', {
        selector: "CallExpression[callee.property.name='addListener'][callee.object.property.name='onMessage'] > :matches(ArrowFunctionExpression, FunctionExpression)[async=true]",
        message: 'onMessage listeners must not be async: a returned promise answers the message. Call an async helper instead.',
      }],
    },
  },
  { files: ['src/**/*.js'], languageOptions: { globals: { ...globals.browser, ...globals.webextensions } } },
  // Page-injected functions are serialized by Chrome: they must not use outer variables or imports.
  { files: ['src/content/**/*.js'], rules: { 'no-restricted-globals': ['error', 'chrome'] } },
  { files: ['test/**', 'scripts/**', 'e2e/**', 'tools/**', 'eslint.config.js'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
];
