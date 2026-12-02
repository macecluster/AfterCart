import tseslint from 'typescript-eslint'
export default [{ ignores: ['**/dist/**', '**/node_modules/**', 'artifacts/**'] }, ...tseslint.configs.recommended]
