// Logique pure du module de réservation : aucune dépendance au DOM ni au réseau.
(function (racine) {
  const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
    "septembre", "octobre", "novembre", "décembre"];
  const FORMAT_PETIT = "10x15";
  const EMAIL = /^[^@\s,;<>()[\]"\\]+@[^@\s,;<>()[\]"\\]+\.[^@\s,;<>()[\]"\\]+$/;

  function entierPositifOuNul(valeur) {
    return Number.isInteger(valeur) && valeur >= 0;
  }

  function poolValide(pool) {
    return pool && entierPositifOuNul(pool.restant) && entierPositifOuNul(pool.en_attente);
  }

  function appliquerDisponibilites(photo, dispo) {
    const copie = { ...photo };
    const entree = dispo && typeof dispo === "object" ? dispo[photo.reference] : null;
    if (!entree || !poolValide(entree.grand) || !poolValide(entree.petit)) return copie;
    copie.remaining_large = entree.grand.restant;
    copie.remaining_10x15 = entree.petit.restant;
    copie.en_attente_large = entree.grand.en_attente;
    copie.en_attente_petit = entree.petit.en_attente;
    return copie;
  }

  function etatPool({ restant, en_attente }) {
    if (restant > 0) return "disponible";
    return en_attente > 0 ? "reserve" : "epuise";
  }

  function libelleEtat(etat) {
    return etat === "reserve" ? "Réservé pour le moment" : "Plus d'exemplaires disponibles";
  }

  // Formats proposés pour une photo : tous, sauf ceux retirés parce que son fichier est trop petit
  // pour les tirer proprement (champ formats_exclus de data/photos.json, ex. ["45x30", "60x40"]).
  function formatsDeLaPhoto(photo, sizes) {
    const exclus = Array.isArray(photo.formats_exclus) ? photo.formats_exclus : [];
    return sizes.filter((s) => !exclus.includes(s.size_label));
  }

  function formatsDisponibles(photo, sizes) {
    return formatsDeLaPhoto(photo, sizes)
      .filter((s) => (s.size_label === FORMAT_PETIT ? photo.remaining_10x15 : photo.remaining_large) > 0)
      .map((s) => s.size_label);
  }

  // Pays proposés (codes ISO) ; les noms français viennent du navigateur.
  const PAYS = ("AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BL BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU "
    + "CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GF GH GM GN GP GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS "
    + "IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MQ MR MT MU MV MW MX "
    + "MY MZ NA NC NE NG NI NL NO NP NR NZ OM PA PE PF PG PH PK PL PM PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR "
    + "SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WF WS XK YE YT ZA ZM ZW").split(" ");
  const ZONES = {
    france: "FR MC AD",
    suisse_ue: "CH AT BE BG CY CZ DE DK EE ES FI GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK",
    zone_b: "NO AL BA ME MK RS XK MD UA BY DZ MA TN MR",
    // Tarif particulier ou non vérifié : aucun montant affiché, il est confirmé par email.
    aucune: "GB IS LI SM VA GP MQ GF RE YT PM BL MF NC PF WF",
  };

  function zoneDePays(code) {
    if (!PAYS.includes(code)) return null;
    const zone = Object.keys(ZONES).find((z) => ZONES[z].split(" ").includes(code));
    if (!zone) return "monde";
    return zone === "aucune" ? null : zone;
  }

  function nomPays(code) {
    if (code === "FR") return "France métropolitaine";
    if (!PAYS.includes(code)) return "";
    return new Intl.DisplayNames(["fr"], { type: "region" }).of(code);
  }

  // France, Suisse et Kosovo d'abord, puis tous les autres pays par ordre alphabétique.
  function listePays() {
    const enTete = ["FR", "CH", "XK"];
    const autres = PAYS.filter((code) => !enTete.includes(code)).map((code) => ({ code, nom: nomPays(code) }))
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    return { enTete: enTete.map((code) => ({ code, nom: nomPays(code) })), autres };
  }

  // Frais de port estimés en euros (champ port de data/sizes.json), ou null sans estimation.
  function fraisDePort(size, code) {
    const zone = zoneDePays(code);
    const montant = zone && size && size.port ? size.port[zone] : null;
    return entierPositifOuNul(montant) ? montant : null;
  }

  // Montant de la commande, tel qu'affiché sous le format et le pays ; null tant qu'aucun format n'est choisi.
  function recapitulatif(size, code) {
    if (!size) return null;
    const port = fraisDePort(size, code);
    const pays = nomPays(code);
    const lieu = `(${pays.replace(/ /g, " ")})`; // « (France métropolitaine) » passe à la ligne d'un bloc
    if (port !== null) return { total: `${size.price + port} €`, detail: `dont ${port} € de frais de port estimés ${lieu}` };
    return {
      total: `${size.price} € + port`,
      detail: pays ? `frais de port ${lieu} confirmés par email` : "frais de port selon le pays de destination",
    };
  }

  // Message affiché près du bouton quand des champs manquent, dans l'ordre du formulaire.
  const CHAMPS = [["format", "format"], ["pays", "pays de destination"], ["nom", "nom"], ["email", "email"],
    ["don", "association"], ["consentement", "case à cocher"]];

  function resumeErreurs(erreurs) {
    const noms = CHAMPS.filter(([cle]) => erreurs[cle]).map(([, nom]) => nom);
    return noms.length ? `À compléter : ${noms.join(", ")}.` : "";
  }

  // Le pays et le montant voyagent en tête du message : l'API les transmet sans changement, et l'email de
  // réservation les affiche. `prix` (prix du tirage) est facultatif : sans lui, pas de ligne de montant.
  function messageAvecDestination(code, montant, message, prix) {
    const estimation = montant === null ? "" : ` (frais de port estimés : ${montant} €)`;
    const lignes = [`Pays de destination : ${nomPays(code)}${estimation}`];
    if (entierPositifOuNul(prix)) {
      lignes.push(montant === null
        ? `Montant : ${prix} € (tirage) + frais de port à confirmer`
        : `Montant estimé : ${prix} € (tirage) + ${montant} € (port) = ${prix + montant} €`);
    }
    return [lignes.join("\n"), message].filter(Boolean).join("\n\n");
  }

  // Clé de reprise : un nouvel envoi après un délai dépassé ne crée pas de doublon côté serveur.
  function nouvelleCle() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
  }

  function validerFormulaire(valeurs) {
    const erreurs = {};
    if (!String(valeurs.nom || "").trim()) erreurs.nom = "Indiquez votre nom.";
    if (!EMAIL.test(String(valeurs.email || "").trim())) erreurs.email = "Indiquez une adresse email valide.";
    if (!valeurs.format) erreurs.format = "Choisissez un format.";
    if (!valeurs.pays) erreurs.pays = "Indiquez le pays de destination.";
    if (!valeurs.don) erreurs.don = "Choisissez l'association qui recevra le don.";
    if (valeurs.consentement !== true) erreurs.consentement = "Merci de cocher la case pour continuer.";
    return { ok: Object.keys(erreurs).length === 0, erreurs };
  }

  function lienMailto(contactEmail, photo, valeurs) {
    if (!contactEmail) return null;
    const sujet = `Réservation ${photo.reference} – ${photo.title || ""}`.trim();
    const corps = `Bonjour,\n\nJe souhaite réserver la photo ${photo.reference}, format ${valeurs.format}, à destination de : ${nomPays(valeurs.pays)}.\n\n${valeurs.nom}`;
    return `mailto:${contactEmail}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}`;
  }

  function dateFr(iso) {
    const date = new Date(iso);
    const jour = date.getUTCDate();
    return `${jour === 1 ? "1er" : jour} ${MOIS[date.getUTCMonth()]}`;
  }

  // Textes de l'écran de confirmation, après une réservation enregistrée.
  function confirmationReservation({ id, expire_le }) {
    return {
      titre: "Réservation enregistrée",
      delai: `Votre tirage est mis de côté jusqu'au ${dateFr(expire_le)}.`,
      suite: "Nous vous avons écrit un email avec les prochaines étapes (vérifiez dans vos courriers indésirables si jamais vous ne le trouvez pas).",
      reference: `Réservation ${id}`,
    };
  }

  const api = { appliquerDisponibilites, etatPool, libelleEtat, formatsDeLaPhoto, formatsDisponibles, validerFormulaire,
    lienMailto, confirmationReservation, nouvelleCle,
    zoneDePays, nomPays, listePays, fraisDePort, messageAvecDestination, recapitulatif, resumeErreurs };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  racine.ReservationLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
