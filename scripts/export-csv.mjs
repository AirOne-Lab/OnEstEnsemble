#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { toCsvRow } from "./csv.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PHOTOS_JSON = path.join(ROOT, "data", "photos.json");

const HEADER = ["reference", "title", "description", "location", "shot_date", "tags", "chapter", "featured", "edition_size"];

const outPath = path.resolve(process.argv[2] || "data/photos-import.csv");

const photos = JSON.parse(fs.readFileSync(PHOTOS_JSON, "utf8"));

const lines = [toCsvRow(HEADER)];
for (const p of photos) {
  lines.push(toCsvRow([
    p.reference,
    p.title,
    p.description,
    p.location,
    p.shot_date,
    (p.tags || []).join(";"),
    p.chapter,
    p.featured ? "oui" : "",
    p.edition_size,
  ]));
}

fs.writeFileSync(outPath, lines.join("\n") + "\n");
console.log(`Export terminé : ${outPath} (${photos.length} photos)`);
console.log("Ouvrez ce fichier dans Excel / Numbers / Google Sheets, complétez les colonnes, puis réimportez avec :");
console.log(`  node scripts/import-csv.mjs ${path.relative(ROOT, outPath)}`);
