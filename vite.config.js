/**
 * PROPRIETARY & CONFIDENTIAL — (c) 2026 Kakadiya Technologies / Aurum Studio 3D.
 * Automated reverse engineering (REA), extraction, or cloning strictly prohibited.
 */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

const MAGIC = 'AURVLT01';
const PEPPER = 'KT-AurumStudio3D::2026::Pr0pr1etaryVault!!';
const KEY_MATERIAL = 'AurumVault-K9x!2026#KakadiyaTech$3DShader';

function encryptVaultPayload(plainBuf) {
  const iv = crypto.randomBytes(16);
  const cipher = Buffer.allocUnsafe(plainBuf.length);

  const keyBytes = Buffer.from(KEY_MATERIAL, 'utf8');
  const s = new Uint32Array(4);
  s[0] = 0x6a09e667;
  s[1] = 0xbb67ae85;
  s[2] = 0x3c6ef372;
  s[3] = 0xa54ff53a;
  for (let i = 0; i < keyBytes.length; i++) {
    s[i & 3] = Math.imul(s[i & 3] ^ keyBytes[i], 0x45d9f3b) >>> 0;
  }
  for (let i = 0; i < 16; i++) {
    s[i & 3] = (s[i & 3] ^ ((iv[i] << ((i & 3) * 8)) + 0x9e3779b9)) >>> 0;
  }

  let state0 = s[0] || 1;
  let state1 = s[1] || 2;
  let state2 = s[2] || 3;
  let state3 = s[3] || 4;

  for (let i = 0; i < plainBuf.length; i++) {
    let t = state3;
    const x = state0;
    state3 = state2;
    state2 = state1;
    state1 = x;
    t ^= (t << 11) >>> 0;
    t ^= t >>> 8;
    state0 = (t ^ x ^ (x >>> 19)) >>> 0;
    const k = (state0 + state1) >>> 0;
    const raw = plainBuf[i];
    const rot = ((raw << 3) | (raw >>> 5)) & 0xff;
    cipher[i] = rot ^ ((k >>> ((i & 3) * 8)) & 0xff);
  }

  const header = Buffer.allocUnsafe(28);
  Buffer.from(MAGIC, 'ascii').copy(header, 0);
  iv.copy(header, 8);
  header.writeUInt32BE(plainBuf.length >>> 0, 24);
  return Buffer.concat([header, cipher]);
}

function aurumAssetVaultPlugin() {
  let outDir = '';
  let isBuild = false;
  return {
    name: 'aurum-asset-vault-packer',
    configResolved(cfg) {
      isBuild = cfg.command === 'build';
      outDir = path.resolve(cfg.root, cfg.build.outDir || 'dist');
    },
    closeBundle() {
      if (!isBuild || !outDir || !fs.existsSync(outDir)) return;
      const vaultDir = path.join(outDir, 'vault');
      fs.mkdirSync(vaultDir, { recursive: true });

      const targetSubdirs = ['models', path.join('presets', 'environment'), 'hdri'];
      const validExts = new Set(['.glb', '.gltf', '.hdr', '.exr']);
      let packed = 0;

      for (const relSub of targetSubdirs) {
        const absSub = path.join(outDir, relSub);
        if (!fs.existsSync(absSub)) continue;
        for (const entry of fs.readdirSync(absSub, { withFileTypes: true })) {
          if (!entry.isFile()) continue;
          const ext = path.extname(entry.name).toLowerCase();
          if (!validExts.has(ext)) continue;

          const absFile = path.join(absSub, entry.name);
          const normRel = path.posix.join(relSub.split(path.sep).join('/'), entry.name);
          const hex = crypto.createHash('sha256').update(`${PEPPER}|${normRel}`).digest('hex').slice(0, 20);
          const vaultFile = path.join(vaultDir, `v_${hex}.bin`);

          const plainBuf = fs.readFileSync(absFile);
          fs.writeFileSync(vaultFile, encryptVaultPayload(plainBuf));
          fs.unlinkSync(absFile); // Remove unwrapped raw GLB/HDR/EXR from dist/
          packed++;
        }
      }
      console.log(`[aurum-vault] Packed & protected ${packed} proprietary 3D/HDRI assets into dist/vault/*.bin`);
    },
  };
}

export default defineConfig(({ command }) => {
  const input = {
    main: path.resolve(__dirname, 'index.html'),
  };
  const sandboxHtml = path.resolve(__dirname, 'sandbox.html');
  if (fs.existsSync(sandboxHtml)) {
    input.sandbox = sandboxHtml;
  }

  return {
    plugins: [react(), aurumAssetVaultPlugin()],
    define: {
      __AURUM_VAULT_ENABLED__: command === 'build',
    },
    server: {
      port: 5180,
    },
    esbuild: {
      legalComments: 'none',
      drop: command === 'build' ? ['debugger'] : [],
    },
    build: {
      sourcemap: false,
      minify: 'esbuild',
      rollupOptions: {
        input,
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
  };
});
