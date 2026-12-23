import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    // Nijedan inline skript ni stil: CSP bez 'unsafe-inline'.
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
  },
  server: {
    proxy: { '/api': 'http://localhost:8788' },
  },
  test: {
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    // API testovi rade nad pravim (lokalnim) D1; demo podaci se prave jednom pre svih testova.
    globalSetup: ['tests/api/priprema.ts'],
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
