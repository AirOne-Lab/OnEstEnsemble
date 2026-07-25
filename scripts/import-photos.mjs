#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PHOTOS_JSON = path.join(ROOT, "data", "photos.json");
const PHOTOS_DIR = path.join(ROOT, "photos");
const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const MAX_DIMENSION = 2000;
const JPEG_QUALITY = 82;
const FEATURED_FOLDER = "Selection";

function shrinkForWeb(filePath, ext) {
  const args = ["-Z", String(MAX_DIMENSION)];
  if (ext === ".jpg" || ext === ".jpeg") {
    args.push("--setProperty", "formatOptions", String(JPEG_QUALITY));
  }
  args.push(filePath);
  execFileSync("sips", args, { stdio: "ignore" });
}

function loadPhotos() {
  return JSON.parse(fs.readFileSync(PHOTOS_JSON, "utf8"));
}

function savePhotos(photos) {
  fs.writeFileSync(PHOTOS_JSON, JSON.stringify(photos, null, 2) + "\n");
}

function nextReference(photos) {
  const numbers = photos
    .map((p) => Number(String(p.reference).replace(/^P/, "")))
    .filter((n) => !Number.isNaN(n));
  const next = numbers.length ? Math.max(...numbers) + 1 : 1;
  return `P${String(next).padStart(3, "0")}`;
}

function titleFromFilename(filename) {
  const base = path.parse(filename).name;
  return base.replace(/[_-]+/g, " ").trim();
}

function collectImages(sourceDir) {
  // Fichiers à la racine (pas de chapitre) + un niveau de sous-dossiers (chapitre = nom du dossier).
  // Le dossier "Selection" ne définit pas de chapitre : il marque juste featured=true
  // sur des photos qui appartiennent par ailleurs à un vrai chapitre.
  const entries = fs.readdirSync(sourceDir, { withFileTypes: true });
  const byFile = new Map();

  const upsert = (file, dir, { chapter, featured }) => {
    const existing = byFile.get(file) || { file, dir, chapter: "", featured: false };
    if (chapter !== undefined) {
      existing.chapter = chapter;
      existing.dir = dir;
    }
    if (featured) existing.featured = true;
    byFile.set(file, existing);
  };

  for (const entry of entries) {
    if (entry.isFile() && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      upsert(entry.name, sourceDir, { chapter: "" });
    } else if (entry.isDirectory()) {
      const subDir = path.join(sourceDir, entry.name);
      const isFeaturedFolder = entry.name === FEATURED_FOLDER;
      for (const sub of fs.readdirSync(subDir, { withFileTypes: true })) {
        if (!sub.isFile() || !IMAGE_EXTENSIONS.has(path.extname(sub.name).toLowerCase())) continue;
        upsert(sub.name, subDir, isFeaturedFolder ? { featured: true } : { chapter: entry.name });
      }
    }
  }

  return [...byFile.values()];
}

function importFolder(sourceDir) {
  const photos = loadPhotos();
  const alreadyImported = new Set(photos.map((p) => p.source_filename).filter(Boolean));

  const images = collectImages(sourceDir);
  if (images.length === 0) {
    console.log("Aucune image trouvée dans", sourceDir);
    return;
  }

  fs.mkdirSync(PHOTOS_DIR, { recursive: true });

  let imported = 0;
  for (const { file, dir, chapter, featured } of images) {
    if (alreadyImported.has(file)) continue;

    const reference = nextReference(photos);
    const ext = path.extname(file).toLowerCase();
    const destName = `${reference}${ext}`;
    const destPath = path.join(PHOTOS_DIR, destName);
    fs.copyFileSync(path.join(dir, file), destPath);
    shrinkForWeb(destPath, ext);

    photos.push({
      reference,
      title: titleFromFilename(file),
      description: "",
      location: "",
      shot_date: "",
      tags: [],
      chapter,
      featured,
      image: `photos/${destName}`,
      edition_size: 1,
      remaining_large: 1,
      remaining_10x15: 3,
      source_filename: file,
    });

    const suffix = [chapter && chapter, featured && "featured"].filter(Boolean).join(", ");
    console.log(`Importé : ${file} → ${reference} (${destName})${suffix ? ` [${suffix}]` : ""}`);
    imported += 1;
  }

  savePhotos(photos);
  console.log(`\n${imported} photo(s) importée(s) (redimensionnées à ${MAX_DIMENSION}px de long côté). Pensez à compléter titre/description/lieu/tags dans data/photos.json.`);
}

function removePhoto(reference) {
  const photos = loadPhotos();
  const target = photos.find((p) => p.reference === reference);
  if (!target) {
    console.log(`Aucune photo avec la référence ${reference}.`);
    return;
  }

  const imagePath = path.join(ROOT, target.image);
  if (fs.existsSync(imagePath)) fs.unlinkSync(imagePath);

  savePhotos(photos.filter((p) => p.reference !== reference));
  console.log(`Photo ${reference} (${target.title}) supprimée.`);
}

function listPhotos() {
  const photos = loadPhotos();
  if (photos.length === 0) {
    console.log("Aucune photo pour l'instant.");
    return;
  }
  for (const p of photos) {
    console.log(`${p.reference}  ${p.title}  [grand format restant: ${p.remaining_large}, 10x15 restant: ${p.remaining_10x15}]`);
  }
}

const [, , command, arg] = process.argv;

if (command === "--remove" && arg) {
  removePhoto(arg);
} else if (command === "--list") {
  listPhotos();
} else if (command && !command.startsWith("--")) {
  importFolder(path.resolve(command));
} else {
  console.log(`Usage :
  node scripts/import-photos.mjs <dossier-source>   Importe toutes les images du dossier
  node scripts/import-photos.mjs --remove P003       Supprime la photo P003
  node scripts/import-photos.mjs --list              Liste les photos existantes`);
}
