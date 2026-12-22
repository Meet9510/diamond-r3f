/**
 * scripts/build-sdk.mjs
 * Builds hardened pure-Three.js Aurum Studio 3D SDK v3.0 distributions:
 *  - Closed Shadow DOM + WeakMap scene isolation + Frozen Viewer class/prototype
 *  - Full esbuild legal-comment stripping, identifier minification & property mangling
 *  - Outputs IIFE (`aurumViewer`), ESM (`aurum-sdk.mjs`), `.d.ts`, and SHA-384 SRI manifest
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const sdkDir = path.join(rootDir, 'packages', 'aurum-sdk')
const distDir = path.join(sdkDir, 'dist')
const publicSdkDir = path.join(rootDir, 'public', 'sdk')
const manifestPresetPath = path.join(rootDir, 'src', 'frontend', 'presets', 'sdkManifest.json')

function computeFileStats(filePath) {
    const buf = fs.readFileSync(filePath)
    const sha384 = crypto.createHash('sha384').update(buf).digest('base64')
    return {
        bytes: buf.length,
        kb: Number((buf.length / 1024).toFixed(1)),
        sri: `sha384-${sha384}`,
    }
}

async function run() {
    await build({
        root: rootDir,
        publicDir: false,
        configFile: false,
        logLevel: 'info',
        define: {
            __AURUM_VAULT_ENABLED__: true,
        },
        esbuild: {
            legalComments: 'none',
            drop: ['debugger'],
            minifyIdentifiers: true,
            minifySyntax: true,
            minifyWhitespace: true,
        },
        build: {
            outDir: distDir,
            emptyOutDir: true,
            sourcemap: false,
            minify: 'esbuild',
            assetsInlineLimit: 131072,
            lib: {
                entry: path.join(sdkDir, 'src', 'AurumSDK.js'),
                name: 'aurumViewer',
                formats: ['iife', 'es'],
                fileName: (fmt) => (fmt === 'iife' ? 'aurum-sdk.iife.js' : 'aurum-sdk.mjs'),
            },
            rollupOptions: {
                output: {
                    inlineDynamicImports: true,
                },
            },
            chunkSizeWarningLimit: 6000,
        },
    })

    fs.mkdirSync(publicSdkDir, { recursive: true })
    const iifeSrc = path.join(distDir, 'aurum-sdk.iife.js')
    const esmSrc = path.join(distDir, 'aurum-sdk.mjs')
    const dtsSrc = path.join(sdkDir, 'types', 'index.d.ts')

    fs.copyFileSync(iifeSrc, path.join(publicSdkDir, 'aurum-sdk.iife.js'))
    fs.copyFileSync(esmSrc, path.join(publicSdkDir, 'aurum-sdk.mjs'))
    fs.copyFileSync(dtsSrc, path.join(publicSdkDir, 'aurum-sdk.d.ts'))

    const iifeStats = computeFileStats(path.join(publicSdkDir, 'aurum-sdk.iife.js'))
    const esmStats = computeFileStats(path.join(publicSdkDir, 'aurum-sdk.mjs'))

    const manifest = {
        name: 'aurum-viewer-sdk',
        version: '3.0.0',
        builtAt: new Date().toISOString().slice(0, 10),
        files: {
            iife: { path: '/sdk/aurum-sdk.iife.js', ...iifeStats },
            esm: { path: '/sdk/aurum-sdk.mjs', ...esmStats },
            types: { path: '/sdk/aurum-sdk.d.ts' },
        },
    }

    fs.writeFileSync(path.join(publicSdkDir, 'aurum-sdk.manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
    fs.writeFileSync(manifestPresetPath, JSON.stringify(manifest, null, 2) + '\n')

    console.log('[build-sdk] Built Aurum Viewer SDK v3.0.0:', {
        iifeKB: iifeStats.kb,
        esmKB: esmStats.kb,
        sri: iifeStats.sri,
    })
}

run().catch((err) => {
    console.error('[build-sdk] Failed:', err)
    process.exit(1)
})
