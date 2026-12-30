import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  build: {
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: false,
    sourcemap: false,
    lib: {
      entry: resolve(__dirname, 'src/content/contentScript.ts'),
      name: 'NotasSenecaContentScript',
      formats: ['iife'],
      fileName: () => 'content/contentScript.js',
    },
  },
});
