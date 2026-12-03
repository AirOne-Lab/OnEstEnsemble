const gridContainer = document.getElementById("grid-container");
const chapterNav = document.getElementById("chapter-nav");
const emptyState = document.getElementById("empty-state");
const filterLocation = document.getElementById("filter-location");
const placeValue = document.getElementById("place-value");
const placeList = document.getElementById("place-list");

const overlay = document.getElementById("overlay");
const overlayPosition = document.getElementById("overlay-position");
const overlayImage = document.getElementById("overlay-image");
const overlayTitle = document.getElementById("overlay-title");
const overlayMeta = document.getElementById("overlay-meta");
const overlayDescription = document.getElementById("overlay-description");
const descriptionToggle = document.getElementById("overlay-description-toggle");
const overlayCartouche = document.querySelector(".overlay-cartouche");
const overlayMore = document.querySelector(".cartouche-more"); // déplié : c'est lui qui défile (lieu, texte)
const overlayStrip = document.querySelector(".overlay-footer-right"); // bande Tirages / Commander
const cartoucheSlot = document.getElementById("overlay-cartouche-slot");
const cartoucheHandle = document.getElementById("cartouche-handle");
const overlayAvailability = document.getElementById("overlay-availability");
const availLarge = document.getElementById("avail-large");
const availSmall = document.getElementById("avail-small");
const sizesTableLarge = document.getElementById("sizes-table-large");
const sizesTableSmall = document.getElementById("sizes-table-small");
const availLargeModal = document.getElementById("avail-large-modal");
const availSmallModal = document.getElementById("avail-small-modal");
const formatGroupLarge = document.getElementById("format-group-large");
const formatGroupSmall = document.getElementById("format-group-small");
const ctaInterest = document.getElementById("cta-interest");
const badgeSoldOut = document.getElementById("badge-sold-out");
const associationMention = document.querySelector(".association-mention");

const requestModal = document.getElementById("request-modal");
const tallyIframe = document.getElementById("tally-iframe");
const reservationForm = document.getElementById("reservation-form");
const reservationResult = document.getElementById("reservation-resultat");
const reservationError = document.getElementById("resa-erreur");
const reservationSubmit = document.getElementById("resa-envoyer");
const reservationFormat = document.getElementById("resa-format");
const reservationDonation = document.getElementById("resa-don");

const OVERLAY_TRANSITION_MS = 300;
const MODAL_TRANSITION_MS = 220;
const DRAWER_TRANSITION_MS = 400; // le panneau Commander glisse (voir css : --volet-duree)
// Grand écran : « Commander » s'ouvre en panneau à droite, sur toute la hauteur, et la photo reste visible en entier à gauche.
const drawerMode = () => window.matchMedia("(min-width: 1024px)").matches;

const FRENCH_MONTHS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

function formatDateFr(isoDate) {
  if (!isoDate) return "";
  const [year, month, day] = isoDate.split("-").map(Number);
  const monthName = FRENCH_MONTHS[month - 1];
  if (!year || !month || !day || !monthName) return isoDate;
  return `${day} ${monthName.charAt(0).toUpperCase()}${monthName.slice(1)} ${year}`;
}

const CHAPTERS = ["Aqua", "Terra", "Ignis", "Aer", "Fera", "Homo", "Reserve"];
const OTHER_CHAPTER = "Autres";

function chapterLabel(photo) {
  return CHAPTERS.includes(photo.chapter) ? photo.chapter : OTHER_CHAPTER;
}

function chapterOrder(photo) {
  const index = CHAPTERS.indexOf(photo.chapter);
  return index === -1 ? CHAPTERS.length : index;
}

function slugify(value) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-");
}

// Menu « Lieu » : le pays (dernier élément du lieu, après la dernière virgule) détermine le continent.
// Un pays absent de ces listes apparaît sous « Autres lieux » : l'ajouter ici.
const CONTINENTS = [
  ["Afrique", ["Afrique du Sud", "Angola", "Botswana", "Burundi", "Cap-Vert", "Kenya", "Maroc", "Mauritanie", "Namibie", "Rwanda", "Sénégal", "Tanzanie", "Zambie", "Zimbabwe"]],
  ["Asie", ["Cambodge", "Chine", "Corée du Sud", "Inde", "Indonésie", "Japon", "Kazakhstan", "Kirghizistan", "Laos", "Mongolie", "Népal", "Ouzbékistan", "Tadjikistan", "Thaïlande", "Turquie", "Vietnam"]],
  ["Amérique centrale", ["Belize", "Costa Rica", "Guatemala", "Honduras", "Nicaragua", "Panama", "Salvador"]],
  ["Amérique du Sud", ["Argentine", "Bolivie", "Brésil", "Chili", "Colombie", "Équateur", "Guyane", "Paraguay", "Pérou", "Suriname", "Uruguay", "Venezuela"]],
  ["Amérique du Nord", ["Canada", "États-Unis", "Mexique", "USA"]],
  ["Europe", ["Albanie", "Allemagne", "Autriche", "Belgique", "Bosnie-Herzégovine", "Bulgarie", "Croatie", "Danemark", "Espagne", "France", "Grèce", "Hongrie", "Irlande", "Islande", "Italie", "Kosovo", "Macédoine du Nord", "Monténégro", "Norvège", "Pays-Bas", "Pologne", "Portugal", "Roumanie", "Royaume-Uni", "Serbie", "Slovénie", "Suède", "Suisse"]],
];
const OTHER_PLACES = "Autres lieux";

// « Fitz Roy, Argentine » → { place: "Fitz Roy", country: "Argentine" }
function splitLocation(location) {
  const parts = String(location || "").split(",").map((part) => part.trim()).filter(Boolean);
  const country = parts.pop() || "";
  return { place: parts.join(", "), country };
}

function continentOf(country) {
  const key = slugify(country);
  const match = CONTINENTS.find(([, countries]) => countries.some((c) => slugify(c) === key));
  return match ? match[0] : OTHER_PLACES;
}

let allPhotos = [];
let sizes = [];
let selectedContinent = "";
let visiblePhotos = [];
let currentIndex = -1;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function isAvailable(photo) {
  return photo.remaining_large > 0 || photo.remaining_10x15 > 0;
}

const SMALL_FORMAT_TOTAL = 5; // même total que PETIT_TOTAL dans reservation/core.py

function setAvailabilityText(el, remaining, total, { groupEl, label, etat } = {}) {
  const soldOut = remaining <= 0;
  // Avec un libellé (liste de la fiche) : « Grands formats : 1/1 » ; sans libellé (fenêtre de commande) : « 1/1 disponible ».
  const text = soldOut
    ? ReservationLogic.libelleEtat(etat)
    : label ? `${remaining}/${total}` : `${remaining}/${total} disponible${remaining > 1 ? "s" : ""}`;
  el.textContent = label ? `${label} : ${text}` : text;
  el.classList.toggle("is-sold-out", soldOut);
  if (groupEl) groupEl.classList.toggle("is-sold-out", soldOut);
}

async function loadData() {
  const [photosRes, sizesRes] = await Promise.all([
    fetch("data/photos.json", { cache: "no-store" }),
    fetch("data/sizes.json", { cache: "no-store" }),
  ]);
  const hiddenChapters = window.CONFIG.HIDDEN_CHAPTERS || [];
  allPhotos = (await photosRes.json()).filter((photo) => !hiddenChapters.includes(photo.chapter));
  sizes = await sizesRes.json();
}

// Continent d'une photo, ou "" si son lieu n'est pas renseigné.
function photoContinent(photo) {
  const { country } = splitLocation(photo.location);
  return country ? continentOf(country) : "";
}

function placeOptionHtml(value, name) {
  return `<button type="button" class="place-option" role="option" tabindex="-1" data-value="${escapeHtml(value)}" aria-selected="${value === selectedContinent}">${escapeHtml(name)}</button>`;
}

