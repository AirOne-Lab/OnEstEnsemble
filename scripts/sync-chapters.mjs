#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PHOTOS_JSON = path.join(ROOT, "data", "photos.json");
const GALERIE_DIR = path.join(ROOT, "_Galerie");

const photos = JSON.parse(fs.readFileSync(PHOTOS_JSON, "utf8"));

const folderByFile = {};
for (const entry of fs.readdirSync(GALERIE_DIR, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  for (const file of fs.readdirSync(path.join(GALERIE_DIR, entry.name))) {
    folderByFile[file] = entry.name;
  }
}

let updated = 0;
for (const photo of photos) {
  const chapter = folderByFile[photo.source_filename];
  if (chapter !== undefined && photo.chapter !== chapter) {
    console.log(`${photo.reference} (${photo.source_filename}) : "${photo.chapter}" → "${chapter}"`);
    photo.chapter = chapter;
    updated += 1;
  }
}

fs.writeFileSync(PHOTOS_JSON, JSON.stringify(photos, null, 2) + "\n");
console.log(`\n${updated} photo(s) resynchronisée(s) depuis l'organisation en dossiers de _Galerie.`);
