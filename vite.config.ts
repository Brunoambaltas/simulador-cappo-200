/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `vite build` → dist/ (site estático + PWA)
// `vite build --mode single` → dist-single/simulador-cappo-200.html (arquivo único)
export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    base: './',
    plugins: [react(), ...(single ? [viteSingleFile({ removeViteModuleLoader: true })] : [])],
    define: { __SINGLE__: JSON.stringify(single) },
    publicDir: single ? false : 'public',
    build: single
      ? {
          outDir: 'dist-single',
          emptyOutDir: true,
          rollupOptions: { input: 'simulador-cappo-200.html' },
        }
      : { outDir: 'dist', emptyOutDir: true },
    test: { include: ['src/**/*.test.ts'], environment: 'node' },
  };
});
