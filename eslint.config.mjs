import tseslint from 'typescript-eslint';

export default [
  {
    files: ['frontend/**/*.ts', 'tests/**/*.mts', 'tools/**/*.mts'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        project: ['./tsconfig.json', './tsconfig.host.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {'@typescript-eslint': tseslint.plugin},
    rules: {
      'no-debugger': 'error',
      'no-duplicate-imports': ['error', {allowSeparateTypeImports: true}],
      'no-fallthrough': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/no-unnecessary-type-assertion': 'error',
    },
  },
  {
    files: ['tests/**/*.mts'],
    rules: {
      '@typescript-eslint/no-floating-promises': [
        'error',
        {
          allowForKnownSafeCalls: [
            {from: 'package', package: '@types/node', name: 'test'},
          ],
        },
      ],
    },
  },
];
