const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../../js/reservation-logic.js");

const SIZES = [
  { size_label: "10x15", category: "petit format" },
  { size_label: "30x20", category: "grand format" },
  { size_label: "45x30", category: "grand format" },
  { size_label: "60x40", category: "grand format" },
];
const PHOTO = { reference: "P006", title: "Été", edition_size: 3, remaining_large: 3, remaining_10x15: 3 };

test("appliquerDisponibilites remplace les stocks par ceux de l'API", () => {
  const dispo = { P006: { grand: { restant: 2, total: 3, en_attente: 1 }, petit: { restant: 3, total: 3, en_attente: 0 } } };
  const resultat = L.appliquerDisponibilites(PHOTO, dispo);
  assert.equal(resultat.remaining_large, 2);
  assert.equal(resultat.remaining_10x15, 3);
  assert.equal(resultat.en_attente_large, 1);
  assert.equal(resultat.en_attente_petit, 0);
  assert.equal(PHOTO.remaining_large, 3, "l'original n'est pas modifié");
});

test("API injoignable : les valeurs de photos.json sont conservées", () => {
  for (const dispo of [null, undefined]) {
    const resultat = L.appliquerDisponibilites(PHOTO, dispo);
    assert.deepEqual(resultat, PHOTO);
    assert.notEqual(resultat, PHOTO);
  }
});

test("photo absente de l'API ou réponse mal formée : copie inchangée", () => {
  assert.deepEqual(L.appliquerDisponibilites(PHOTO, { P999: {} }), PHOTO);
  assert.deepEqual(L.appliquerDisponibilites(PHOTO, { P006: { grand: { restant: "x" } } }), PHOTO);
  assert.deepEqual(L.appliquerDisponibilites(PHOTO, "n'importe quoi"), PHOTO);
});

test("etatPool distingue disponible, réservé et épuisé", () => {
  assert.equal(L.etatPool({ restant: 1, en_attente: 0, base: 1 }), "disponible");
  assert.equal(L.etatPool({ restant: 0, en_attente: 1, base: 1 }), "reserve");
  assert.equal(L.etatPool({ restant: 0, en_attente: 0, base: 0 }), "epuise");
});

test("libelleEtat donne les textes exacts", () => {
  assert.equal(L.libelleEtat("reserve"), "Réservé pour le moment");
  assert.equal(L.libelleEtat("epuise"), "Plus d'exemplaires disponibles");
});

test("les formats retirés pour une photo ne sont pas proposés", () => {
  const photo = { ...PHOTO, formats_exclus: ["45x30", "60x40"] };
  assert.deepEqual(L.formatsDisponibles(photo, SIZES), ["10x15", "30x20"]);
  assert.deepEqual(L.formatsDeLaPhoto(photo, SIZES).map((s) => s.size_label), ["10x15", "30x20"]);
  assert.deepEqual(L.formatsDeLaPhoto(PHOTO, SIZES).length, SIZES.length);
});

test("formatsDisponibles ignore les pools à zéro", () => {
  assert.deepEqual(L.formatsDisponibles(PHOTO, SIZES), ["10x15", "30x20", "45x30", "60x40"]);
  assert.deepEqual(L.formatsDisponibles({ ...PHOTO, remaining_large: 0 }, SIZES), ["10x15"]);
  assert.deepEqual(L.formatsDisponibles({ ...PHOTO, remaining_10x15: 0 }, SIZES), ["30x20", "45x30", "60x40"]);
  assert.deepEqual(L.formatsDisponibles({ ...PHOTO, remaining_large: 0, remaining_10x15: 0 }, SIZES), []);
});

const VALIDE = { nom: "Ana Dupont", email: "ana@mail.fr", format: "45x30", don: "surfrider", consentement: true };

test("validerFormulaire accepte un formulaire complet", () => {
  assert.deepEqual(L.validerFormulaire(VALIDE), { ok: true, erreurs: {} });
});

test("validerFormulaire refuse nom vide, email invalide, format absent, consentement non coché", () => {
  const r = L.validerFormulaire({ nom: "  ", email: "pas-un-email", format: "", don: "", consentement: false });
  assert.equal(r.ok, false);
  assert.deepEqual(Object.keys(r.erreurs).sort(), ["consentement", "don", "email", "format", "nom"]);
  assert.equal(L.validerFormulaire({ ...VALIDE, email: "a@b" }).ok, false);
});

test("validerFormulaire refuse les adresses à virgule, parenthèses ou chevrons", () => {
  for (const email of ["a,b@c.fr", "a(1)@c.fr", "<a>@c.fr", "a;b@c.fr"]) {
    assert.equal(L.validerFormulaire({ ...VALIDE, email }).ok, false, email);
  }
});

test("nouvelleCle produit une clé acceptée par l'API (lettres, chiffres, tirets, 64 max)", () => {
  const cle = L.nouvelleCle();
  assert.match(cle, /^[A-Za-z0-9-]{1,64}$/);
  assert.notEqual(cle, L.nouvelleCle());
});

test("lienMailto encode accents et espaces, et vaut null sans adresse", () => {
  assert.equal(L.lienMailto("", PHOTO, VALIDE), null);
  assert.equal(L.lienMailto(undefined, PHOTO, VALIDE), null);
  const lien = L.lienMailto("contact@exemple.test", PHOTO, VALIDE);
  assert.ok(lien.startsWith("mailto:contact@exemple.test?subject="));
  assert.ok(!/\s/.test(lien));
  const sujet = decodeURIComponent(lien.split("subject=")[1].split("&")[0]);
  assert.match(sujet, /P006/);
  assert.match(decodeURIComponent(lien.split("body=")[1]), /45x30/);
  assert.match(decodeURIComponent(lien.split("body=")[1]), /Ana Dupont/);
});

test("confirmationReservation donne les textes fixés avec la date en français", () => {
  assert.deepEqual(L.confirmationReservation({ id: "R-0007", expire_le: "2026-11-21T10:00:00Z" }), {
    titre: "Réservation enregistrée",
    delai: "Votre tirage est mis de côté jusqu'au 21 novembre.",
    suite: "Nous vous avons écrit un email avec les prochaines étapes (vérifiez dans vos courriers indésirables si jamais vous ne le trouvez pas).",
    reference: "Réservation R-0007",
  });
  assert.match(L.confirmationReservation({ id: "R-0008", expire_le: "2026-12-01T00:30:00Z" }).delai, /jusqu'au 1er décembre/);
});
