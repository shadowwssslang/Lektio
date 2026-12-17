import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "public", "icons");
fs.mkdirSync(out, { recursive: true });
const svg = fs.readFileSync(path.join(root, "src", "app", "icon.svg"));
for (const [name, size] of [["icon-192.png", 192], ["icon-512.png", 512], ["apple-touch-icon.png", 180]]) {
  await sharp(svg, { density: 512 }).resize(size, size).png().toFile(path.join(out, name));
}
// Maskable: full-bleed dark background with the glyph inside the 80% safe zone
const inner = await sharp(svg, { density: 512 }).resize(410, 410).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: "#141311" } })
  .composite([{ input: inner, gravity: "center" }]).png().toFile(path.join(out, "icon-maskable-512.png"));
console.log(fs.readdirSync(out));
