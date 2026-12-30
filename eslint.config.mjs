import tseslint from 'typescript-eslint';
import stylistic from '@stylistic/eslint-plugin';

export default tseslint.config(
  ...tseslint.configs.recommended,
  stylistic.configs.customize({
    indent: 2,
    quotes: 'single',
    semi: true,
    commaDangle: 'always-multiline',
  }),
  {
    // WXT The product catalogue is dist/ (wxt.config.ts of outDir);
    // And `*.mjs` Only match root levels (e. g.) eslint.config.mjs Self), scripts/*.mjs  Still will be  lint.
    ignores: ['node_modules/', 'dist/', '.output/', '.wxt/', 'coverage/', '*.mjs'],
  },
);
