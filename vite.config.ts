/// <reference types="vitest" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readFileSync } from 'node:fs';

/** Endereço publicado (GitHub Pages) de onde o APK busca a versão mais nova. */
const { remoteUrl } = JSON.parse(readFileSync('update.config.json', 'utf8')) as { remoteUrl: string };
const REMOTE = remoteUrl && !remoteUrl.endsWith('/') ? `${remoteUrl}/` : remoteUrl;
const BUILD = new Date().toISOString().slice(0, 16).replace('T', ' ');

/** Gera dist/version.json, consultado pelo APK para saber se o site está no ar. */
const versionFile = (): Plugin => ({
  name: 'version-json',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD }) });
  },
});

// `vite build` → dist/ (site estático + PWA)
// `vite build --mode single` → dist-single/simulador-cappo-200.html (arquivo único)
export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    base: './',
    plugins: [react(), ...(single ? [viteSingleFile({ removeViteModuleLoader: true })] : [versionFile()])],
    define: {
      __SINGLE__: JSON.stringify(single),
      __REMOTE_URL__: JSON.stringify(REMOTE),
      __BUILD__: JSON.stringify(BUILD),
    },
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
