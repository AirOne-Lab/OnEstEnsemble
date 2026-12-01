#!/usr/bin/env node
// Remplace des photos du site par des fichiers de meilleure définition.
//   node scripts/remplacer-photos.mjs <dossier-des-nouveaux-fichiers> <dossier-du-projet>
//   ex. : node scripts/remplacer-photos.mjs ~/Desktop/photos-hd .
// Chaque fichier est reconnu par sa référence (P062.jpg) ou son nom d'origine (Photo Album 1 - 002.heic).
// Un fichier qui n'est pas plus grand que l'original est ignoré ; rien n'est jamais agrandi.
// Utilise `sips` (macOS). Les originaux de comparaison sont lus dans _Galerie/ s'il existe.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const MAX = 2000;
const QUALITE = 82;
const EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".heic", ".tif", ".tiff"]);

const [source, projet] = process.argv.slice(2);
if (!source || !projet) {
  console.error("Usage : node scripts/remplacer-photos.mjs <dossier-des-nouveaux-fichiers> <dossier-du-projet>");
  process.exit(1);
}

const cle = (nom) => path.parse(nom).name.normalize("NFC").toLowerCase().replace(/[_\s-]+/g, " ").trim();
const grandCote = (fichier) => {
  const sortie = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", fichier], { encoding: "utf8" });
  const tailles = [...sortie.matchAll(/pixel(?:Width|Height): (\d+)/g)].map((m) => Number(m[1]));
  if (tailles.length !== 2) throw new Error(`Image illisible : ${fichier}`);
  return Math.max(...tailles);
};

// Originaux importés (_Galerie et ses sous-dossiers), pour comparer les tailles.
const originaux = new Map();
const galerie = path.join(projet, "_Galerie");
if (fs.existsSync(galerie)) {
  const dossiers = [galerie, ...fs.readdirSync(galerie, { withFileTypes: true })
    .filter((e) => e.isDirectory()).map((e) => path.join(galerie, e.name))];
  for (const dossier of dossiers) {
    for (const e of fs.readdirSync(dossier, { withFileTypes: true })) {
      if (!e.isFile() || !EXTENSIONS.has(path.extname(e.name).toLowerCase())) continue;
      const nom = e.name.normalize("NFC");
      originaux.set(nom, [...(originaux.get(nom) || []), path.join(dossier, e.name)]);
    }
  }
}

const photos = JSON.parse(fs.readFileSync(path.join(projet, "data", "photos.json"), "utf8"));
const fichiers = fs.readdirSync(source).filter((f) => EXTENSIONS.has(path.extname(f).toLowerCase())).sort();
const prises = new Set();
let remplacees = 0;

for (const fichier of fichiers) {
  const candidates = photos.filter((p) => cle(p.reference) === cle(fichier) || cle(p.source_filename || "") === cle(fichier));
  if (candidates.length !== 1) {
    console.log(`IGNORÉ  ${fichier} : ${candidates.length ? "plusieurs photos correspondent" : "aucune photo ne correspond"} (nommez-le d'après la référence, ex. P062.jpg)`);
    continue;
  }
  const photo = candidates[0];
  if (prises.has(photo.reference)) {
    console.log(`IGNORÉ  ${fichier} : ${photo.reference} a déjà été traitée`);
    continue;
  }
  const entree = path.join(source, fichier);
  const cible = path.join(projet, photo.image);
  const anciens = originaux.get((photo.source_filename || "").normalize("NFC")) || [cible];
  const avant = Math.max(...anciens.map(grandCote));
  const nouveau = grandCote(entree);
  if (nouveau <= avant) {
    console.log(`IGNORÉ  ${fichier} → ${photo.reference} : ${nouveau} px, pas plus grand que l'original (${avant} px)`);
    continue;
  }
  const provisoire = `${cible}.tmp.jpg`;
  const options = ["-s", "format", "jpeg", "-s", "formatOptions", String(QUALITE)];
  if (nouveau > MAX) options.push("-Z", String(MAX));
  execFileSync("sips", [...options, entree, "--out", provisoire], { stdio: "ignore" });
  fs.renameSync(provisoire, cible);
  prises.add(photo.reference);
  remplacees += 1;
  console.log(`OK      ${fichier} → ${photo.reference} « ${photo.title} » : ${avant} → ${grandCote(cible)} px${nouveau < MAX ? " (encore sous 2000 px)" : ""}`);
}

console.log(`\n${remplacees} photo(s) remplacée(s) sur ${fichiers.length} fichier(s).`);