function populateFilters() {
  const present = new Set(allPhotos.map(photoContinent));
  const continents = [...CONTINENTS.map(([name]) => name), OTHER_PLACES]
    .filter((continent) => present.has(continent)); // un continent sans photo n'est pas affiché
  placeList.innerHTML = placeOptionHtml("", "Tous les lieux")
    + continents.map((continent) => placeOptionHtml(continent, continent)).join("");
}

const placeOptions = () => [...placeList.querySelectorAll(".place-option")];

function openPlaceList() {
  placeList.hidden = false;
  filterLocation.setAttribute("aria-expanded", "true");
  // La liste s'ouvre sous le bouton ; si elle sort de l'écran, elle s'aligne sur son bord droit.
  placeList.classList.remove("is-flipped");
  if (placeList.getBoundingClientRect().right > document.documentElement.clientWidth - 8) placeList.classList.add("is-flipped");
  const current = placeOptions().find((option) => option.dataset.value === selectedContinent) || placeOptions()[0];
  if (current) current.focus({ preventScroll: true });
}

function closePlaceList({ restoreFocus = false } = {}) {
  if (placeList.hidden) return;
  placeList.hidden = true;
  filterLocation.setAttribute("aria-expanded", "false");
  if (restoreFocus) filterLocation.focus({ preventScroll: true });
}

function selectPlace(option) {
  selectedContinent = option.dataset.value;
  placeOptions().forEach((o) => o.setAttribute("aria-selected", String(o === option)));
  placeValue.textContent = selectedContinent ? `Lieu : ${selectedContinent}` : "Lieu";
  filterLocation.classList.toggle("is-filtered", Boolean(selectedContinent));
  closePlaceList({ restoreFocus: true });
  applyFilters();
}

function onPlaceKeydown(event) {
  if (placeList.hidden) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openPlaceList();
    }
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    closePlaceList({ restoreFocus: true });
    return;
  }
  if (event.key === "Tab") {
    closePlaceList({ restoreFocus: true });
    return;
  }
  const options = placeOptions();
  const index = options.indexOf(document.activeElement);
  const target = {
    ArrowDown: Math.min(index + 1, options.length - 1),
    ArrowUp: Math.max(index - 1, 0),
    Home: 0,
    End: options.length - 1,
  }[event.key];
  if (target === undefined) return;
  event.preventDefault();
  options[target].focus();
}

function applyFilters() {
  visiblePhotos = allPhotos.filter((photo) => !selectedContinent || photoContinent(photo) === selectedContinent);
  visiblePhotos.sort((a, b) => chapterOrder(a) - chapterOrder(b));
  renderGrid();
}

// Vignette : le pays est seul sur la dernière ligne.
function thumbLocationHtml(location) {
  const { place, country } = splitLocation(location);
  if (!country) return "";
  return `<span class="thumb-location">${place ? `<span class="thumb-place">${escapeHtml(place)}</span>` : ""}<span class="thumb-country">${escapeHtml(country)}</span></span>`;
}

function thumbHtml(photo, index) {
  return `
    <button class="thumb" data-index="${index}">
      <img src="${escapeHtml(photo.image)}" alt="${escapeHtml(photo.title)}" loading="lazy">
      <span class="thumb-overlay">
        <span class="thumb-name">${escapeHtml(photo.title)}</span>
        ${thumbLocationHtml(photo.location)}
      </span>
    </button>
  `;
}

function renderGrid() {
  emptyState.hidden = visiblePhotos.length > 0;

  const showSelection = window.CONFIG.SHOW_SELECTION !== false;
  const featuredEntries = visiblePhotos
    .map((photo, index) => ({ photo, index }))
    .filter(({ photo }) => showSelection && photo.featured);

  const chaptersPresent = [...new Set(visiblePhotos.map(chapterLabel))];
  const navLabels = [...(featuredEntries.length ? ["Selection"] : []), ...chaptersPresent];
  chapterNav.hidden = navLabels.length < 2;
  chapterNav.innerHTML = navLabels.map((label) => `<a href="#chapter-${slugify(label)}"${label === "Selection" ? ' class="chapter-nav-featured"' : ""}>${escapeHtml(label)}</a>`).join("");

  let html = "";

  if (featuredEntries.length) {
    html += `<section class="chapter-section" id="chapter-selection"><h2 class="chapter-title chapter-title-featured">Selection</h2><div class="grid">`;
    html += featuredEntries.map(({ photo, index }) => thumbHtml(photo, index)).join("");
    html += "</div></section>";
  }

  let currentChapter = null;
  visiblePhotos.forEach((photo, index) => {
    const label = chapterLabel(photo);
    if (label !== currentChapter) {
      if (currentChapter !== null) html += "</div></section>";
      html += `<section class="chapter-section" id="chapter-${slugify(label)}"><h2 class="chapter-title">${escapeHtml(label)}</h2><div class="grid">`;
      currentChapter = label;
    }
    html += thumbHtml(photo, index);
  });
  if (currentChapter !== null) html += "</div></section>";

  gridContainer.innerHTML = html;
}

// « 30x20 » → « 30 × 20 cm »
const sizeLabel = (label) => `${String(label).replace(/\s*[x×]\s*/i, " × ")} cm`;

// Une ligne par format : le format, ce que contient le prix (en discret), puis le prix.
function sizeRow(size) {
  return `<tr><td class="size-name">${escapeHtml(sizeLabel(size.size_label))}</td>`
    + `<td class="size-detail"><span>${size.donation} € de don</span> <span>~${size.technical_fee} € de frais</span></td>`
    + `<td class="size-price">${size.price} €</td></tr>`;
}

function poolState(photo, pool) {
  const large = pool === "large";
  return ReservationLogic.etatPool({
    restant: large ? photo.remaining_large : photo.remaining_10x15,
    en_attente: (large ? photo.en_attente_large : photo.en_attente_petit) || 0,
  });
}

function renderSizesTable(photo) {
  const largeRows = sizes.filter((s) => s.category === "grand format").map(sizeRow);
  sizesTableLarge.innerHTML = largeRows.join("");
  setAvailabilityText(availLargeModal, photo.remaining_large, photo.edition_size, { groupEl: formatGroupLarge, etat: poolState(photo, "large") });

  const small = sizes.find((s) => s.size_label === "10x15");
  sizesTableSmall.innerHTML = small ? sizeRow(small) : "";
  setAvailabilityText(availSmallModal, photo.remaining_10x15, SMALL_FORMAT_TOTAL, { groupEl: formatGroupSmall, etat: poolState(photo, "small") });
}

// Description repliée sur 3 lignes ; le bouton n'apparaît que si le texte déborde.
let collapseTimer = null;
const VOLET_MS = 380; // doit rester égal à --volet-duree (css)

// Nombre de lignes affichées quand le texte est replié (voir --lignes-replie en css).
const collapsedLines = () => (window.matchMedia("(max-width: 767px)").matches ? 2 : 3);
const lineHeightPx = (el) => parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.38;

// Chaque retour à la ligne du texte ouvre un paragraphe : l'espace entre paragraphes se distingue de l'interligne.
const paragraphsHtml = (text) => String(text || "").split(/\n+/).map((part) => part.trim()).filter(Boolean)
  .map((part) => `<p>${escapeHtml(part)}</p>`).join("");

// Téléphone en portrait : quand le bandeau monte, la photo monte aussi pour rester visible au-dessus de lui
// (elle ne dépasse pas le haut de la zone photo : le numéro et la croix restent à leur place).
const imageWrap = overlayImage.parentElement;

