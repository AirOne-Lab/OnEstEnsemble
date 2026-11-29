#!/usr/bin/env node
// Ajoute à index.html un numéro de version (?v=empreinte) aux fichiers css/js du site : après une
// mise en ligne, les navigateurs rechargent les fichiers modifiés au lieu de garder d'anciennes copies.
//   node scripts/stamp-assets.mjs
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FICHIERS = ["css/style.css", "js/config.js", "js/reservation-logic.js", "js/app.js"];

export function empreinte(contenu) {
  return crypto.createHash("sha1").update(contenu).digest("hex").slice(0, 8);
}

export function stamperHtml(html, empreintes) {
  let sortie = html;
  for (const [fichier, hash] of Object.entries(empreintes)) {
    const echappe = fichier.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");
    sortie = sortie.replace(new RegExp(`((?:href|src)=")${echappe}(?:\\?v=[^"]*)?(")`, "g"), `$1${fichier}?v=${hash}$2`);
  }
  return sortie;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const empreintes = Object.fromEntries(FICHIERS.map((f) => [f, empreinte(fs.readFileSync(path.join(ROOT, f)))]));
  const page = path.join(ROOT, "index.html");
  const avant = fs.readFileSync(page, "utf8");
  const apres = stamperHtml(avant, empreintes);
  if (apres !== avant) fs.writeFileSync(page, apres);
  console.log(apres === avant ? "index.html déjà à jour." : "index.html mis à jour :");
  for (const [f, h] of Object.entries(empreintes)) console.log(`  ${f}?v=${h}`);
}
