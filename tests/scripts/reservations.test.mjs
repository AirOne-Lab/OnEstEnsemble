import test from "node:test";
import assert from "node:assert/strict";
import { analyserArguments, lireEnv, formaterListe } from "../../scripts/reservations.mjs";

test("confirmer avec numéro", () => {
  assert.deepEqual(analyserArguments(["confirmer", "R-0007", "--numero", "2"]), { commande: "confirmer", id: "R-0007", numero: 2 });
});

test("confirmer sans numéro", () => {
  assert.deepEqual(analyserArguments(["confirmer", "R-0007"]), { commande: "confirmer", id: "R-0007" });
});

test("liberer et liste", () => {
  assert.deepEqual(analyserArguments(["liberer", "R-0007"]), { commande: "liberer", id: "R-0007" });
  assert.deepEqual(analyserArguments(["liste"]), { commande: "liste" });
});

test("erreurs lisibles : identifiant manquant ou invalide, commande inconnue, numéro invalide", () => {
  assert.throws(() => analyserArguments(["confirmer"]), /identifiant/i);
  assert.throws(() => analyserArguments(["liberer", "7"]), /identifiant/i);
  assert.throws(() => analyserArguments(["inconnu"]), /commande/i);
  assert.throws(() => analyserArguments([]), /commande/i);
  assert.throws(() => analyserArguments(["confirmer", "R-0007", "--numero", "abc"]), /numéro/i);
  assert.throws(() => analyserArguments(["confirmer", "R-0007", "--numero"]), /numéro/i);
});

test("lireEnv ignore commentaires et lignes vides, garde les = dans la valeur", () => {
  const texte = "# commentaire\n\nRESERVATION_API_URL=https://exemple.test/f\n  RESERVATION_ADMIN_TOKEN = abc=def \n";
  assert.deepEqual(lireEnv(texte), { RESERVATION_API_URL: "https://exemple.test/f", RESERVATION_ADMIN_TOKEN: "abc=def" });
});

test("formaterListe : une ligne par réservation", () => {
  const r = { id: "R-0007", photo: "P006", format: "45x30", statut: "en_attente", expire_le: "2026-11-21T10:00:00Z",
    contact: { nom: "Ana Dupont", email: "ana@mail.fr" } };
  assert.equal(formaterListe([r]), "R-0007  P006  45x30  en_attente  expire 21/11/2026  Ana Dupont <ana@mail.fr>");
});

test("formaterListe vide", () => {
  assert.equal(formaterListe([]), "Aucune réservation.");
});

test("formaterListe signale un échec d'email", () => {
  const r = { id: "R-0007", photo: "P006", format: "45x30", statut: "en_attente", expire_le: "2026-11-21T10:00:00Z",
    contact: { nom: "Ana Dupont", email: "ana@mail.fr" }, email_en_echec: true };
  assert.equal(formaterListe([r]), "R-0007  P006  45x30  en_attente  expire 21/11/2026  Ana Dupont <ana@mail.fr>  [EMAIL EN ÉCHEC]");
});
