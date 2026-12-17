/**
 * scripts/serve-sdk-test.mjs
 * Lightweight local static test server resolving root workspace + public/ assets cleanly.
 */
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const publicRoot = path.join(root, 'public')
const port = Number(process.argv[2] || 4176)

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.wasm': 'application/wasm',
    '.glb': 'model/gltf-binary',
    '.gltf': 'model/gltf+json',
    '.3dm': 'application/octet-stream',
    '.hdr': 'application/octet-stream',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
}

const server = http.createServer((req, res) => {
    const cleanUrl = (req.url || '/').split('?')[0]
    const rel = cleanUrl === '/' ? 'examples/viewer-local-test.html' : cleanUrl.replace(/^\/+/, '')

    let filePath = path.resolve(root, rel)
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.resolve(publicRoot, rel)
    }
    if ((!filePath.startsWith(root) && !filePath.startsWith(publicRoot)) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404, { 'Content-Type': 'text/plain' })
        res.end('Not found')
        return
    }
    const ext = path.extname(filePath).toLowerCase()
    res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
    })
    fs.createReadStream(filePath).pipe(res)
})

server.listen(port, '127.0.0.1', () => {
    console.log(`[aurum-sdk-test-server] Listening cleanly at http://127.0.0.1:${port}/examples/viewer-local-test.html`)
})
