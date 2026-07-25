const gridContainer = document.getElementById("grid-container");
const chapterNav = document.getElementById("chapter-nav");
const emptyState = document.getElementById("empty-state");
const filterTag = document.getElementById("filter-tag");
const filterLocation = document.getElementById("filter-location");

const overlay = document.getElementById("overlay");
const overlayPosition = document.getElementById("overlay-position");
const overlayImage = document.getElementById("overlay-image");
const overlayTitle = document.getElementById("overlay-title");
const overlayMeta = document.getElementById("overlay-meta");
const overlayTags = document.getElementById("overlay-tags");
const overlayDescription = document.getElementById("overlay-description");
const overlayAvailability = document.getElementById("overlay-availability");
const availLarge = document.getElementById("avail-large");
const availSmall = document.getElementById("avail-small");
const sizesTableLarge = document.getElementById("sizes-table-large");
const sizesTableSmall = document.getElementById("sizes-table-small");
const availLargeModal = document.getElementById("avail-large-modal");
const availSmallModal = document.getElementById("avail-small-modal");
const formatGroupLarge = document.getElementById("format-group-large");
const formatGroupSmall = document.getElementById("format-group-small");
const editionMention = document.getElementById("edition-mention-large");
const ctaInterest = document.getElementById("cta-interest");
const badgeSoldOut = document.getElementById("badge-sold-out");
const associationMention = document.querySelector(".association-mention");

const requestModal = document.getElementById("request-modal");
const tallyIframe = document.getElementById("tally-iframe");

const OVERLAY_TRANSITION_MS = 300;
const MODAL_TRANSITION_MS = 220;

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

let allPhotos = [];
let sizes = [];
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

function setAvailabilityText(el, remaining, total, { groupEl, label } = {}) {
  const soldOut = remaining <= 0;
  const text = soldOut ? "Plus d'exemplaires disponibles" : `${remaining}/${total} disponible${remaining > 1 ? "s" : ""}`;
  el.textContent = label ? `${label} — ${text}` : text;
  el.classList.toggle("is-sold-out", soldOut);
  if (groupEl) groupEl.classList.toggle("is-sold-out", soldOut);
}

async function loadData() {
  const [photosRes, sizesRes] = await Promise.all([
    fetch("data/photos.json", { cache: "no-store" }),
    fetch("data/sizes.json", { cache: "no-store" }),
  ]);
  allPhotos = await photosRes.json();
  sizes = await sizesRes.json();
}

function populateFilters() {
  const tags = new Set();
  const locations = new Set();
  for (const photo of allPhotos) {
    (photo.tags || []).forEach((t) => tags.add(t));
    if (photo.location) locations.add(photo.location);
  }
  for (const tag of [...tags].sort()) {
    filterTag.insertAdjacentHTML("beforeend", `<option value="${escapeHtml(tag)}">${escapeHtml(tag)}</option>`);
  }
  for (const loc of [...locations].sort()) {
    filterLocation.insertAdjacentHTML("beforeend", `<option value="${escapeHtml(loc)}">${escapeHtml(loc)}</option>`);
  }
}

function applyFilters() {
  const tag = filterTag.value;
  const location = filterLocation.value;
  visiblePhotos = allPhotos.filter((photo) => {
    const matchesTag = !tag || (photo.tags || []).includes(tag);
    const matchesLocation = !location || photo.location === location;
    return matchesTag && matchesLocation;
  });
  visiblePhotos.sort((a, b) => chapterOrder(a) - chapterOrder(b));
  renderGrid();
}

function thumbHtml(photo, index) {
  return `
    <button class="thumb" data-index="${index}">
      <img src="${escapeHtml(photo.image)}" alt="${escapeHtml(photo.title)}" loading="lazy">
      <span class="thumb-overlay">
        <span class="thumb-ref">${escapeHtml(photo.reference)}</span>
        <span class="thumb-name">${escapeHtml(photo.title)}</span>
        ${photo.location ? `<span class="thumb-location">${escapeHtml(photo.location)}</span>` : ""}
      </span>
    </button>
  `;
}

