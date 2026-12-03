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
    if (!valeurs.don) erreurs.don = "Choisissez l'association qui recevra le don.";
    if (valeurs.consentement !== true) erreurs.consentement = "Merci de cocher la case pour continuer.";
    return { ok: Object.keys(erreurs).length === 0, erreurs };
  }

  function lienMailto(contactEmail, photo, valeurs) {
    if (!contactEmail) return null;
    const sujet = `Réservation ${photo.reference} – ${photo.title || ""}`.trim();
    const corps = `Bonjour,\n\nJe souhaite réserver la photo ${photo.reference}, format ${valeurs.format}.\n\n${valeurs.nom}`;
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
    lienMailto, confirmationReservation, nouvelleCle };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  racine.ReservationLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
