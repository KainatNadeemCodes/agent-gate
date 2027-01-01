import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const EXT_DIR = path.join(ROOT, 'extension');
const ICONS_DIR = path.join(EXT_DIR, 'icons');

fs.mkdirSync(ICONS_DIR, { recursive: true });

// 1. Copy standalone zero-dependency runtime.js into extension/
const runtimeSrc = path.join(ROOT, 'public', 'runtime.js');
const runtimeDst = path.join(EXT_DIR, 'runtime.js');
fs.copyFileSync(runtimeSrc, runtimeDst);

// 2. Generate simplified Gatekeeper face PNGs (emerald arch + dark doorway + two crisp white eyes)
// Recognizable even at 16px for browser extension icons and 32px favicon.
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function generateGatekeeperIconPng(size, paddingRatio = 0) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const scale = 1 - paddingRatio * 2;

  // Normalized geometry in [0, 1] space: arch + dark doorway + 2 bright white eyes
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    const rawNy = (y + 0.5) / size;
    const ny = (rawNy - paddingRatio) / scale;

    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      const rawNx = (x + 0.5) / size;
      const nx = (rawNx - paddingRatio) / scale;

      if (nx < 0 || nx > 1 || ny < 0 || ny > 1) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }

      const dx = nx - 0.5;

      // Outer emerald arch (semicircle top centered at y=0.44, r=0.42 + legs down to y=0.90)
      const archCy = 0.44;
      const outerR = 0.42;
      const innerR = 0.26;
      const bottomY = 0.9;

      const distTop = Math.hypot(dx, ny - archCy);
      const inOuter =
        (ny <= archCy && distTop <= outerR) ||
        (ny > archCy && ny <= bottomY && Math.abs(dx) <= outerR);
      const inInner =
        (ny <= archCy && distTop <= innerR) ||
        (ny > archCy && ny <= bottomY && Math.abs(dx) <= innerR);

      if (!inOuter) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }

      if (inInner) {
        // Two bright white eyes inside the dark doorway (tall pills at 16px, smiling arches at >=32px)
        const eyeY = 0.56;
        const leftEyeX = 0.395;
        const rightEyeX = 0.605;
        let isEye = false;

        if (size <= 16) {
          // Crisp high-contrast dot/oval eyes for 16px legibility
          const dl = Math.hypot((nx - leftEyeX) / 0.065, (ny - eyeY) / 0.09);
          const dr = Math.hypot((nx - rightEyeX) / 0.065, (ny - eyeY) / 0.09);
          isEye = dl <= 1.0 || dr <= 1.0;
        } else {
          // Calm smiling eye arcs
          const rEye = 0.062;
          const thick = 0.026;
          for (const ex of [leftEyeX, rightEyeX]) {
            const dEye = Math.hypot(nx - ex, ny - (eyeY + 0.02));
            if (ny <= eyeY + 0.025 && Math.abs(dEye - rEye) <= thick) {
              isEye = true;
            }
          }
        }

        if (isEye) {
          raw[idx] = 255;
          raw[idx + 1] = 255;
          raw[idx + 2] = 255;
          raw[idx + 3] = 255;
        } else {
          // Deep obsidian doorway (#0C0F14)
          raw[idx] = 12;
          raw[idx + 1] = 15;
          raw[idx + 2] = 20;
          raw[idx + 3] = 255;
        }
      } else {
        // Subtle 3D highlight on top-left of emerald arch (#10B981 -> #34D399)
        const shade = Math.max(0, Math.min(1, 0.5 - (nx - 0.5) * 0.4 - (ny - 0.3) * 0.4));
        raw[idx] = Math.round(14 + shade * 18);
        raw[idx + 1] = Math.round(168 + shade * 38);
        raw[idx + 2] = Math.round(116 + shade * 24);
        raw[idx + 3] = 255;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// 16px and 48px fill the frame for toolbar sharpness; 128px adds ~16px transparent padding (12.5%) per Chrome Web Store icon guidelines.
fs.writeFileSync(path.join(ICONS_DIR, 'icon16.png'), generateGatekeeperIconPng(16, 0));
fs.writeFileSync(path.join(ICONS_DIR, 'icon48.png'), generateGatekeeperIconPng(48, 0.04));
fs.writeFileSync(path.join(ICONS_DIR, 'icon128.png'), generateGatekeeperIconPng(128, 16 / 128));
// Also generate simplified 32px favicon PNG
fs.writeFileSync(path.join(ROOT, 'public', 'favicon.png'), generateGatekeeperIconPng(32, 0.02));

// 3. Pure-Node standard ZIP archive builder -> public/agentgate-extension.zip
function collectFiles(dir, base = '') {
  const entries = [];
  for (const name of fs.readdirSync(dir)) {
    if (name === '.DS_Store' || name.startsWith('.') || name.endsWith('.map')) continue;
    const full = path.join(dir, name);
    const rel = base ? `${base}/${name}` : name;
    if (fs.statSync(full).isDirectory()) {
      entries.push(...collectFiles(full, rel));
    } else {
      entries.push({ rel, data: fs.readFileSync(full) });
    }
  }
  return entries;
}

function createZip(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.rel, 'utf-8');
    const compressed = zlib.deflateRawSync(file.data);
    const crc = crc32(file.data);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(file.data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(file.data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

const files = collectFiles(EXT_DIR);
const zipBuf = createZip(files);
const zipOut = path.join(ROOT, 'public', 'agentgate-extension.zip');
fs.writeFileSync(zipOut, zipBuf);

console.log(
  `Built Manifest V3 extension (${files.length} files, Gatekeeper icons + 32px favicon) -> public/agentgate-extension.zip (${(zipBuf.length / 1024).toFixed(1)} KB)`
);