function renderGrid() {
  emptyState.hidden = visiblePhotos.length > 0;

  const featuredEntries = visiblePhotos
    .map((photo, index) => ({ photo, index }))
    .filter(({ photo }) => photo.featured);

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

function renderSizesTable(photo) {
  const largeRows = sizes.filter((s) => s.category === "grand format").map(sizeRow);
  sizesTableLarge.innerHTML = largeRows.join("");
  setAvailabilityText(availLargeModal, photo.remaining_large, photo.edition_size, { groupEl: formatGroupLarge });
  editionMention.textContent = `Édition limitée à ${photo.edition_size} exemplaire${photo.edition_size > 1 ? "s" : ""}, tous grands formats confondus.`;

  const small = sizes.find((s) => s.size_label === "10x15");
  sizesTableSmall.innerHTML = small ? sizeRow(small) : "";
  setAvailabilityText(availSmallModal, photo.remaining_10x15, SMALL_FORMAT_TOTAL, { groupEl: formatGroupSmall });
}

function renderDetail(photo) {
  overlayPosition.textContent = `${photo.reference} · ${currentIndex + 1} / ${visiblePhotos.length}`;

  overlayImage.src = photo.image;
  overlayImage.alt = photo.title;
  overlayTitle.textContent = photo.title;
  overlayDescription.textContent = photo.description || "";

  const metaLine = [photo.location, formatDateFr(photo.shot_date)].filter(Boolean).join(" — ");
  overlayMeta.textContent = metaLine;
  overlayMeta.hidden = !metaLine;

  overlayTags.innerHTML = (photo.tags || []).map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("");
  overlayTags.hidden = !(photo.tags || []).length;

  renderSizesTable(photo);
  associationMention.innerHTML = `Bénéfices intégralement reversés à l'association <a href="${escapeHtml(window.CONFIG.ASSOCIATION_URL)}" target="_blank" rel="noopener">${escapeHtml(window.CONFIG.ASSOCIATION_NAME)}</a>.`;

  const available = isAvailable(photo);
  overlayAvailability.hidden = !available;
  setAvailabilityText(availLarge, photo.remaining_large, photo.edition_size, { label: "Grands formats" });
  setAvailabilityText(availSmall, photo.remaining_10x15, SMALL_FORMAT_TOTAL, { label: "Petit format" });
  ctaInterest.hidden = !available;
  badgeSoldOut.hidden = available;
}

function openDetail(index) {
  currentIndex = index;
  const photo = visiblePhotos[index];
  if (!photo) return;

  renderDetail(photo);

  overlay.hidden = false;
  document.body.style.overflow = "hidden";
  requestAnimationFrame(() => overlay.classList.add("is-open"));
}

function closeDetail() {
  overlay.classList.remove("is-open");
  document.body.style.overflow = "";
  currentIndex = -1;
  setTimeout(() => {
    overlay.hidden = true;
  }, OVERLAY_TRANSITION_MS);
}

function showNext(direction) {
  if (currentIndex === -1) return;
  const nextIndex = (currentIndex + direction + visiblePhotos.length) % visiblePhotos.length;
  overlayImage.classList.add("is-changing");
  setTimeout(() => {
    currentIndex = nextIndex;
    renderDetail(visiblePhotos[nextIndex]);
    overlayImage.classList.remove("is-changing");
  }, 150);
}

function openRequestModal() {
  const photo = visiblePhotos[currentIndex];
  if (!photo) return;
  const params = new URLSearchParams({
    alignLeft: "1",
    hideTitle: "1",
    transparentBackground: "1",
    photo_reference: photo.reference,
    photo_title: photo.title,
  });
  tallyIframe.src = `https://tally.so/embed/${window.CONFIG.TALLY_FORM_ID}?${params.toString()}`;
  requestModal.hidden = false;
  requestAnimationFrame(() => requestModal.classList.add("is-open"));
}

function closeRequestModal() {
  requestModal.classList.remove("is-open");
  setTimeout(() => {
    requestModal.hidden = true;
    tallyIframe.src = "";
  }, MODAL_TRANSITION_MS);
}

gridContainer.addEventListener("click", (event) => {
  const thumb = event.target.closest(".thumb");
  if (thumb) openDetail(Number(thumb.dataset.index));
});

filterTag.addEventListener("change", applyFilters);
filterLocation.addEventListener("change", applyFilters);

document.getElementById("overlay-close").addEventListener("click", closeDetail);
document.getElementById("arrow-prev").addEventListener("click", () => showNext(-1));
document.getElementById("arrow-next").addEventListener("click", () => showNext(1));
overlay.addEventListener("click", (event) => {
  if (event.target === overlay) closeDetail();
});

ctaInterest.addEventListener("click", openRequestModal);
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
})();