// Petite loupe au survol de la photo (souris seulement, voir .zoom-hint en css) : collée au coin haut droit de l'image.
const zoomHint = document.getElementById("zoom-hint");
function placeZoomHint() {
  const wrapRect = imageWrap.getBoundingClientRect();
  const imgRect = overlayImage.getBoundingClientRect();
  if (!imgRect.width) return;
  const size = zoomHint.offsetWidth || 34;
  zoomHint.style.left = `${imgRect.right - wrapRect.left - size - 12}px`;
  zoomHint.style.top = `${imgRect.top - wrapRect.top + 12}px`;
}
overlayImage.addEventListener("mouseenter", placeZoomHint);
overlayImage.addEventListener("load", placeZoomHint);
if ("ResizeObserver" in window) new ResizeObserver(placeZoomHint).observe(overlayImage);

function shiftPhoto(sheetHeight) {
  let shift = 0;
  if (sheetHeight > 0 && window.matchMedia("(max-width: 767px)").matches && !landscapePhone.matches) {
    const stageTop = document.querySelector(".overlay-stage").getBoundingClientRect().top;
    // positions naturelles (offsetTop ignore la translation en cours)
    const imgTop = stageTop + imageWrap.offsetTop + overlayImage.offsetTop;
    const imgBottom = imgTop + overlayImage.offsetHeight;
    const sheetTop = cartoucheSlot.getBoundingClientRect().bottom - sheetHeight;
    shift = Math.min(Math.max(imgBottom - (sheetTop - 8), 0), Math.max(imgTop - stageTop - 4, 0));
  }
  imageWrap.style.transform = shift ? `translateY(${-shift}px)` : "";
}

// Taille du texte (réglage de l'iPhone) : le bandeau normal est calculé pour 2 lignes de texte et une ligne de lieu
// (voir --cartouche-hauteur en css) ; on lui donne les interlignes réels.
const overlayMetaEl = document.getElementById("overlay-meta");
function syncTypeMetrics() {
  const root = document.documentElement.style;
  const descLh = parseFloat(getComputedStyle(overlayDescription).lineHeight);
  const metaFs = parseFloat(getComputedStyle(overlayMetaEl).fontSize);
  if (descLh) root.setProperty("--desc-lh", `${descLh}px`);
  if (metaFs) root.setProperty("--meta-lh", `${metaFs * 1.2}px`);
}

// Remise à l'état replié, sans animation (changement de photo, redimensionnement, fin de fermeture animée).
function collapseDescription() {
  syncTypeMetrics();
  shiftPhoto(0);
  clearTimeout(collapseTimer);
  overlayCartouche.style.height = "";
  overlayCartouche.style.maxHeight = "";
  overlayDescription.style.maxHeight = "";
  overlayDescription.classList.remove("is-animating");
  overlayDescription.classList.add("is-collapsed");
  overlayCartouche.classList.remove("is-expanded", "is-closing", "has-more");
  overlayCartouche.scrollTop = 0;
  overlayMore.scrollTop = 0;
  overlayAvailability.style.opacity = ""; // restes d'un geste (voir renderSheet)
  overlayStrip.style.opacity = "";
  descriptionToggle.hidden = true;
  descriptionToggle.textContent = "Lire la suite";
  descriptionToggle.setAttribute("aria-expanded", "false");
  refreshDescriptionToggle(); // mesure immédiate : la fiche est déjà affichée (voir openDetail)
}

// Ouverture : le volet grandit vers le haut ET le texte se déroule à la même vitesse (mêmes durée et courbe) :
// rien ne saute, le bouton descend avec le texte.
function expandVolet() {
  clearTimeout(collapseTimer);
  const clampPx = overlayDescription.offsetHeight;
  const startHeight = overlayCartouche.offsetHeight;
  overlayCartouche.style.height = `${startHeight}px`;
  overlayDescription.classList.add("is-animating");
  overlayDescription.classList.remove("is-collapsed");
  overlayDescription.style.maxHeight = `${clampPx}px`;
  const fullPx = overlayDescription.scrollHeight; // hauteur du texte complet
  overlayCartouche.classList.add("is-expanded");
  const target = Math.min(startHeight + (fullPx - clampPx), window.innerHeight * 0.62);
  void overlayCartouche.offsetHeight; // le navigateur enregistre l'état de départ
  overlayDescription.style.maxHeight = `${fullPx}px`;
  overlayCartouche.style.height = `${target}px`;
  collapseTimer = setTimeout(() => {
    overlayDescription.style.maxHeight = "";
    overlayDescription.classList.remove("is-animating");
  }, VOLET_MS + 40);
}

// Fermeture : le volet redescend ET le texte se replie ensemble, l'ombre s'estompe ; la remise à l'état
// replié (invisible) n'a lieu qu'à la fin.
function collapseVoletAnimated(onDone) {
  shiftPhoto(0);
  clearTimeout(collapseTimer);
  const fullPx = overlayDescription.offsetHeight;
  overlayDescription.classList.add("is-animating");
  overlayDescription.style.maxHeight = `${fullPx}px`;
  overlayCartouche.classList.add("is-closing");
  void overlayDescription.offsetHeight;
  overlayDescription.style.maxHeight = `${collapsedLines() * lineHeightPx(overlayDescription)}px`;
  overlayCartouche.style.height = `${cartoucheSlot.offsetHeight}px`;
  overlayMore.scrollTo({ top: 0, behavior: "smooth" });
  collapseTimer = setTimeout(() => {
    collapseDescription();
    if (onDone) onDone();
  }, VOLET_MS + 40);
}

// Le bouton doit toujours exister quand le texte est coupé : on le recalcule aussi quand la fenêtre change
// de taille (rotation du téléphone) ou quand les polices finissent de charger (le texte se reflue).
function refreshDescriptionToggle() {
  if (overlay.hidden || !overlayDescription.classList.contains("is-collapsed")) return;
  const truncated = overlayDescription.scrollHeight - overlayDescription.clientHeight > lineHeightPx(overlayDescription) * 0.6;
  descriptionToggle.hidden = !truncated;
  overlayDescription.classList.toggle("is-truncated", truncated); // la dernière ligne s'estompe
}

// Texte déplié : l'ombre au-dessus de la bande de commande ne s'affiche que s'il reste du texte à faire défiler.
function updateScrollHint() {
  const more = overlayCartouche.classList.contains("is-expanded")
    && overlayMore.scrollHeight - overlayMore.scrollTop - overlayMore.clientHeight > 4;
  overlayCartouche.classList.toggle("has-more", more);
}
overlayMore.addEventListener("scroll", updateScrollHint, { passive: true });
if ("ResizeObserver" in window) {
  const hintObserver = new ResizeObserver(updateScrollHint);
  hintObserver.observe(overlayCartouche);
  hintObserver.observe(overlayMore);
}

window.addEventListener("resize", () => {
  // La hauteur du volet est calculée pour la taille d'écran de l'ouverture : on le referme proprement.
  if (overlayCartouche.classList.contains("is-expanded")) {
    collapseDescription();
    if (landscapePhone.matches) applyMinimized(true); // en paysage, pas d'état intermédiaire : réduit ou par-dessus la photo
  }
  refreshDescriptionToggle();
});
if (document.fonts && document.fonts.ready) document.fonts.ready.then(refreshDescriptionToggle);
// Toute variation de largeur du texte (panneau Commander qui s'ouvre ou se ferme, rotation, redimensionnement)
// peut changer le nombre de lignes : le bouton « Lire la suite » est recalculé en conséquence.
if ("ResizeObserver" in window) new ResizeObserver(() => refreshDescriptionToggle()).observe(overlayDescription);

