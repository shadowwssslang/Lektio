// Splits src/data/preloaded*.json into public/data/preloaded/<kind>-<lang>.json (loaded on demand by src/lib/preloadedCatalog.ts)
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "public", "data", "preloaded");
fs.mkdirSync(out, { recursive: true });
const kinds = [
  ["books", "preloadedBooks.json", "language_code"],
  ["articles", "preloadedArticles.json", "language"],
  ["topics", "preloadedTopics.json", "language"],
];
const manifest = {};
for (const [kind, file, key] of kinds) {
  const arr = JSON.parse(fs.readFileSync(path.join(root, "src", "data", file), "utf8"));
  const by = {};
  for (const item of arr) (by[item[key]] ||= []).push(item);
  manifest[kind] = {};
  for (const [lang, items] of Object.entries(by)) {
    fs.writeFileSync(path.join(out, `${kind}-${lang}.json`), JSON.stringify(items));
    manifest[kind][lang] = items.length;
  }
}
fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest));
console.log(JSON.stringify(manifest));
