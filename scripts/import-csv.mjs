#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseCsv } from "./csv.mjs";
import { appliquerLignes } from "./photos-csv.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PHOTOS_JSON = path.join(ROOT, "data", "photos.json");

const csvPath = process.argv[2];
if (!csvPath) {
  console.log(`Usage : node scripts/import-csv.mjs <fichier.csv>

Seules les colonnes présentes dans le fichier sont appliquées ; les autres champs ne sont jamais touchés.
Colonnes reconnues : reference (obligatoire), title, description, location, shot_date, tags,
chapter, featured, edition_size. Les colonnes fichier et chapitre ne servent qu'à vous repérer : elles sont ignorées.
- tags : séparés par une virgule ou un point-virgule
- title : une cellule vide laisse le titre actuel
- chapter : Aqua, Terra, Ignis, Aer, Fera, Homo, Reserve, ou vide
- featured : "oui" pour la section Selection, vide sinon
- edition_size : vide = ne pas toucher ; sinon 1, 3 ou 5 (saisie initiale uniquement, pas pour une vente).`);
  process.exit(1);
}

const photos = JSON.parse(fs.readFileSync(PHOTOS_JSON, "utf8"));
const lignes = parseCsv(fs.readFileSync(path.resolve(csvPath), "utf8"));
const bilan = appliquerLignes(photos, lignes);

for (const reference of bilan.inconnues) console.log(`Référence inconnue, ignorée : ${reference}`);
for (const message of bilan.messages) console.log(message);
fs.writeFileSync(PHOTOS_JSON, JSON.stringify(photos, null, 2) + "\n");
console.log(`${bilan.mises_a_jour} photo(s) mise(s) à jour depuis ${csvPath}.${bilan.inconnues.length ? ` ${bilan.inconnues.length} référence(s) ignorée(s).` : ""}`);