function renderDetail(photo) {
  overlayPosition.textContent = `${photo.reference} · ${currentIndex + 1} / ${visiblePhotos.length}`;

  overlayImage.src = photo.image;
  overlayImage.alt = photo.title;
  overlayTitle.textContent = photo.title;
  overlayDescription.innerHTML = paragraphsHtml(photo.description);
  collapseDescription();

  // Lieu — date.
  const metaLine = [photo.location, formatDateFr(photo.shot_date)].filter(Boolean).join(" — ");
  overlayMeta.textContent = metaLine;
  overlayMeta.hidden = !metaLine;

  renderSizesTable(photo);
  const associations = window.CONFIG.ASSOCIATIONS || [];
  const links = associations.map((a) => `<a href="${escapeHtml(a.url)}" target="_blank" rel="noopener">${escapeHtml(a.name)}</a>`);
  associationMention.innerHTML = links.length
    ? `Bénéfices reversés à l'association de votre choix : ${links.join(" ou ")}.`
    : "";

  const available = isAvailable(photo);
  overlayAvailability.hidden = !available;
  setAvailabilityText(availLarge, photo.remaining_large, photo.edition_size, { label: "Grands formats", etat: poolState(photo, "large") });
  setAvailabilityText(availSmall, photo.remaining_10x15, SMALL_FORMAT_TOTAL, { label: "Petit format", etat: poolState(photo, "small") });
  ctaInterest.hidden = !available;
  badgeSoldOut.hidden = available;
  const onHold = poolState(photo, "large") === "reserve" || poolState(photo, "small") === "reserve";
  badgeSoldOut.textContent = onHold ? ReservationLogic.libelleEtat("reserve") : "Épuisé";
}

// Téléphone en paysage : la photo a besoin de toute la hauteur, le bandeau est réduit (titre seul).
// On le tire vers le haut pour lire ; en revenant en portrait, il retrouve l'état d'avant.
const landscapePhone = window.matchMedia("(orientation: landscape) and (max-height: 500px)");
let minimizedBeforeLandscape = null;

function syncLandscapeSheet() {
  if (landscapePhone.matches) {
    if (minimizedBeforeLandscape !== null) return;
    minimizedBeforeLandscape = overlayCartouche.classList.contains("is-minimized");
    setMinimized(true);
  } else if (minimizedBeforeLandscape !== null) {
    const restore = minimizedBeforeLandscape;
    minimizedBeforeLandscape = null;
    setMinimized(restore);
  }
}
landscapePhone.addEventListener("change", () => { if (!overlay.hidden) syncLandscapeSheet(); });

// Page derrière la fiche : bloquée (comportement normal du site).
// ESSAI, seulement avec ?essai à la fin de l'adresse ET sur écran tactile : la page reste libre de défiler sous la fiche
// (qui est en position fixe et ne bouge pas). Safari ne replie sa barre d'outils que si la PAGE défile : un glissement
// vertical sur la photo la réduit. À la fermeture, la galerie retrouve exactement sa position.
const essaiBarre = new URLSearchParams(location.search).has("essai");
let pageLibre = false;
let savedScroll = 0;

// ?essai : sur iOS, un défilement qui commence alors que le texte est tout en haut ou tout en bas est passé à la PAGE
// derrière (« chaînage » du défilement) : on perdait le texte en cours de lecture. Astuce connue : on ne laisse jamais le
// texte pile en butée au moment où le doigt se pose (1 px d'écart) ; le geste reste alors dans le texte jusqu'au bout.
if (essaiBarre) {
  overlayMore.addEventListener("touchstart", () => {
    const max = overlayMore.scrollHeight - overlayMore.clientHeight;
    if (max <= 2) return; // texte qui tient en entier : rien à défiler ici, le geste va à la page (la barre se replie)
    if (overlayMore.scrollTop <= 0) overlayMore.scrollTop = 1;
    else if (overlayMore.scrollTop >= max - 1) overlayMore.scrollTop = max - 1;
  }, { passive: true });
}

function lockPage() {
  if (pageLibre) return;
  if (essaiBarre && window.matchMedia("(pointer: coarse)").matches) {
    // La fiche devient le contenu même de la page (voir html.fiche-page en css) : la galerie est retirée le temps
    // de l'ouverture, et la page ne dépasse de l'écran que de la hauteur de la barre de Safari.
    pageLibre = true;
    savedScroll = window.scrollY;
    document.documentElement.classList.add("fiche-page");
    window.scrollTo(0, 0);
    return;
  }
  document.body.style.overflow = "hidden";
}

function unlockPage() {
  document.body.style.overflow = "";
  if (!pageLibre) return;
  pageLibre = false;
  document.documentElement.classList.remove("fiche-page"); // la galerie revient avant qu'on y replace le défilement
  window.scrollTo(0, savedScroll);
}

function openDetail(index) {
  currentIndex = index;
  const photo = visiblePhotos[index];
  if (!photo) return;

  imageWrap.style.transition = "none"; // la photo repart de sa place, sans glissement
  imageWrap.style.transform = "";
  void imageWrap.offsetHeight;
  imageWrap.style.transition = "";

  // La fiche est affichée AVANT d'être remplie : le texte peut alors être mesuré tout de suite
  // (bouton « Lire la suite » si la description est coupée).
  overlay.hidden = false;
  document.documentElement.classList.add("fiche-ouverte"); // fond de page sombre derrière la barre translucide de Safari
  renderDetail(photo);
  syncLandscapeSheet();
  preloadNeighbours(index);

  lockPage();
  requestAnimationFrame(() => overlay.classList.add("is-open"));
}

function closeDetail() {
  if (!requestModal.hidden) closeRequestModal();
  navigationToken++;
  removeGhosts();
  overlayImage.classList.remove("is-entering");
  overlayCartouche.classList.remove("is-changing");
  overlay.classList.remove("is-open", "is-immersive");
  unlockPage();
  currentIndex = -1;
  setTimeout(() => {
    overlay.hidden = true;
    if (currentIndex === -1) document.documentElement.classList.remove("fiche-ouverte"); // (pas si une autre fiche vient de s'ouvrir)
  }, OVERLAY_TRANSITION_MS);
}

// Précharge et décode une photo : elle s'affichera sans saccade ni changement de taille visible.
const preloaded = new Map();
function preloadImage(url) {
  if (!preloaded.has(url)) {
    const img = new Image();
    img.src = url;
    preloaded.set(url, img.decode().catch(() => {}));
  }
  return preloaded.get(url);
}

function preloadNeighbours(index) {
  for (const delta of [1, -1]) {
    const photo = visiblePhotos[(index + delta + visiblePhotos.length) % visiblePhotos.length];
    if (photo) preloadImage(photo.image);
  }
}

const FADE_MS = 190;   // le texte disparaît jusqu'au noir (voir css : .is-changing)
const CROSSFADE_MS = 320; // la photo se fond dans la suivante
let navigationToken = 0;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Copie « fantôme » de la photo affichée, posée exactement au même endroit : elle disparaît en fondu
// pendant que la nouvelle apparaît, sans jamais laisser l'écran vide.
function makeGhost() {
  const wrap = overlayImage.parentElement;
  const wrapRect = wrap.getBoundingClientRect();
  const imgRect = overlayImage.getBoundingClientRect();
  const ghost = document.createElement("img");
  ghost.className = "overlay-ghost";
  ghost.alt = "";
  ghost.src = overlayImage.currentSrc || overlayImage.src;
  ghost.style.left = `${imgRect.left - wrapRect.left}px`;
  ghost.style.top = `${imgRect.top - wrapRect.top}px`;
  ghost.style.width = `${imgRect.width}px`;
  ghost.style.height = `${imgRect.height}px`;
  wrap.appendChild(ghost);
  return ghost;
}

function removeGhosts() {
  document.querySelectorAll(".overlay-ghost").forEach((ghost) => ghost.remove());
}

