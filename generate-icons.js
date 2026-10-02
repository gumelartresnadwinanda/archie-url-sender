const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// CRC32 table & function
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createChunk(type, data) {
  const len = data.length;
  const chunk = Buffer.alloc(12 + len);
  chunk.writeUInt32BE(len, 0);
  chunk.write(type, 4, 4, 'ascii');
  data.copy(chunk, 8);
  const typeAndData = chunk.subarray(4, 8 + len);
  const crc = crc32(typeAndData);
  chunk.writeUInt32BE(crc, 8 + len);
  return chunk;
}

function generatePng(size) {
  const width = size;
  const height = size;
  const rawData = Buffer.alloc((width * 4 + 1) * height);

  const radius = Math.floor(size * 0.22);
  const center = size / 2;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * (width * 4 + 1);
    rawData[rowOffset] = 0; // Filter byte: 0 (None)

    for (let x = 0; x < width; x++) {
      const pxOffset = rowOffset + 1 + x * 4;

      // Rounded rectangle test for outer icon container
      const dx = Math.abs(x - (size - 1) / 2) - ((size - 1) / 2 - radius);
      const dy = Math.abs(y - (size - 1) / 2) - ((size - 1) / 2 - radius);
      const isInsideRect = (dx <= 0 || dy <= 0) || (dx * dx + dy * dy <= radius * radius);

      if (!isInsideRect) {
        // Transparent
        rawData[pxOffset] = 0;
        rawData[pxOffset + 1] = 0;
        rawData[pxOffset + 2] = 0;
        rawData[pxOffset + 3] = 0;
        continue;
      }

      // Inside rounded background: Gradient from #2AABEE (Telegram blue) to #1682BE
      const grad = y / height;
      const rBg = Math.round(42 * (1 - grad * 0.35));
      const gBg = Math.round(171 * (1 - grad * 0.25));
      const bBg = Math.round(238 * (1 - grad * 0.15));

      // Normalized coordinates (-1 to 1)
      const nx = (x - center) / (size * 0.5);
      const ny = (y - center) / (size * 0.5);

      // Draw Photo Frame + Mountains + Sun icon in white
      let isForeground = false;
      let isAccent = false;

      // Outer photo frame border: from -0.65 to 0.65 in x, -0.65 to 0.65 in y
      const frameX = Math.abs(nx) <= 0.62 && Math.abs(nx) >= 0.50 && Math.abs(ny) <= 0.62;
      const frameY = Math.abs(ny) <= 0.62 && Math.abs(ny) >= 0.50 && Math.abs(nx) <= 0.62;
      const frameCorner = (Math.abs(nx) <= 0.62 && Math.abs(ny) <= 0.62);

      // Inner image content:
      // 1. Sun circle at top right: center at (0.28, -0.28), radius 0.16
      const sunDist = Math.hypot(nx - 0.28, ny - (-0.28));
      const isSun = sunDist <= 0.16;

      // 2. Mountains:
      // Mountain 1 (left/big): peak at (-0.18, -0.05), slopes down to (-0.55, 0.48) and (0.20, 0.48)
      // Line left: ny >= -0.05 + (0.48 - -0.05) / (-0.55 - -0.18) * (nx - -0.18) -> ny >= -0.05 - 1.43*(nx + 0.18)
      // Line right: ny >= -0.05 + (0.48 - -0.05) / (0.20 - -0.18) * (nx - -0.18) -> ny >= -0.05 + 1.39*(nx + 0.18)
      const inMountain1 = (ny >= -0.05 + 1.43 * Math.abs(nx - (-0.18))) && ny <= 0.48 && nx >= -0.55 && nx <= 0.25;

      // Mountain 2 (right/smaller): peak at (0.22, 0.12), slopes down to (-0.05, 0.48) and (0.50, 0.48)
      const inMountain2 = (ny >= 0.12 + 1.3 * Math.abs(nx - 0.22)) && ny <= 0.48 && nx >= -0.05 && nx <= 0.52;

      // Frame outline
      if ((frameX || frameY) && frameCorner) {
        isForeground = true;
      } else if (isSun) {
        isForeground = true;
      } else if (inMountain1 || inMountain2) {
        isForeground = true;
      }

      // Small paper airplane accent at bottom right for Telegram hint
      const tx = (nx - 0.25) / 0.45;
      const ty = (ny - 0.25) / 0.45;
      function ptInTriangle(px, py, ax, ay, bx, by, cx, cy) {
        const v0x = cx - ax, v0y = cy - ay;
        const v1x = bx - ax, v1y = by - ay;
        const v2x = px - ax, v2y = py - ay;
        const dot00 = v0x * v0x + v0y * v0y;
        const dot01 = v0x * v1x + v0y * v1y;
        const dot02 = v0x * v2x + v0y * v2y;
        const dot11 = v1x * v1x + v1y * v1y;
        const dot12 = v1x * v2x + v1y * v2y;
        const invDenom = 1 / (dot00 * dot11 - dot01 * dot01);
        const u = (dot11 * dot02 - dot01 * dot12) * invDenom;
        const v = (dot00 * dot12 - dot01 * dot02) * invDenom;
        return (u >= 0) && (v >= 0) && (u + v < 1);
      }

      if (isForeground) {
        rawData[pxOffset] = 255;
        rawData[pxOffset + 1] = 255;
        rawData[pxOffset + 2] = 255;
        rawData[pxOffset + 3] = 255;
      } else {
        rawData[pxOffset] = rBg;
        rawData[pxOffset + 1] = gBg;
        rawData[pxOffset + 2] = bBg;
        rawData[pxOffset + 3] = 255;
      }
    }
  }

  // PNG Signature
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  // IHDR chunk
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8;
  ihdrData[9] = 6;
  ihdrData[10] = 0;
  ihdrData[11] = 0;
  ihdrData[12] = 0;
  const ihdrChunk = createChunk('IHDR', ihdrData);

  // IDAT chunk
  const compressed = zlib.deflateSync(rawData);
  const idatChunk = createChunk('IDAT', compressed);

  // IEND chunk
  const iendChunk = createChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

const iconsDir = path.join(__dirname, 'icons');
fs.mkdirSync(iconsDir, { recursive: true });

for (const size of [16, 48, 128]) {
  const pngBuf = generatePng(size);
  const target = path.join(iconsDir, `icon-${size}.png`);
  fs.writeFileSync(target, pngBuf);
  console.log(`Generated ${target} (${size}x${size}, ${pngBuf.length} bytes)`);
}
