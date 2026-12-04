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

const VALIDE = { nom: "Ana Dupont", email: "ana@mail.fr", format: "45x30", pays: "CH", don: "surfrider", consentement: true };

test("validerFormulaire accepte un formulaire complet", () => {
  assert.deepEqual(L.validerFormulaire(VALIDE), { ok: true, erreurs: {} });
});

test("validerFormulaire refuse nom vide, email invalide, format absent, consentement non coché", () => {
  const r = L.validerFormulaire({ nom: "  ", email: "pas-un-email", format: "", pays: "", don: "", consentement: false });
  assert.equal(r.ok, false);
  assert.deepEqual(Object.keys(r.erreurs).sort(), ["consentement", "don", "email", "format", "nom", "pays"]);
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

test("zoneDePays range chaque pays, et ne chiffre pas les tarifs particuliers", () => {
  assert.equal(L.zoneDePays("FR"), "france");
  assert.equal(L.zoneDePays("CH"), "suisse_ue");
  assert.equal(L.zoneDePays("DE"), "suisse_ue");
  assert.equal(L.zoneDePays("MA"), "zone_b");
  assert.equal(L.zoneDePays("JP"), "monde");
  assert.equal(L.zoneDePays("GB"), null);
  assert.equal(L.zoneDePays("RE"), null);
  assert.equal(L.zoneDePays("??"), null);
});

test("listePays met la France, la Suisse et le Kosovo en tête, avec les noms français", () => {
  const { enTete, autres } = L.listePays();
  assert.deepEqual(enTete.map((p) => p.nom), ["France métropolitaine", "Suisse", "Kosovo"]);
  assert.ok(autres.length > 190);
  assert.ok(autres.every((p) => p.nom && p.nom !== p.code), "tous les pays ont un nom");
  assert.equal(new Set(autres.map((p) => p.code)).size, autres.length);
});

test("data/sizes.json donne des frais de port estimés pour chaque format et chaque zone", () => {
  for (const size of require("../../data/sizes.json")) {
    for (const code of ["FR", "CH", "NO", "JP"]) assert.ok(L.fraisDePort(size, code) > 0, `${size.size_label} ${code}`);
    assert.equal(L.fraisDePort(size, "GB"), null);
  }
  assert.equal(L.fraisDePort(undefined, "FR"), null);
});

test("messageAvecDestination place le pays en tête et reste sous la limite du serveur", () => {
  assert.equal(L.messageAvecDestination("CH", 18, "Merci"), "Pays de destination : Suisse (frais de port estimés : 18 €)\n\nMerci");
  assert.equal(L.messageAvecDestination("GB", null, ""), "Pays de destination : Royaume-Uni");
  assert.ok(L.messageAvecDestination("VC", 999, "x".repeat(1850)).length <= 2000);
});

test("recapitulatif additionne le tirage et le port estimé", () => {
  const size = { size_label: "45x30", price: 110, port: { france: 10, suisse_ue: 18, zone_b: 28, monde: 40 } };
  assert.equal(L.recapitulatif(undefined, "CH"), null);
  assert.deepEqual(L.recapitulatif(size, "CH"), { total: "128 €", detail: "dont 18 € de frais de port estimés (Suisse)" });
  assert.deepEqual(L.recapitulatif(size, ""), { total: "110 € + port", detail: "frais de port selon le pays de destination" });
  assert.deepEqual(L.recapitulatif(size, "GB"), { total: "110 € + port", detail: "frais de port (Royaume-Uni) confirmés par email" });
});

test("resumeErreurs nomme les champs à compléter dans l'ordre du formulaire", () => {
  const { erreurs } = L.validerFormulaire({ nom: "", email: "", format: "45x30", pays: "", don: "surfrider", consentement: false });
  assert.equal(L.resumeErreurs(erreurs), "À compléter : pays de destination, nom, email, case à cocher.");
  assert.equal(L.resumeErreurs({}), "");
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