// Photo suivante ou précédente : le texte passe au noir, la photo se fond dans la suivante (fondu enchaîné).
async function showNext(direction) {
  if (currentIndex === -1) return;
  if (!requestModal.hidden) closeRequestModal(); // le panneau Commander est lié à la photo affichée
  const token = ++navigationToken;
  const nextIndex = (currentIndex + direction + visiblePhotos.length) % visiblePhotos.length;
  const next = visiblePhotos[nextIndex];

  // 1. Le texte disparaît jusqu'au noir. Pendant ce temps la photo suivante est chargée et décodée :
  //    l'ancienne reste visible, jamais d'écran vide.
  const expanded = overlayCartouche.classList.contains("is-expanded");
  overlayCartouche.classList.add("is-changing");
  const preload = preloadImage(next.image);
  await wait(FADE_MS);
  if (token !== navigationToken || currentIndex === -1) return;

  // 2. Un volet ouvert se referme maintenant, texte invisible : rien ne bouge sous les yeux.
  if (expanded) {
    overlayCartouche.style.height = `${cartoucheSlot.offsetHeight}px`;
    shiftPhoto(0); // la photo redescend avec le bandeau
    await wait(400);
  }
  await preload;
  if (token !== navigationToken || currentIndex === -1) return;

  // 3. Tout ce qui suit est synchrone : aucune image intermédiaire n'est affichée.
  removeGhosts();
  const ghost = makeGhost();
  overlayImage.classList.add("is-entering"); // la nouvelle photo démarre invisible
  currentIndex = nextIndex;
  renderDetail(next);
  void ghost.offsetWidth; // le navigateur enregistre l'état de départ

  try { await overlayImage.decode(); } catch (error) { /* déjà affichable */ }
  if (token !== navigationToken) { ghost.remove(); overlayImage.classList.remove("is-entering"); return; }

  // 4. Fondu enchaîné : l'ancienne disparaît, la nouvelle apparaît, le texte revient.
  overlayImage.classList.remove("is-entering");
  ghost.classList.add("is-leaving");
  overlayCartouche.classList.remove("is-changing");
  setTimeout(() => ghost.remove(), CROSSFADE_MS + 60);
  preloadNeighbours(nextIndex);
}

const RESERVATION_TIMEOUT_MS = 15000;
let reservationPhoto = null;
let reservationOpenedAt = 0;
let reservationKey = "";
let reservationBusy = false;

function reservationApi() {
  return (window.CONFIG.RESERVATION_API_URL || "").replace(/\/+$/, "");
}

async function rafraichirDisponibilites() {
  const api = reservationApi();
  if (!api) return;
  try {
    const res = await fetch(`${api}/disponibilites`, { cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (!res.ok) return;
    const dispo = await res.json();
    if (!dispo || typeof dispo !== "object" || Array.isArray(dispo)) return;
    // Mise à jour en place : visiblePhotos garde les mêmes objets que allPhotos.
    allPhotos.forEach((photo) => Object.assign(photo, ReservationLogic.appliquerDisponibilites(photo, dispo)));
    if (currentIndex !== -1 && visiblePhotos[currentIndex]) renderDetail(visiblePhotos[currentIndex]);
  } catch (error) {
    // Réseau, délai ou réponse invalide : on garde les valeurs de photos.json.
  }
}

function fillReservationDonations() {
  const associations = window.CONFIG.ASSOCIATIONS || [];
  reservationDonation.innerHTML = '<option value="">Choisir…</option>' +
    associations.map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)}</option>`).join("");
}

function fillReservationFormats(photo) {
  const formats = ReservationLogic.formatsDisponibles(photo, sizes);
  const previous = reservationFormat.value;
  reservationFormat.innerHTML = formats.map((f) => `<option value="${escapeHtml(f)}">${escapeHtml(f)}</option>`).join("");
  if (formats.includes(previous)) reservationFormat.value = previous;
  const none = formats.length === 0;
  reservationForm.hidden = none || !reservationResult.hidden;
  if (none && reservationResult.hidden) {
    const etat = poolState(photo, "large") === "reserve" || poolState(photo, "small") === "reserve" ? "reserve" : "epuise";
    showReservationResult(ReservationLogic.libelleEtat(etat) + ".");
  }
}

function showReservationResult(text, { mailto } = {}) {
  reservationResult.textContent = text;
  if (mailto) {
    const link = document.createElement("a");
    link.href = mailto;
    link.textContent = "nous écrire";
    reservationResult.append(" Vous pouvez aussi ", link, ".");
  }
  reservationResult.hidden = false;
}

function showReservationError(text, mailto) {
  reservationError.textContent = text;
  if (mailto) {
    const link = document.createElement("a");
    link.href = mailto;
    link.textContent = "nous écrire";
    reservationError.append(" Vous pouvez aussi ", link, ".");
  }
  reservationError.hidden = false;
}

function resetReservationForm() {
  reservationForm.reset();
  reservationForm.hidden = true;
  reservationResult.hidden = true;
  reservationResult.textContent = "";
  reservationError.hidden = true;
  reservationError.textContent = "";
  reservationForm.querySelectorAll("[data-erreur]").forEach((el) => { el.hidden = true; el.textContent = ""; });
  reservationSubmit.disabled = false;
  reservationBusy = false;
}

function readReservationForm() {
  const data = new FormData(reservationForm);
  return {
    format: data.get("format") || "",
    don: data.get("don") || "",
    nom: String(data.get("nom") || "").trim(),
    email: String(data.get("email") || "").trim(),
    telephone: String(data.get("telephone") || "").trim(),
    message: String(data.get("message") || "").trim(),
    consentement: data.get("consentement") === "on",
    piege: String(data.get("piege") || ""),
  };
}

function openRequestModal() {
  const photo = visiblePhotos[currentIndex];
  if (!photo) return;
  resetReservationForm();
  if (reservationApi()) {
    tallyIframe.hidden = true;
    reservationPhoto = photo;
    reservationOpenedAt = Date.now();
    reservationKey = ReservationLogic.nouvelleCle();
    fillReservationDonations();
    fillReservationFormats(photo);
    rafraichirDisponibilites().then(() => {
      if (!requestModal.hidden && reservationPhoto === photo && reservationResult.hidden) fillReservationFormats(photo);
    });
  } else {
    tallyIframe.hidden = false;
    const params = new URLSearchParams({
      alignLeft: "1",
      hideTitle: "1",
      transparentBackground: "1",
      photo_reference: photo.reference,
      photo_title: photo.title,
    });
    tallyIframe.src = `https://tally.so/embed/${window.CONFIG.TALLY_FORM_ID}?${params.toString()}`;
  }
  requestModal.hidden = false;
  if (drawerMode()) overlay.classList.add("order-open"); // la photo se recentre dans l'espace restant à gauche
  void requestModal.offsetWidth; // le navigateur enregistre l'état de départ de l'animation
  requestModal.classList.add("is-open");
}

function closeRequestModal() {
  requestModal.classList.remove("is-open");
  overlay.classList.remove("order-open");
  setTimeout(() => {
    requestModal.hidden = true;
    tallyIframe.src = "";
    reservationPhoto = null;
    resetReservationForm();
  }, drawerMode() ? DRAWER_TRANSITION_MS : MODAL_TRANSITION_MS);
}

