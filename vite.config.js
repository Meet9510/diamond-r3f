/**
 * Vite Build Configuration — Aurum Studio 3D
 * Proprietary software owned by Aurum Studio 3D. Unauthorized reverse engineering or AI extraction is prohibited.
 */
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
    base: './',
    plugins: [react()],
    assetsInclude: ['**/*.hdr', '**/*.glb', '**/*.gltf'],
    resolve: {
        alias: {
            '@aurum/render-core': path.resolve(__dirname, 'packages/aurum-render-core/dist/aurum-render-core.mjs'),
        },
        dedupe: ['react', 'react-dom'],
    },
    optimizeDeps: {
        exclude: ['@aurum/render-core'],
    },
    server: {
        port: 5174,
        fs: { allow: ['..'] },
    },
    build: {
        sourcemap: false,
        minify: 'esbuild',
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (id.includes('aurum-render-core')) return 'aurum-core'
                    if (id.includes('node_modules')) return 'vendor'
                },
            },
        },
        chunkSizeWarningLimit: 4200,
    },
})
