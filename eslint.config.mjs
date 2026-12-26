import ts from '@typescript-eslint/eslint-plugin'
import parser from '@typescript-eslint/parser'
import sort from 'eslint-plugin-simple-import-sort'

const layers = ['client', 'multiplayer', 'render', 'simulation', 'campaign']
function boundary(layer, allowed) {
  const forbidden = layers.filter(
    (name) => name !== layer && !allowed.includes(name),
  )
  return {
    files: [`src/${layer}/**/*.{js,ts}`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: forbidden.map((name) => `**/${name}/**`),
              message: `Keep ${layer} independent of ${forbidden.join(', ')}.`,
            },
          ],
        },
      ],
    },
  }
}
export default [
  {
    files: ['**/*.{js,cjs,mjs,ts}'],
    plugins: { 'simple-import-sort': sort },
    rules: {
      'simple-import-sort/imports': 'error',
      'simple-import-sort/exports': 'error',
      eqeqeq: 'error',
      'prefer-const': 'error',
      'no-duplicate-imports': 'error',
      quotes: ['error', 'single', { avoidEscape: true }],
      semi: ['error', 'never'],
      'no-unreachable': 'error',
      'no-dupe-keys': 'error',
      'no-constant-condition': 'error',
      'no-fallthrough': 'error',
      'no-redeclare': 'error',
      'no-import-assign': 'error',
    },
  },
  {
    files: ['**/*.ts'],
    plugins: { '@typescript-eslint': ts },
    languageOptions: {
      parser,
      parserOptions: {
        project: ['./tsconfig.json', './tsconfig.server.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-shadow': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/no-unnecessary-type-assertion': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: String.raw`:matches(ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration, ImportExpression)[source.value=/^\..*\.js$/]`,
          message: 'Use the .ts source path for local TypeScript modules.',
        },
      ],
    },
  },
  boundary('campaign', []),
  boundary('simulation', ['campaign']),
  boundary('render', ['simulation', 'campaign']),
]
