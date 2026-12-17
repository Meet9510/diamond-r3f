/**
 * scripts/build-viewer-sdk.mjs
 * Builds clean, natural, unencrypted Aurum Viewer SDK distributions:
 * - packages/aurum-viewer/dist/aurum-viewer.iife.js
 * - packages/aurum-viewer/dist/aurum-viewer.mjs
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const sdkDir = path.join(rootDir, 'packages', 'aurum-viewer')

async function run() {
    await build({
        root: rootDir,
        publicDir: false,
        configFile: false,
        logLevel: 'info',
        resolve: {
            alias: {
                '@aurum/render-core': path.join(rootDir, 'packages/aurum-render-core/dist/aurum-render-core.mjs'),
            },
        },
        build: {
            outDir: path.join(sdkDir, 'dist'),
            emptyOutDir: true,
            sourcemap: false,
            minify: 'esbuild',
            assetsInlineLimit: 131072,
            lib: {
                entry: path.join(sdkDir, 'src/aurumViewer.js'),
                name: 'aurumViewer',
                formats: ['iife', 'es'],
                fileName: (fmt) => (fmt === 'iife' ? 'aurum-viewer.iife.js' : 'aurum-viewer.mjs'),
            },
            rollupOptions: {
                output: {
                    inlineDynamicImports: true,
                },
            },
            chunkSizeWarningLimit: 6000,
        },
    })
    console.log('[build-viewer-sdk] Natural Aurum Viewer SDK built cleanly -> packages/aurum-viewer/dist/')
}

run().catch((err) => {
    console.error('[build-viewer-sdk] Failed:', err)
    process.exit(1)
})
