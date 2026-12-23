import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// Exact geometry from src/app/icon.svg (64x64 viewBox)
const BG_RGB = [5, 150, 105]; // #059669
const FG_RGB = [255, 255, 255]; // #FFFFFF

function inRoundedRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  if (r <= 0) return true;
  const cx = x < x0 + r ? x0 + r : x > x1 - r ? x1 - r : x;
  const cy = y < y0 + r ? y0 + r : y > y1 - r ? y1 - r : y;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function sampleIcon(u, v, maskable) {
  const inBg = maskable ? true : inRoundedRect(u, v, 0, 0, 64, 64, 16);
  if (!inBg) return [0, 0, 0, 0];

  // For maskable icon, shrink L slightly around center (32, 32) to stay inside 80% safe zone
  const lu = maskable ? 32 + (u - 32) / 0.8 : u;
  const lv = maskable ? 32 + (v - 32) / 0.8 : v;

  const inVert = inRoundedRect(lu, lv, 21, 13, 32, 51, 2.5);
  const inHoriz = inRoundedRect(lu, lv, 21, 41, 47, 51, 2.5);
  if (inVert || inHoriz) return [FG_RGB[0], FG_RGB[1], FG_RGB[2], 255];
  return [BG_RGB[0], BG_RGB[1], BG_RGB[2], 255];
}

// CRC32 table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function renderPng(size, maskable = false) {
  const ss = 4; // 4x4 supersampling
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);

  for (let y = 0; y < size; y++) {
    const rowOff = y * stride;
    raw[rowOff] = 0;
    for (let x = 0; x < size; x++) {
      let rAcc = 0;
      let gAcc = 0;
      let bAcc = 0;
      let aAcc = 0;
      for (let sy = 0; sy < ss; sy++) {
        const v = ((y + (sy + 0.5) / ss) / size) * 64;
        for (let sx = 0; sx < ss; sx++) {
          const u = ((x + (sx + 0.5) / ss) / size) * 64;
          const [r, g, b, a] = sampleIcon(u, v, maskable);
          rAcc += r * a;
          gAcc += g * a;
          bAcc += b * a;
          aAcc += a;
        }
      }
      const totalSamples = ss * ss;
      const outA = Math.round(aAcc / totalSamples);
      const outR = aAcc > 0 ? Math.round(rAcc / aAcc) : 0;
      const outG = aAcc > 0 ? Math.round(gAcc / aAcc) : 0;
      const outB = aAcc > 0 ? Math.round(bAcc / aAcc) : 0;
      const pxOff = rowOff + 1 + x * 4;
      raw[pxOff] = outR;
      raw[pxOff + 1] = outG;
      raw[pxOff + 2] = outB;
      raw[pxOff + 3] = outA;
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

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function buildIco(pngBuffersWithSizes) {
  const count = pngBuffersWithSizes.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;
  for (const { size, buf } of pngBuffersWithSizes) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(buf.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += buf.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngBuffersWithSizes.map((x) => x.buf)]);
}

const root = process.cwd();
const outputs = [
  { file: "public/icons/apple-touch-icon.png", buf: renderPng(180, false) },
  { file: "public/icons/icon-192.png", buf: renderPng(192, false) },
  { file: "public/icons/icon-512.png", buf: renderPng(512, false) },
  { file: "public/icons/icon-maskable-512.png", buf: renderPng(512, true) },
  { file: "extension/icons/icon16.png", buf: renderPng(16, false) },
  { file: "extension/icons/icon48.png", buf: renderPng(48, false) },
  { file: "extension/icons/icon128.png", buf: renderPng(128, false) },
];

const icoBuf = buildIco([
  { size: 16, buf: renderPng(16, false) },
  { size: 32, buf: renderPng(32, false) },
  { size: 48, buf: renderPng(48, false) },
]);

outputs.push({ file: "public/favicon.ico", buf: icoBuf });
outputs.push({ file: "src/app/favicon.ico", buf: icoBuf });

for (const { file, buf } of outputs) {
  const full = path.join(root, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, buf);
  console.log(`Generated ${file} (${buf.length} bytes)`);
}
