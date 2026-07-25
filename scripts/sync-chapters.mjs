#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PHOTOS_JSON = path.join(ROOT, "data", "photos.json");
const GALERIE_DIR = path.join(ROOT, "_Galerie");
const FEATURED_FOLDER = "Selection";

const photos = JSON.parse(fs.readFileSync(PHOTOS_JSON, "utf8"));

const folderByFile = {};
const featuredFiles = new Set();

for (const entry of fs.readdirSync(GALERIE_DIR, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const files = fs.readdirSync(path.join(GALERIE_DIR, entry.name));
  if (entry.name === FEATURED_FOLDER) {
    for (const f of files) featuredFiles.add(f);
  } else {
    for (const f of files) folderByFile[f] = entry.name;
  }
}

let updated = 0;
for (const photo of photos) {
  let changed = false;

  const chapter = folderByFile[photo.source_filename];
  if (chapter !== undefined && photo.chapter !== chapter) {
    console.log(`${photo.reference} (${photo.source_filename}) : chapitre "${photo.chapter}" → "${chapter}"`);
    photo.chapter = chapter;
    changed = true;
  }

  const featured = featuredFiles.has(photo.source_filename);
  if (photo.featured !== featured) {
    console.log(`${photo.reference} (${photo.source_filename}) : featured → ${featured}`);
    photo.featured = featured;
    changed = true;
  }

  if (changed) updated += 1;
}

fs.writeFileSync(PHOTOS_JSON, JSON.stringify(photos, null, 2) + "\n");
console.log(`\n${updated} photo(s) resynchronisée(s) depuis l'organisation en dossiers de _Galerie.`);
console.log(`Le dossier "${FEATURED_FOLDER}" marque les photos en "featured" sans changer leur chapitre.`);
