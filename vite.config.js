import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import fs from 'node:fs';

function optionalResearchCatalogPlugin() {
  const catalogRoot = path.resolve(__dirname, '_research/collected-assets/ijewel-catalog');
  if (!fs.existsSync(catalogRoot)) return { name: 'noop-research-catalog' };

  const mimeTypes = {
    '.json': 'application/json',
    '.vjson': 'application/json',
    '.dmat': 'application/json',
    '.pmat': 'application/json',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.glb': 'model/gltf-binary',
    '.gltf': 'model/gltf+json',
    '.exr': 'application/octet-stream',
    '.hdr': 'application/octet-stream',
  };

  return {
    name: 'optional-local-catalog',
    configureServer(server) {
      server.middlewares.use('/catalog', (req, res, next) => {
        const cleanUrl = (req.url || '/').split('?')[0];
        const filePath = path.join(catalogRoot, decodeURIComponent(cleanUrl));
        if (!filePath.startsWith(catalogRoot) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          return next();
        }
        const ext = path.extname(filePath).toLowerCase();
        res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        fs.createReadStream(filePath).pipe(res);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), optionalResearchCatalogPlugin()],
  server: {
    port: 5180,
  },
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        sandbox: path.resolve(__dirname, 'sandbox.html'),
      },
      output: {
        manualChunks: {
          'three-core': ['three'],
          'react-vendor': ['react', 'react-dom'],
        },
      },
    },
  },
  optimizeDeps: {
    include: ['three'],
  },
});
