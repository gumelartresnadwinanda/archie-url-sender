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
  const center = (size - 1) / 2;
  const radius = size * 0.46;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * (width * 4 + 1);
    rawData[rowOffset] = 0; // Filter: 0

    for (let x = 0; x < width; x++) {
      const pxOffset = rowOffset + 1 + x * 4;

      // Distance from center for circular Telegram background
      const dist = Math.hypot(x - center, y - center);
      const aa = Math.max(0, Math.min(1, radius + 0.5 - dist));

      if (aa <= 0) {
        rawData[pxOffset] = 0;
        rawData[pxOffset + 1] = 0;
        rawData[pxOffset + 2] = 0;
        rawData[pxOffset + 3] = 0;
        continue;
      }

      // Telegram Blue Gradient (#2AABEE -> #229ED9)
      const grad = y / height;
      const bgR = Math.round(42 * (1 - grad * 0.15));
      const bgG = Math.round(171 * (1 - grad * 0.08));
      const bgB = Math.round(238 * (1 - grad * 0.05));

      // Normalized coordinates (-1 to 1)
      const nx = (x - center) / (size * 0.5);
      const ny = (y - center) / (size * 0.5);

      // Paper airplane shape inside circle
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
        return (u >= 0) && (v >= 0) && (u + v <= 1);
      }

      // Classic Telegram airplane geometry
      const isWing1 = ptInTriangle(nx, ny, -0.55, 0.15, 0.65, -0.50, -0.10, 0.02);
      const isWing2 = ptInTriangle(nx, ny, -0.10, 0.02, 0.65, -0.50, -0.20, 0.55);
      const isFold  = ptInTriangle(nx, ny, -0.20, 0.20, -0.10, 0.02, -0.20, 0.55);

      let fgR = bgR, fgG = bgG, fgB = bgB;
      let isFg = false;

      if (isWing1 || isWing2) {
        fgR = 255;
        fgG = 255;
        fgB = 255;
        isFg = true;
      } else if (isFold) {
        fgR = 215;
        fgG = 235;
        fgB = 250;
        isFg = true;
      }

      const alpha = Math.round(aa * 255);
      rawData[pxOffset] = isFg ? fgR : bgR;
      rawData[pxOffset + 1] = isFg ? fgG : bgG;
      rawData[pxOffset + 2] = isFg ? fgB : bgB;
      rawData[pxOffset + 3] = alpha;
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