async function submitReservation(event) {
  event.preventDefault();
  if (reservationBusy || !reservationPhoto) return;
  const photo = reservationPhoto;
  const values = readReservationForm();
  const verdict = ReservationLogic.validerFormulaire(values);
  reservationError.hidden = true;
  reservationForm.querySelectorAll("[data-erreur]").forEach((el) => {
    const message = verdict.erreurs[el.dataset.erreur];
    el.textContent = message || "";
    el.hidden = !message;
  });
  if (!verdict.ok) return;

  reservationBusy = true;
  reservationSubmit.disabled = true;
  const mailto = ReservationLogic.lienMailto(window.CONFIG.CONTACT_EMAIL, photo, values);
  try {
    const res = await fetch(`${reservationApi()}/reserver`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        photo: photo.reference, format: values.format, don: values.don, nom: values.nom, email: values.email,
        telephone: values.telephone, message: values.message, consentement: true, piege: values.piege, cle: reservationKey,
        duree_saisie_ms: Date.now() - reservationOpenedAt,
      }),
      signal: AbortSignal.timeout(RESERVATION_TIMEOUT_MS),
    });
    let body = null;
    try { body = await res.json(); } catch (error) { body = null; }
    if (res.status === 201 && body && body.id) {
      reservationForm.hidden = true;
      showReservationResult(ReservationLogic.messageSucces(body));
      rafraichirDisponibilites();
      return;
    }
    if (res.status === 409 && body && body.code === "indisponible") {
      showReservationError("Cet exemplaire vient d'être réservé.");
      await rafraichirDisponibilites();
      if (reservationPhoto === photo) fillReservationFormats(photo);
    } else if (res.status === 409 && body && body.code === "collision") {
      showReservationError("Réessayez dans un instant.");
    } else if (res.status === 429) {
      showReservationError("Trop de demandes, réessayez plus tard.");
    } else if (res.status === 400 && body && body.code === "trop_rapide") {
      showReservationError("Merci de réessayer dans un instant.");
    } else {
      showReservationError("La réservation n'a pas pu être enregistrée. Réessayez plus tard.", mailto);
    }
  } catch (error) {
    showReservationError("Nous n'avons pas pu confirmer l'enregistrement. Vérifiez votre boîte email avant de réessayer.", mailto);
  } finally {
    reservationBusy = false;
    reservationSubmit.disabled = false;
  }
}

gridContainer.addEventListener("click", (event) => {
  const thumb = event.target.closest(".thumb");
  if (thumb) openDetail(Number(thumb.dataset.index));
});

filterLocation.addEventListener("click", () => {
  if (placeList.hidden) openPlaceList();
  else closePlaceList();
});
placeList.addEventListener("click", (event) => {
  const option = event.target.closest(".place-option");
  if (option) selectPlace(option);
});
filterLocation.parentElement.addEventListener("keydown", onPlaceKeydown);
// Un clic (ou un toucher) en dehors du menu le referme.
document.addEventListener("click", (event) => {
  if (!event.target.closest(".place-filter")) closePlaceList();
});

document.getElementById("overlay-close").addEventListener("click", closeDetail);
document.getElementById("arrow-prev").addEventListener("click", () => showNext(-1));
document.getElementById("arrow-next").addEventListener("click", () => showNext(1));
overlay.addEventListener("click", (event) => {
  if (event.target === overlay) closeDetail();
});

// Poignée : réduit le bandeau à une fine barre (titre + Commander) pour laisser toute la place à la photo.
// Le choix est conservé d'une photo à l'autre.
function applyMinimized(minimize) {
  overlayCartouche.classList.toggle("is-minimized", minimize);
  cartoucheSlot.classList.toggle("is-minimized", minimize);
  cartoucheHandle.setAttribute("aria-expanded", String(!minimize));
  cartoucheHandle.setAttribute("aria-label", minimize ? "Afficher le bandeau" : "Réduire le bandeau");
}

function setMinimized(minimize) {
  if (minimize && overlayCartouche.classList.contains("is-expanded")) setExpanded(false, () => applyMinimized(true));
  else applyMinimized(minimize);
}

// Volet de texte : déplie ou replie le texte (bouton « Lire la suite » ou geste du doigt).
function setExpanded(expand, onDone) {
  if (expand) expandVolet();
  else collapseVoletAnimated(onDone);
  descriptionToggle.textContent = expand ? "Réduire" : "Lire la suite";
  descriptionToggle.setAttribute("aria-expanded", String(expand));
}

cartoucheHandle.addEventListener("click", () => {
  if (landscapePhone.matches) toggleLandscapeSheet();
  else setMinimized(!overlayCartouche.classList.contains("is-minimized"));
});

// Balayage horizontal sur la photo : photo suivante ou précédente.
let swipeStart = null;
const stage = document.querySelector(".overlay-stage");

// Un toucher sur la photo fait disparaître tout le reste (numéro, croix, flèches, bandeau) : la photo seule, en grand.
// Un second toucher ramène tout. Le mode reste actif d'une photo à l'autre (balayage ou flèches du clavier).
function setImmersive(on) {
  if (on === overlay.classList.contains("is-immersive")) return;
  if (on && overlayCartouche.classList.contains("is-expanded")) collapseDescription(); // le texte déplié se replie d'abord
  overlay.classList.toggle("is-immersive", on);
}
stage.addEventListener("click", (event) => {
  if (event.target.closest("button")) return; // flèches
  if (!requestModal.hidden) return;           // panneau Commander ouvert
  setImmersive(!overlay.classList.contains("is-immersive"));
});
stage.addEventListener("touchstart", (event) => {
  swipeStart = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
}, { passive: true });
stage.addEventListener("touchend", (event) => {
  if (!swipeStart) return;
  const dx = event.changedTouches[0].clientX - swipeStart.x;
  const dy = event.changedTouches[0].clientY - swipeStart.y;
  swipeStart = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) showNext(dx < 0 ? 1 : -1);
}, { passive: true });

// « Lire la suite » : le volet glisse vers le haut ; le texte garde exactement le même style, seules plus de lignes apparaissent.
descriptionToggle.addEventListener("click", () => {
  if (landscapePhone.matches) toggleLandscapeSheet();
  else setExpanded(overlayDescription.classList.contains("is-collapsed"));
});

// Écran tactile : pas de « Lire la suite » ; toucher le texte qui s'estompe le déplie. Le toucher arrive sur le calque
// transparent posé sur le texte replié (voir .text-drag-layer en css ; absent sur ordinateur et une fois déplié).
document.getElementById("text-drag-layer").addEventListener("click", () => {
  if (!overlayDescription.classList.contains("is-collapsed") || descriptionToggle.hidden) return;
  if (Date.now() < sheetLockedUntil) return;
  const drag = prepareHighDrag(true); // même mécanique que le geste : texte entier, tirages, photo qui monte
  if (!drag) return;
  drag.h = drag.lo;
  settleSheet(drag, true);
});


// Geste vertical sur le bandeau : il suit le doigt entre deux crans voisins (réduit ↔ normal ↔ texte complet),
// puis s'aimante au cran le plus proche (ou au suivant si le geste est vif).
//  - « bas » : réduit ↔ normal. La hauteur de l'emplacement suit le doigt, le bandeau garde sa mise en page.
//  - « haut » : normal ↔ texte complet. Le volet grandit par-dessus la photo et le texte se révèle.
const SHEET_START_PX = 8;   // en dessous de ce déplacement, c'est un simple toucher
const SHEET_FLING = 0.4;    // px/ms : un geste vif change de cran même court
const SHEET_PART = 0.25;    // part du trajet qui suffit à changer de cran
let sheet = null;           // geste en cours : { x, y, drag, v, lastY, lastT, dead }
let sheetLockedUntil = 0;   // une animation d'aimantation est en cours
let sheetToken = 0;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

// Prépare le trajet réduit ↔ normal. Renvoie les hauteurs extrêmes et le point de départ.
function prepareLowDrag(fromMin) {
  const rootStyle = getComputedStyle(document.documentElement);
  const rem = parseFloat(rootStyle.fontSize) || 16;
  const reduit = parseFloat(rootStyle.getPropertyValue("--cartouche-reduit")) || 4; // en rem (voir css)
  const lo = Math.min(reduit * rem, window.innerHeight * 0.45);
  cartoucheSlot.classList.add("is-dragging");
  if (fromMin) { // mise en page normale dès le début : le texte se révèle à mesure que le bandeau monte
    overlayCartouche.classList.remove("is-minimized");
    cartoucheSlot.classList.remove("is-minimized");
    overlayStrip.style.opacity = "0"; // « Commander » apparaît à mesure que le bandeau monte
  }
  const hi = cartoucheSlot.offsetHeight; // hauteur normale
  overlayCartouche.style.height = `${hi}px`; // le bandeau garde sa taille, l'emplacement se découvre
  cartoucheSlot.style.height = `${fromMin ? lo : hi}px`;
  return { kind: "low", lo, hi, h0: fromMin ? lo : hi };
}

