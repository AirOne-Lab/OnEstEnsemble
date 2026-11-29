#!/usr/bin/env node
// Gestion des réservations : node scripts/reservations.mjs liste | confirmer R-0007 [--numero N] | liberer R-0007
// Lit RESERVATION_API_URL et RESERVATION_ADMIN_TOKEN dans .env (ignoré par git).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ID = /^R-\d{4}$/;
const MESSAGES = {
  indisponible: "l'exemplaire a été repris depuis l'expiration",
  transition: "cette réservation a déjà été traitée",
  introuvable: "réservation introuvable",
  invalide: "demande invalide (numéro hors limites ou déjà attribué ?)",
  collision: "écriture simultanée, relancez la commande",
  non_autorise: "jeton refusé (RESERVATION_ADMIN_TOKEN)",
};

export function analyserArguments(argv) {
  const [commande, id, ...reste] = argv;
  if (commande === "liste") return { commande };
  if (commande !== "confirmer" && commande !== "liberer") {
    throw new Error("Commande inconnue. Utilisation : liste | confirmer R-0007 [--numero N] | liberer R-0007");
  }
  if (!id || !ID.test(id)) throw new Error("Identifiant manquant ou invalide (attendu : R-0007).");
  const resultat = { commande, id };
  if (reste.length) {
    const [option, valeur] = reste;
    if (commande !== "confirmer" || option !== "--numero" || reste.length > 2) {
      throw new Error(`Option inattendue : ${reste.join(" ")}`);
    }
    if (!/^\d+$/.test(valeur ?? "") || Number(valeur) < 1) throw new Error("Le numéro d'exemplaire doit être un entier positif.");
    resultat.numero = Number(valeur);
  }
  return resultat;
}

export function lireEnv(texte) {
  const env = {};
  for (const ligne of texte.split(/\r?\n/)) {
    const nette = ligne.trim();
    if (!nette || nette.startsWith("#")) continue;
    const i = nette.indexOf("=");
    if (i === -1) continue;
    env[nette.slice(0, i).trim()] = nette.slice(i + 1).trim();
  }
  return env;
}

function dateJourMois(iso) {
  const [annee, mois, jour] = iso.slice(0, 10).split("-");
  return `${jour}/${mois}/${annee}`;
}

export function formaterListe(reservations) {
  if (!reservations.length) return "Aucune réservation.";
  return reservations
    .map((r) => `${r.id}  ${r.photo}  ${r.format}  ${r.statut}  expire ${dateJourMois(r.expire_le)}  ${r.contact.nom} <${r.contact.email}>${r.email_en_echec ? "  [EMAIL EN ÉCHEC]" : ""}`)
    .join("\n");
}

async function appeler(env, methode, chemin, corps) {
  const base = (env.RESERVATION_API_URL || "").replace(/\/+$/, "");
  const jeton = env.RESERVATION_ADMIN_TOKEN;
  if (!base || !jeton) throw new Error("RESERVATION_API_URL et RESERVATION_ADMIN_TOKEN doivent être définis dans .env.");
  if (!/^https:\/\//.test(base) && !/^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(base)) {
    throw new Error("RESERVATION_API_URL doit commencer par https:// (le jeton ne part jamais en clair).");
  }
  const reponse = await fetch(base + chemin, {
    method: methode,
    headers: { Authorization: `Bearer ${jeton}`, ...(corps ? { "Content-Type": "application/json" } : {}) },
    body: corps ? JSON.stringify(corps) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  let donnees = null;
  try { donnees = await reponse.json(); } catch { /* corps vide ou illisible */ }
  if (!reponse.ok) {
    const code = donnees && donnees.code;
    throw new Error(`Échec (${reponse.status}) : ${MESSAGES[code] || code || "erreur inconnue"}`);
  }
  return donnees;
}

async function principal() {
  const demande = analyserArguments(process.argv.slice(2));
  const fichier = path.join(ROOT, ".env");
  const env = fs.existsSync(fichier) ? lireEnv(fs.readFileSync(fichier, "utf8")) : {};
  if (demande.commande === "liste") {
    console.log(formaterListe(await appeler(env, "GET", "/admin/reservations")));
  } else if (demande.commande === "confirmer") {
    const r = await appeler(env, "POST", "/admin/confirmer", { id: demande.id, numero: demande.numero ?? null });
    console.log(`${r.id} confirmée${r.numero ? ` (exemplaire n° ${r.numero})` : ""}.`);
  } else {
    const r = await appeler(env, "POST", "/admin/liberer", { id: demande.id });
    console.log(`${r.id} libérée.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal().catch((erreur) => {
    console.error(erreur.message);
    process.exit(1);
  });
}
