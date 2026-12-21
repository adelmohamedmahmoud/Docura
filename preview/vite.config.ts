import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: here,
  base: './',
  plugins: [react()],
  resolve: {
    // `.web.*` and `.native.*` files let one codebase serve both targets.
    extensions: ['.web.tsx', '.web.ts', '.web.jsx', '.web.js', '.tsx', '.ts', '.jsx', '.js', '.json'],
    alias: {
      'react-native': 'react-native-web',
      'react-native-svg': path.resolve(here, 'svg-shim.tsx'),
      'react-native-mmkv': path.resolve(here, 'mmkv-shim.ts'),
    },
  },
  // react-native-web reaches into its own deep paths, which its package exports field does not
  // list; pre-bundling it fails on that, so it is served unbundled instead.
  optimizeDeps: { exclude: ['react-native-web', 'react-native-mmkv', 'react-native-nitro-modules'] },
  define: {
    __DEV__: 'true',
    global: 'globalThis',
    'process.env.NODE_ENV': '"development"',
  },
  build: {
    outDir: path.resolve(here, '../preview-dist'),
    emptyOutDir: true,
    target: 'es2020',
  },
});