// Prépare le trajet normal ↔ texte complet (même calcul que expandVolet).
function prepareHighDrag(fromNormal, landscape = false) {
  clearTimeout(collapseTimer);
  const lo = cartoucheSlot.offsetHeight;
  cartoucheSlot.classList.add("is-dragging");
  imageWrap.style.transition = "none"; // la photo suit le bandeau sans animation pendant le geste
  if (!fromNormal) {
    overlayCartouche.classList.remove("is-closing");
    return { kind: "high", lo, hi: overlayCartouche.offsetHeight, h0: overlayCartouche.offsetHeight, landscape };
  }
  overlayDescription.classList.remove("is-collapsed");
  overlayCartouche.classList.add("is-expanded");
  overlayCartouche.style.maxHeight = "none";
  overlayCartouche.style.height = "auto";
  const natural = overlayCartouche.offsetHeight; // hauteur naturelle du bandeau déplié : texte entier, tirages
  // Un texte qui dépasse de peu le plafond habituel (62 % de l'écran) s'affiche en entier plutôt que de défiler
  // sur quelques pixels ; au-delà de 80 % de l'écran, le bandeau reste plafonné et le texte défile.
  const cap = window.innerHeight * 0.62;
  let hi = natural <= window.innerHeight * 0.8 ? natural : cap;
  overlayCartouche.style.maxHeight = hi > cap ? `${hi}px` : "";
  if (!overlayAvailability.hidden) hi = Math.max(hi, lo + 48); // texte court : le bandeau monte tout de même pour montrer les tirages
  overlayCartouche.style.height = `${lo}px`;
  if (hi <= lo + 4) { // rien de plus à révéler
    overlayDescription.classList.add("is-collapsed");
    overlayCartouche.classList.remove("is-expanded");
    overlayCartouche.style.height = "";
    overlayCartouche.style.maxHeight = "";
    cartoucheSlot.classList.remove("is-dragging");
    imageWrap.style.transition = "";
    return null;
  }
  overlayAvailability.style.opacity = "0"; // les tirages partent invisibles et apparaissent avec le mouvement
  return { kind: "high", lo, hi, h0: lo };
}

// Paysage : réduit ↔ texte par-dessus la photo (la photo ne change jamais de taille).
function prepareLandscapeDrag() {
  clearTimeout(collapseTimer);
  cartoucheSlot.classList.add("is-dragging");
  const lo = cartoucheSlot.offsetHeight; // l'emplacement garde sa hauteur de bandeau réduit
  overlayCartouche.classList.remove("is-minimized");
  cartoucheSlot.classList.remove("is-minimized");
  overlayDescription.classList.remove("is-collapsed");
  overlayCartouche.classList.add("is-expanded");
  overlayCartouche.style.height = "auto";
  const hi = overlayCartouche.offsetHeight; // hauteur du texte, plafonnée par le css (max-height)
  overlayCartouche.style.height = `${lo}px`;
  overlayAvailability.style.opacity = "0";
  return { kind: "high", lo, hi, h0: lo, landscape: true };
}

// Bouton ou poignée en paysage : le texte monte par-dessus la photo, ou redescend.
function toggleLandscapeSheet() {
  if (Date.now() < sheetLockedUntil) return;
  if (overlayCartouche.classList.contains("is-expanded")) {
    const drag = prepareHighDrag(false, true);
    drag.h = drag.hi;
    settleSheet(drag, false);
  } else {
    const drag = prepareLandscapeDrag();
    drag.h = drag.lo;
    settleSheet(drag, true);
  }
}

// fromStrip : le doigt est posé sur la bande de commande, qui ne défile pas : on peut y refermer le bandeau
// même quand le texte est défilé (poignée et titre ont disparu en haut).
function beginSheetDrag(dy, fromStrip = false) {
  const minimized = overlayCartouche.classList.contains("is-minimized");
  const expanded = overlayCartouche.classList.contains("is-expanded");
  const up = dy < 0;
  const canCollapse = !up && (fromStrip || overlayMore.scrollTop <= 0);
  if (landscapePhone.matches) {
    if (minimized) return up ? prepareLandscapeDrag() : null;
    if (expanded) return canCollapse ? prepareHighDrag(false, true) : null;
    return null;
  }
  if (minimized) return up ? prepareLowDrag(true) : null;
  if (expanded) return canCollapse ? prepareHighDrag(false) : null; // sinon le texte défile
  if (up) return prepareHighDrag(true); // sans rien de plus à révéler (texte court, tirages épuisés), le geste est refusé
  return prepareLowDrag(false);
}

function renderSheet(drag) {
  if (drag.kind === "low") {
    cartoucheSlot.style.height = `${drag.h}px`;
  } else {
    overlayCartouche.style.height = `${drag.h}px`;
    shiftPhoto(drag.h);
  }
  // Les tirages (volet qu'on lève) et la bande de commande (volet qu'on réduit) apparaissent ou s'effacent AVEC le doigt,
  // au lieu de surgir au début du geste et de disparaître après coup.
  const progress = clamp((drag.h - drag.lo) / (drag.hi - drag.lo), 0, 1);
  fadingPart(drag).style.opacity = String(progress);
}

const fadingPart = (drag) => (drag.kind === "low" ? overlayStrip : overlayAvailability);

// Relâchement : le bandeau glisse jusqu'au cran choisi (mêmes durée et courbe que les boutons).
function settleSheet(drag, toHi) {
  const token = ++sheetToken;
  cartoucheSlot.classList.remove("is-dragging");
  void overlayCartouche.offsetHeight; // le navigateur enregistre la hauteur actuelle : l'animation part de là
  imageWrap.style.transition = ""; // la photo retrouve son animation (elle rejoint sa place avec le bandeau)
  fadingPart(drag).style.opacity = toHi ? "" : "0"; // le fondu se termine en même temps que le mouvement
  sheetLockedUntil = Date.now() + VOLET_MS + 80;
  const later = (fn) => setTimeout(() => { if (token === sheetToken) fn(); }, VOLET_MS + 40);

  if (drag.kind === "low") {
    cartoucheSlot.style.height = `${toHi ? drag.hi : drag.lo}px`;
    later(() => { // état final posé d'un coup, sans animation (la hauteur est déjà la bonne)
      cartoucheSlot.classList.add("is-dragging");
      applyMinimized(!toHi);
      cartoucheSlot.style.height = "";
      overlayCartouche.style.height = "";
      overlayStrip.style.opacity = "";
      void overlayCartouche.offsetHeight;
      cartoucheSlot.classList.remove("is-dragging");
    });
  } else if (toHi) {
    overlayCartouche.style.height = `${drag.hi}px`;
    shiftPhoto(drag.hi);
    descriptionToggle.textContent = "Réduire";
    descriptionToggle.setAttribute("aria-expanded", "true");
    if (drag.landscape) applyMinimized(false); // poignée : « bandeau affiché »
  } else {
    overlayCartouche.classList.add("is-closing");
    overlayCartouche.style.height = `${drag.lo}px`;
    shiftPhoto(0);
    later(() => {
      collapseDescription();
      if (drag.landscape) applyMinimized(true); // en paysage, on revient au bandeau réduit
    });
  }
}

function endSheetDrag() {
  const current = sheet;
  sheet = null;
  if (!current || !current.drag) return;
  const drag = current.drag;
  const fromLo = drag.h0 === drag.lo;
  const frac = (drag.h - drag.lo) / (drag.hi - drag.lo); // 0 = cran bas, 1 = cran haut
  let toHi;
  if (Math.abs(current.v) > SHEET_FLING) toHi = current.v < 0; // doigt vers le haut = bandeau qui monte
  else toHi = fromLo ? frac > SHEET_PART : frac > 1 - SHEET_PART;
  settleSheet(drag, toHi);
}

