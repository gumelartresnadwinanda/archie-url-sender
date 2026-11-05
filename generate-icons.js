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
  const cornerRadius = Math.floor(size * 0.22);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * (width * 4 + 1);
    rawData[rowOffset] = 0; // Filter: 0

    for (let x = 0; x < width; x++) {
      const pxOffset = rowOffset + 1 + x * 4;

      const dx = Math.abs(x - center) - (center - cornerRadius);
      const dy = Math.abs(y - center) - (center - cornerRadius);
      const cornerDistance = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
      const aa = Math.max(0, Math.min(1, cornerRadius + 0.5 - cornerDistance));

      if (aa <= 0) {
        rawData[pxOffset] = 0;
        rawData[pxOffset + 1] = 0;
        rawData[pxOffset + 2] = 0;
        rawData[pxOffset + 3] = 0;
        continue;
      }

      // One clear send symbol for the unified page-link and image-URL queue.
      const bgR = 29;
      const bgG = 78;
      const bgB = 121;

      const nx = (x - center) / (size * 0.38);
      const ny = (y - center) / (size * 0.38);
      const isShaft = nx >= -0.62 && nx <= 0.08 && Math.abs(ny) <= 0.15;
      const isHead = nx >= -0.02 && nx <= 0.62 && Math.abs(ny) <= (0.62 - nx) * 0.78;

      let fgR = bgR, fgG = bgG, fgB = bgB;
      let isFg = false;

      if (isShaft || isHead) {
        fgR = 255;
        fgG = 248;
        fgB = 237;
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
