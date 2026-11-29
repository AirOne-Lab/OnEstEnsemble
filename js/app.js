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
  ["Amérique du Nord", ["Canada", "États-Unis", "Mexique"]],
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
let selectedLocation = "";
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

const SMALL_FORMAT_TOTAL = 3;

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

function placeOptionHtml(value, name, country = "") {
  return `
    <button type="button" class="place-option" role="option" tabindex="-1" data-value="${escapeHtml(value)}" aria-selected="${value === selectedLocation}">
      <span class="place-option-name">${escapeHtml(name)}</span>
      ${country ? `<span class="place-option-country">${escapeHtml(country)}</span>` : ""}
    </button>
  `;
}

function populateFilters() {
  const locations = [...new Set(allPhotos.map((photo) => photo.location).filter(Boolean))]
    .map((value) => ({ value, ...splitLocation(value) }))
    .sort((a, b) => a.country.localeCompare(b.country, "fr") || a.place.localeCompare(b.place, "fr"));

  let html = placeOptionHtml("", "Tous les lieux");
  for (const continent of [...CONTINENTS.map(([name]) => name), OTHER_PLACES]) {
    const group = locations.filter((location) => continentOf(location.country) === continent);
    if (!group.length) continue; // un continent sans photo n'est pas affiché
    const id = `place-group-${slugify(continent)}`;
    html += `<div class="place-group" role="group" aria-labelledby="${id}"><div class="place-group-title" id="${id}">${escapeHtml(continent)}</div>`;
    // Lieu réduit au seul pays : le pays sert de nom.
    html += group.map(({ value, place, country }) => (place
      ? placeOptionHtml(value, place.split(",")[0], country)
      : placeOptionHtml(value, country))).join("");
    html += "</div>";
  }
  placeList.innerHTML = html;
}

const placeOptions = () => [...placeList.querySelectorAll(".place-option")];

function openPlaceList() {
  placeList.hidden = false;
  filterLocation.setAttribute("aria-expanded", "true");
  const current = placeOptions().find((option) => option.dataset.value === selectedLocation) || placeOptions()[0];
  if (!current) return;
  // Le choix en cours est amené au milieu de la liste, sans faire défiler la page.
  placeList.scrollTop = current.offsetTop - (placeList.clientHeight - current.offsetHeight) / 2;
  current.focus({ preventScroll: true });
}

function closePlaceList({ restoreFocus = false } = {}) {
  if (placeList.hidden) return;
  placeList.hidden = true;
  filterLocation.setAttribute("aria-expanded", "false");
  if (restoreFocus) filterLocation.focus({ preventScroll: true });
}

function selectPlace(option) {
  selectedLocation = option.dataset.value;
  placeOptions().forEach((o) => o.setAttribute("aria-selected", String(o === option)));
  placeValue.textContent = selectedLocation
    ? option.querySelector(".place-option-name").textContent
    : "Tous les lieux";
  filterLocation.classList.toggle("is-filtered", Boolean(selectedLocation));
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
  visiblePhotos = allPhotos.filter((photo) => !selectedLocation || photo.location === selectedLocation);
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

function sizeRow(size) {
  return `<tr><td>${escapeHtml(size.size_label)}</td><td class="col-price">${size.price} €</td><td class="col-donation">${size.donation} €</td><td class="col-fee">~${size.technical_fee} €</td></tr>`;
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
const lineHeightPx = (el) => parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.55;

// Remise à l'état replié, sans animation (changement de photo, redimensionnement, fin de fermeture animée).
function collapseDescription() {
  clearTimeout(collapseTimer);
  overlayCartouche.style.height = "";
  overlayDescription.style.maxHeight = "";
  overlayDescription.classList.remove("is-animating");
  overlayDescription.classList.add("is-collapsed");
  overlayCartouche.classList.remove("is-expanded", "is-closing");
  overlayCartouche.scrollTop = 0;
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
  clearTimeout(collapseTimer);
  const fullPx = overlayDescription.offsetHeight;
  overlayDescription.classList.add("is-animating");
  overlayDescription.style.maxHeight = `${fullPx}px`;
  overlayCartouche.classList.add("is-closing");
  void overlayDescription.offsetHeight;
  overlayDescription.style.maxHeight = `${collapsedLines() * lineHeightPx(overlayDescription)}px`;
  overlayCartouche.style.height = `${cartoucheSlot.offsetHeight}px`;
  overlayCartouche.scrollTo({ top: 0, behavior: "smooth" });
  collapseTimer = setTimeout(() => {
    collapseDescription();
    if (onDone) onDone();
  }, VOLET_MS + 40);
}

// Le bouton doit toujours exister quand le texte est coupé : on le recalcule aussi quand la fenêtre change
// de taille (rotation du téléphone) ou quand les polices finissent de charger (le texte se reflue).
function refreshDescriptionToggle() {
  if (overlay.hidden || !overlayDescription.classList.contains("is-collapsed")) return;
  descriptionToggle.hidden = overlayDescription.scrollHeight - overlayDescription.clientHeight <= lineHeightPx(overlayDescription) * 0.6;
}

window.addEventListener("resize", () => {
  // La hauteur du volet est calculée pour la taille d'écran de l'ouverture : on le referme proprement.
  if (overlayCartouche.classList.contains("is-expanded")) collapseDescription();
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
  overlayDescription.textContent = photo.description || "";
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

function openDetail(index) {
  currentIndex = index;
  const photo = visiblePhotos[index];
  if (!photo) return;

  // La fiche est affichée AVANT d'être remplie : le texte peut alors être mesuré tout de suite
  // (bouton « Lire la suite » si la description est coupée).
  overlay.hidden = false;
  renderDetail(photo);
  preloadNeighbours(index);

  document.body.style.overflow = "hidden";
  requestAnimationFrame(() => overlay.classList.add("is-open"));
}

function closeDetail() {
  if (!requestModal.hidden) closeRequestModal();
  navigationToken++;
  removeGhosts();
  overlayImage.classList.remove("is-entering");
  overlayCartouche.classList.remove("is-changing");
  overlay.classList.remove("is-open");
  document.body.style.overflow = "";
  currentIndex = -1;
  setTimeout(() => {
    overlay.hidden = true;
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
cartoucheHandle.addEventListener("click", () => {
  const minimize = !overlayCartouche.classList.contains("is-minimized");
  const apply = () => {
    overlayCartouche.classList.toggle("is-minimized", minimize);
    cartoucheSlot.classList.toggle("is-minimized", minimize);
    cartoucheHandle.setAttribute("aria-expanded", String(!minimize));
    cartoucheHandle.setAttribute("aria-label", minimize ? "Afficher le bandeau" : "Réduire le bandeau");
  };
  if (minimize && overlayCartouche.classList.contains("is-expanded")) collapseVoletAnimated(apply);
  else apply();
});

// Balayage horizontal sur la photo : photo suivante ou précédente.
let swipeStart = null;
const stage = document.querySelector(".overlay-stage");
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
  const expand = overlayDescription.classList.contains("is-collapsed");
  if (expand) expandVolet();
  else collapseVoletAnimated();
  descriptionToggle.textContent = expand ? "Réduire" : "Lire la suite";
  descriptionToggle.setAttribute("aria-expanded", String(expand));
});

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