// Le texte déplié défile au doigt par le seul navigateur : aucun traitement du geste ici (ni écouteur bloquant,
// ni annulation) tant que le doigt est posé sur le texte. Le bandeau se tire par la poignée, le titre, le lieu et la bande de commande.
cartoucheSlot.addEventListener("touchstart", (event) => {
  if (event.touches.length !== 1 || Date.now() < sheetLockedUntil) { sheet = null; return; }
  if (overlayCartouche.classList.contains("is-expanded") && event.target.closest(".cartouche-more")) { sheet = null; return; }
  const touch = event.touches[0];
  sheet = { x: touch.clientX, y: touch.clientY, drag: null, v: 0, lastY: touch.clientY, lastT: event.timeStamp, dead: false,
    strip: Boolean(event.target.closest(".overlay-footer-right")) };
}, { passive: true });

cartoucheSlot.addEventListener("touchmove", (event) => {
  if (!sheet || sheet.dead) return;
  const touch = event.touches[0];
  const dy = touch.clientY - sheet.y;
  const dx = touch.clientX - sheet.x;
  if (!sheet.drag) {
    if (Math.abs(dy) < SHEET_START_PX && Math.abs(dx) < SHEET_START_PX) return;
    const drag = Math.abs(dx) > Math.abs(dy) ? null : beginSheetDrag(dy, sheet.strip);
    if (!drag) { sheet.dead = true; return; } // geste horizontal, ou le texte doit défiler : on laisse faire
    sheet.drag = drag;
  }
  // Pas de preventDefault : touch-action: none (css) interdit déjà tout défilement sur ces zones, et un écouteur
  // passif ne retarde jamais le défilement du navigateur.
  const dt = event.timeStamp - sheet.lastT;
  if (dt > 0) sheet.v = (touch.clientY - sheet.lastY) / dt;
  sheet.lastY = touch.clientY;
  sheet.lastT = event.timeStamp;
  sheet.drag.h = clamp(sheet.drag.h0 - dy, sheet.drag.lo, sheet.drag.hi);
  renderSheet(sheet.drag);
}, { passive: true });

cartoucheSlot.addEventListener("touchend", endSheetDrag, { passive: true });
cartoucheSlot.addEventListener("touchcancel", endSheetDrag, { passive: true });

// Diagnostic : ouvrir le site avec ?debug à la fin de l'adresse affiche en haut de l'écran ce que le téléphone reçoit
// comme gestes sur le bandeau (utile pour comprendre un défilement qui ne répond pas). Rien n'apparaît sans ?debug.
if (new URLSearchParams(location.search).has("debug")) {
  const box = document.createElement("pre");
  box.style.cssText = "position:fixed;left:4px;top:4px;z-index:9999;margin:0;padding:6px 8px;font:11px/1.35 monospace;color:#7CFC00;background:rgba(0,0,0,.85);pointer-events:none;max-width:92vw;white-space:pre-wrap";
  document.body.appendChild(box);
  const log = { starts: 0, moves: 0, ends: 0, cancels: 0, scrolls: 0, target: "-", touchAction: "-", touchPath: "-", scrollWho: "-", scrollsAnywhere: 0, touchesAnywhere: 0 };
  // Chemin d'un élément : « p < div#overlay-description < div.cartouche-more < … » (4 niveaux)
  const path = (el) => {
    const parts = [];
    for (let i = 0; el && i < 4; i++, el = el.parentElement) {
      const cls = typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/)[0] : "";
      parts.push(el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + cls);
    }
    return parts.join(" < ");
  };
  const paint = () => {
    const c = overlayCartouche;
    const ouvert = !overlay.hidden;
    const suivi = sheet ? (sheet.dead ? "ignoré" : sheet.drag ? "tire" : "attend") : "non";
    box.textContent = (ouvert ? "" : ">> OUVRIR UNE PHOTO PUIS FAIRE LE GESTE <<\n")
      + `état ${c.className.replace("overlay-footer overlay-cartouche", "").trim() || "normal"}\n`
      + `texte (défile) : scrollTop ${Math.round(overlayMore.scrollTop)} / ${Math.round(overlayMore.scrollHeight - overlayMore.clientHeight)}, overflow-y ${getComputedStyle(overlayMore).overflowY}, touch-action ${getComputedStyle(overlayMore).touchAction}\n`
      + `touchers n'importe où: ${log.touchesAnywhere} | sur le bandeau: start ${log.starts} move ${log.moves} end ${log.ends} cancel ${log.cancels}\n`
      + `dernier toucher: ${log.touchPath}\n`
      + `touch-action de la cible: ${log.touchAction}\n`
      + `défilements: bandeau ${log.scrolls}, partout ${log.scrollsAnywhere} (dernier: ${log.scrollWho})\n`
      + `suivi du bandeau: ${suivi}\n`
      + `bandeau: overflow-y ${getComputedStyle(c).overflowY}, touch-action ${getComputedStyle(c).touchAction}, hauteur ${Math.round(c.clientHeight)}\n`
      + `emplacement: ${cartoucheSlot.className.replace("overlay-cartouche-slot", "").trim() || "-"}\n`
      + viewportInfo();
  };
  // Mesures de la fenêtre : pour comprendre une bande qui apparaît sous la fiche (barre de Safari qui change de taille).
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;left:0;bottom:0;width:1px;height:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none";
  document.body.appendChild(probe);
  const viewportInfo = () => {
    const vv = window.visualViewport;
    const rb = (el) => Math.round(el.getBoundingClientRect().bottom);
    return `fenêtre: innerHeight ${window.innerHeight}, visualViewport ${vv ? Math.round(vv.height) : "-"}, html ${document.documentElement.clientHeight}\n`
      + `bas de la fiche ${rb(overlay)} | du bandeau ${rb(overlayCartouche)} | de l'emplacement ${rb(cartoucheSlot)}\n`
      + `zone de sécurité bas ${Math.round(probe.getBoundingClientRect().height)}, scrollY ${Math.round(window.scrollY)}`;
  };
  if (window.visualViewport) window.visualViewport.addEventListener("resize", () => paint());
  // Écouteurs sur tout le document : montrent AUSSI les gestes qui n'arrivent pas jusqu'au bandeau, et quel élément défile.
  document.addEventListener("touchstart", (e) => { log.touchesAnywhere++; log.touchPath = path(e.target); log.touchAction = getComputedStyle(e.target).touchAction; paint(); }, { capture: true, passive: true });
  document.addEventListener("scroll", (e) => { log.scrollsAnywhere++; log.scrollWho = e.target === document ? "document" : path(e.target).split(" < ")[0]; paint(); }, { capture: true, passive: true });
  setInterval(paint, 700);
  const watch = { capture: true, passive: true };
  cartoucheSlot.addEventListener("touchstart", () => { log.starts++; paint(); }, watch);
  cartoucheSlot.addEventListener("touchmove", () => { log.moves++; paint(); }, watch);
  cartoucheSlot.addEventListener("touchend", () => { log.ends++; paint(); }, watch);
  cartoucheSlot.addEventListener("touchcancel", () => { log.cancels++; paint(); }, watch);
  overlayMore.addEventListener("scroll", () => { log.scrolls++; paint(); }, { passive: true });
  paint();
}

ctaInterest.addEventListener("click", openRequestModal);
reservationForm.addEventListener("submit", submitReservation);
document.getElementById("modal-close").addEventListener("click", closeRequestModal);
requestModal.addEventListener("click", (event) => {
  if (event.target === requestModal) closeRequestModal();
});

document.addEventListener("keydown", (event) => {
  if (overlay.hidden) return;
  if (event.key === "Escape") {
    if (!requestModal.hidden) closeRequestModal();
    else closeDetail();
  }
  if (event.key === "ArrowLeft" && requestModal.hidden) showNext(-1);
  if (event.key === "ArrowRight" && requestModal.hidden) showNext(1);
});

(async function init() {
  await loadData();
  populateFilters();
  applyFilters();
  rafraichirDisponibilites();
})();
