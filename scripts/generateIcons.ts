import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

function crc32(buf: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i]!;
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);

  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);

  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width: number, height: number, rgba: Uint8Array): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter type None
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }

  const idat = deflateSync(raw);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function distToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function signedDistRoundedRect(
  px: number,
  py: number,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  radius: number,
): number {
  const qx = Math.abs(px - cx) - halfW + radius;
  const qy = Math.abs(py - cy) - halfH + radius;
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
    Math.min(Math.max(qx, qy), 0) -
    radius
  );
}

function renderIcon(size: number): Uint8Array {
  const pixels = new Uint8Array(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const half = size * 0.46;
  const radius = size * 0.2;

  // Color palette matching Side Panel (--teal: #0f766e, dark: #115e59)
  const bgTop = [15, 118, 110];
  const bgBot = [17, 94, 89];
  const white = [255, 255, 255];
  const accent = [220, 252, 231]; // soft green #dcfce7

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;

      const dBg = signedDistRoundedRect(px, py, cx, cy, half, half, radius);
      const bgAlpha = Math.max(0, Math.min(1, 0.5 - dBg));
      if (bgAlpha <= 0) continue;

      const grad = y / size;
      let r = bgTop[0]! * (1 - grad) + bgBot[0]! * grad;
      let g = bgTop[1]! * (1 - grad) + bgBot[1]! * grad;
      let b = bgTop[2]! * (1 - grad) + bgBot[2]! * grad;

      // White card sheet inside (slight top-left feel)
      const sheetD = signedDistRoundedRect(
        px,
        py,
        size * 0.5,
        size * 0.5,
        size * 0.28,
        size * 0.31,
        size * 0.06,
      );
      const sheetAlpha = Math.max(0, Math.min(1, 0.5 - sheetD));
      if (sheetAlpha > 0) {
        r = r * (1 - sheetAlpha) + white[0]! * sheetAlpha;
        g = g * (1 - sheetAlpha) + white[1]! * sheetAlpha;
        b = b * (1 - sheetAlpha) + white[2]! * sheetAlpha;
      }

      // Three subtle table lines representing grade rows (for >= 32px)
      if (size >= 32) {
        const lineHalfH = size * 0.025;
        const rows = [0.34, 0.48];
        for (const ry of rows) {
          const dLine = signedDistRoundedRect(
            px,
            py,
            size * 0.46,
            size * ry,
            size * 0.14,
            lineHalfH,
            lineHalfH,
          );
          const lAlpha = Math.max(0, Math.min(1, 0.5 - dLine));
          if (lAlpha > 0) {
            r = r * (1 - lAlpha) + 203 * lAlpha; // #cbd5e1
            g = g * (1 - lAlpha) + 213 * lAlpha;
            b = b * (1 - lAlpha) + 225 * lAlpha;
          }
        }
      }

      // Soft badge behind checkmark on bottom-right corner
      const dBadge = Math.hypot(px - size * 0.67, py - size * 0.68) - size * 0.17;
      const badgeAlpha = Math.max(0, Math.min(1, 0.5 - dBadge));
      if (badgeAlpha > 0) {
        r = r * (1 - badgeAlpha) + accent[0]! * badgeAlpha;
        g = g * (1 - badgeAlpha) + accent[1]! * badgeAlpha;
        b = b * (1 - badgeAlpha) + accent[2]! * badgeAlpha;
      }

      // Crisp checkmark inside badge
      const stroke = Math.max(1.1, size * 0.055);
      const dCheck1 = distToSegment(px, py, size * 0.58, size * 0.69, size * 0.64, size * 0.75);
      const dCheck2 = distToSegment(px, py, size * 0.64, size * 0.75, size * 0.77, size * 0.61);
      const dCheck = Math.min(dCheck1, dCheck2) - stroke * 0.5;
      const checkAlpha = Math.max(0, Math.min(1, 0.5 - dCheck));
      if (checkAlpha > 0) {
        r = r * (1 - checkAlpha) + 15 * checkAlpha;
        g = g * (1 - checkAlpha) + 118 * checkAlpha;
        b = b * (1 - checkAlpha) + 110 * checkAlpha;
      }

      const idx = (y * size + x) * 4;
      pixels[idx] = Math.round(r);
      pixels[idx + 1] = Math.round(g);
      pixels[idx + 2] = Math.round(b);
      pixels[idx + 3] = Math.round(bgAlpha * 255);
    }
  }

  return pixels;
}

const outDir = resolve(import.meta.dirname, '..', 'public', 'icons');
mkdirSync(outDir, { recursive: true });

for (const size of [16, 48, 128]) {
  const rgba = renderIcon(size);
  const png = encodePng(size, size, rgba);
  const outPath = resolve(outDir, `icon-${size}.png`);
  writeFileSync(outPath, png);
  console.log(`Generated ${outPath} (${png.length} bytes)`);
}
