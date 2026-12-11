import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { validateDeploymentConfig } from './scripts/deployment-config';
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  validateDeploymentConfig(env, { allowLoopback: command === 'serve' });
  return {
    base: env.VITE_APP_BASE || '/',
    plugins: [react()],
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            react: ['react', 'react-dom'],
            data: ['dexie', 'zod'],
            cloud: ['@supabase/supabase-js'],
          },
        },
      },
    },
    test: { include: ['tests/**/*.test.ts'], testTimeout: 30000, hookTimeout: 60000 },
    server: { port: 5173, strictPort: true },
    preview: { port: 4173, strictPort: true },
  };
});
