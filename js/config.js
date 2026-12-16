window.CONFIG = {
  // Identifiant de votre formulaire Tally (dans l'URL https://tally.so/forms/XXXXXX/edit)
  TALLY_FORM_ID: "vG1540",
  // Chapitres masqués sur le site (les photos restent dans data/photos.json). Retirer "Reserve" pour la réafficher.
  HIDDEN_CHAPTERS: ["Reserve"],
  // Section « Selection » en tête de galerie : false pour la masquer (les photos restent dans leur chapitre).
  SHOW_SELECTION: false,
  // Associations entre lesquelles le visiteur flèche son don. L'identifiant (id) est
  // connu de la fonction de réservation : ne pas le changer sans changer reservation/core.py.
  ASSOCIATIONS: [
    { id: "surfrider", name: "Surfrider Foundation", url: "https://www.surfrider.fr" },
    { id: "secours-populaire", name: "Secours populaire", url: "https://www.secourspopulaire.fr/qui-sommes-nous/campagnes/vacances/" },
  ],
  // Adresse publique de la fonction de réservation (voir reservation/MISE-EN-LIGNE.md).
  // Vide : le site garde le formulaire Tally.
  RESERVATION_API_URL: "https://reservationsxyosy8b-api-reservation-site.functions.fnc.fr-par.scw.cloud",
  // Adresse affichée en secours si la réservation échoue (laisser vide pour ne rien proposer).
  CONTACT_EMAIL: "",
};
