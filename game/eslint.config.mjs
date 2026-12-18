// ESLint covers only the TypeGPU shader sources in gpu/. Biome lints everything else.
// typescript-eslint does not support TypeScript 7, so those sources stay free of type syntax
// and ESLint's default parser reads them. tsc type-checks all of gpu/ via tsconfig.tools.json.
import typegpu from 'eslint-plugin-typegpu'

export default [
  {
    files: ['gpu/**/*.ts'],
    ignores: ['gpu/generate.ts', 'gpu/fresh.ts', 'gpu/layout.ts', 'gpu/preload.ts'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    plugins: { typegpu },
    rules: typegpu.configs.recommended.rules,
  },
]
