const form = document.querySelector("#bingoForm");
const cardsContainer = document.querySelector("#cards");
const extrasContainer = document.querySelector("#extras");
const cardTemplate = document.querySelector("#cardTemplate");
const FREE_BONUS_GAME_URL = "https://alloccasionsbingo.com/free/?from=pdf";
const instructionsTemplate = document.querySelector("#instructionsTemplate");
const bingoInstructionsTemplate = document.querySelector("#bingoInstructionsTemplate");
const tipsTemplate = document.querySelector("#tipsTemplate");
const masterListTemplate = document.querySelector("#masterListTemplate");
const markersTemplate = document.querySelector("#markersTemplate");
const thankYouTemplate = document.querySelector("#thankYouTemplate");
const statusMessage = document.querySelector("#statusMessage");
const cardTotal = document.querySelector("#cardTotal");
const listHelp = document.querySelector("#listHelp");
const qualityWarnings = document.querySelector("#qualityWarnings");
const headerImageInput = document.querySelector("#headerImage");
const markerImageInput = document.querySelector("#markerImage");
const freeImageInput = document.querySelector("#freeImage");
const spotifyFullQrInput = document.querySelector("#spotifyFullQr");
const spotifyPreviewQrInput = document.querySelector("#spotifyPreviewQr");
const youtubePlaylistQrInput = document.querySelector("#youtubePlaylistQr");
const freePresetGrid = document.querySelector("#freePresetGrid");
const printFullSizeButton = document.querySelector("#printFullSizeButton");
const printTwoUpButton = document.querySelector("#printTwoUpButton");
const printExtrasButton = document.querySelector("#printExtrasButton");
const pngSamplePackButton = document.querySelector("#pngSamplePackButton");
const productionFolderButton = document.querySelector("#productionFolderButton");
const customerFilesButton = document.querySelector("#customerFilesButton");
const resetButton = document.querySelector("#resetButton");
const savedGameSelect = document.querySelector("#savedGameSelect");
const saveGameButton = document.querySelector("#saveGameButton");
const loadSavedGameButton = document.querySelector("#loadSavedGameButton");
const newCloudGameButton = document.querySelector("#newCloudGameButton");
const deleteSavedGameButton = document.querySelector("#deleteSavedGameButton");
const importMusicProjectInput = document.querySelector("#importMusicProject");
const exportMusicProjectButton = document.querySelector("#exportMusicProject");
const pageSize = document.querySelector("#pageSize");
const cardsPerPage = document.querySelector("#cardsPerPage");
const printPageStyle = document.querySelector("#printPageStyle");
const primaryColor = document.querySelector("#primaryColor");
const highlightColor = document.querySelector("#highlightColor");

const defaultBrand = Object.freeze({
  id: "all-occasions-printables",
  name: "All Occasions Printables",
  websiteUrl: "https://alloccasionsprintables.com",
  etsyUrl: "https://alloccasionprints.etsy.com",
  thankYouBannerUrl: "public/thank-you/banner.png?v=20260514",
  discountPath: "/save",
});

const brands = Object.freeze({
  [defaultBrand.id]: defaultBrand,
  "all-occasions-bingo": Object.freeze({
    id: "all-occasions-bingo",
    name: "All Occasions Bingo",
    websiteUrl: "",
    etsyUrl: "https://alloccasionsbingo.etsy.com",
    thankYouBannerUrl: "public/thank-you/all-occasions-bingo-banner.png",
    discountPath: "",
  }),
});
const brandSelect = document.querySelector("#brandSelect");

function getCurrentBrand() {
  return brands[brandSelect.value] || defaultBrand;
}

function applyBrandConfiguration(root, brand = getCurrentBrand()) {
  root.querySelectorAll("[data-bingo-publishing]").forEach((control) => {
    control.hidden = brand.id !== "all-occasions-bingo";
  });
  root.querySelectorAll("[data-brand-shop]").forEach((link) => {
    link.href = brand.etsyUrl;
    link.textContent = brand.name;
  });
  root.querySelectorAll("[data-brand-banner]").forEach((image) => {
    image.src = brand.thankYouBannerUrl;
    image.alt = brand.name;
  });
  const hasDiscount = Boolean(brand.websiteUrl && brand.discountPath);
  root.querySelectorAll("[data-brand-offer]").forEach((section) => {
    section.hidden = !hasDiscount;
  });
  root.querySelectorAll("[data-brand-discount]").forEach((link) => {
    if (hasDiscount) {
      const url = new URL(brand.discountPath, brand.websiteUrl);
      link.href = url.href;
      link.textContent = `${url.host}${url.pathname}`;
    } else {
      link.removeAttribute("href");
      link.textContent = "";
    }
  });
  root.querySelectorAll("[data-brand-etsy]").forEach((link) => {
    link.href = brand.etsyUrl;
    link.textContent = new URL(brand.etsyUrl).host;
  });
}

let freeImageData = "";
let freeImageAspectRatio = 1;
let selectedFreePreset = "text";
let headerImageData = "";
let markerImageData = "";
let spotifyFullQrData = "";
let spotifyPreviewQrData = "";
let youtubePlaylistQrData = "";
let isRestoringSettings = false;
let currentCards = [];
let currentItems = [];
let generatedSettingsDirty = false;
let savedGames = [];
let selectedCloudGameId = "";
let brandEditions = {};
let activeEditionBrandId = defaultBrand.id;
let editionRevision = 0;

const storageKey = "allOccasionsBingoMakerSettings";
const supabaseClient = window.bingoCloud || null;
const pdfExportScale = 1.35;
const pdfJpegQuality = 0.84;
const productionPdfExportScale = 0.8;
const productionPdfJpegQuality = 0.58;
const etsyMaxFileSizeMb = 20;
const pngExportScale = 1.5;

function getControl(primarySelector, fallbackSelector = null) {
  return document.querySelector(primarySelector) || (fallbackSelector ? document.querySelector(fallbackSelector) : null);
}

const inputs = {
  productName: getControl("#productName", "#occasionInput"),
  count: document.querySelector("#cardCount"),
  items: document.querySelector("#itemList"),
  masterItems: document.querySelector("#masterItemList"),
  freeText: document.querySelector("#freeText"),
  spotifyFullUrl: document.querySelector("#spotifyFullUrl"),
  spotifyRound2Url: document.querySelector("#spotifyRound2Url"),
  spotifyRound3Url: document.querySelector("#spotifyRound3Url"),
  spotifyPreviewUrl: document.querySelector("#spotifyPreviewUrl"),
  youtubePlaylistUrl: document.querySelector("#youtubePlaylistUrl"),
  etsyListingUrl: document.querySelector("#etsyListingUrl"),
  catalogueVisible: document.querySelector("#catalogueVisible"),
  footerText: document.querySelector("#footerText"),
};

const centerIndex = 12;
const freePresetBasePath = "public/free-square/";
let freePresetImages = {};
const pageDimensions = {
  letter: [816, 1056],
  a4: [794, 1123],
  "5x7": [480, 672],
};

function parseItems(value) {
  const separator = value.includes("\n") ? /\n/ : /,/;
  return [...new Set(
    value
      .split(separator)
      .map((item) => item.trim())
      .filter(Boolean)
  )];
}

function getMasterListItems(cardItems = currentItems) {
  const override = inputs.masterItems?.value.trim();
  return override ? parseItems(`${override}\n`) : cardItems;
}

function shuffle(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function makeCardItems(items) {
  const chosenItems = shuffle(items).slice(0, 24);
  chosenItems.splice(centerIndex, 0, "__FREE__");
  return chosenItems;
}

function getCardSignature(cardItems) {
  return cardItems.join("|");
}

function makeUniqueCards(items, count) {
  const cards = [];
  const signatures = new Set();
  let attempts = 0;

  while (cards.length < count && attempts < count * 80) {
    const cardItems = makeCardItems(items);
    const signature = getCardSignature(cardItems);
    if (!signatures.has(signature)) {
      signatures.add(signature);
      cards.push(cardItems);
    }
    attempts += 1;
  }

  return cards;
}

function setStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("error", isError);
}

function getProductName() {
  return inputs.productName?.value?.trim() || "";
}

function getEditionSettings() {
  return {
    freeText: inputs.freeText.value,
    freeImageData,
    freeImageAspectRatio,
    headerImageData,
    markerImageData,
    spotifyFullUrl: inputs.spotifyFullUrl.value,
    spotifyRound2Url: inputs.spotifyRound2Url?.value || "",
    spotifyRound3Url: inputs.spotifyRound3Url?.value || "",
    spotifyPreviewUrl: inputs.spotifyPreviewUrl.value,
    youtubePlaylistUrl: inputs.youtubePlaylistUrl.value,
    etsyListingUrl: normalizeEtsyListingUrl(inputs.etsyListingUrl?.value || ""),
    catalogueVisible: inputs.catalogueVisible?.checked === true,
    spotifyFullQrData,
    spotifyPreviewQrData,
    youtubePlaylistQrData,
    freePreset: selectedFreePreset,
    footerText: inputs.footerText.value,
    primaryColor: primaryColor.value,
    highlightColor: highlightColor.value,
  };
}

function normalizeEtsyListingUrl(value) {
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? `https://alloccasionsbingo.etsy.com/listing/${trimmed}` : trimmed;
}

function getSettingsSnapshot() {
  const edition = getEditionSettings();
  brandEditions[activeEditionBrandId] = edition;
  return {
    brandId: activeEditionBrandId,
    editions: structuredClone(brandEditions),
    productName: inputs.productName?.value || "",
    count: inputs.count.value,
    items: inputs.items.value,
    masterItems: inputs.masterItems?.value || "",
    currentItems,
    currentCards,
    generatedSettingsDirty,
    pageSize: pageSize.value,
    cardsPerPage: cardsPerPage.value,
    // Keep the active edition at the top level for older saved-game readers.
    ...edition,
  };
}

// Persist only one copy of each active-edition image. The edition-aware loader
// already prefers editions[brandId], and older single-edition records still load.
function getPersistedSettingsSnapshot() {
  const snapshot = getSettingsSnapshot();
  const active = snapshot.editions?.[snapshot.brandId];
  if (active) {
    for (const field of ["headerImageData", "markerImageData", "freeImageData", "spotifyFullQrData", "spotifyPreviewQrData", "youtubePlaylistQrData"]) {
      if (Object.hasOwn(active, field) && snapshot[field] === active[field]) delete snapshot[field];
    }
  }
  return snapshot;
}

// Portable music-game projects are deliberately separate from database IDs.
// Validate the whole document before replacing any editor state.
function parseMusicProject(raw) {
  const fail = (message) => { throw new Error(message); };
  const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  const str = (value, max, label) => {
    if (typeof value !== "string" || value.length > max) fail(`Invalid ${label}.`);
    return value;
  };
  const root = JSON.parse(raw);
  if (!object(root) || root.format !== "music-bingo-project-v1" || !object(root.settings)) fail("Choose a Music Bingo project JSON file.");
  const source = root.settings;
  const brandId = source.brandId;
  if (!Object.hasOwn(brands, brandId) || !object(source.editions) || !object(source.editions[brandId])) fail("Project is missing its selected brand edition.");
  const productName = str(source.productName, 80, "game name").trim();
  if (!productName) fail("A game name is required.");
  const items = str(source.items, 100000, "song list");
  const masterItems = str(source.masterItems ?? "", 100000, "master list");
  const songs = parseItems(items);
  if (songs.length < 24 || songs.length > 500 || songs.includes("__FREE__")) fail("A project must have 24–500 unique songs.");
  const count = Number(source.count);
  if (!Number.isInteger(count) || count < 1 || count > 400) fail("Card quantity must be 1–400.");
  if (!["letter", "a4", "5x7"].includes(source.pageSize) || !["1", "2"].includes(source.cardsPerPage)) fail("Invalid print layout.");
  const editions = {};
  const imageFields = ["headerImageData", "markerImageData", "freeImageData", "spotifyFullQrData", "spotifyPreviewQrData", "youtubePlaylistQrData"];
  const linkFields = ["spotifyFullUrl", "spotifyRound2Url", "spotifyRound3Url", "spotifyPreviewUrl", "youtubePlaylistUrl", "etsyListingUrl"];
  for (const id of Object.keys(brands)) {
    if (!Object.hasOwn(source.editions, id)) continue;
    const edition = source.editions[id];
    if (!object(edition)) fail("Invalid brand edition.");
    const out = {};
    for (const key of imageFields) {
      const value = str(edition[key] ?? "", 16000000, key);
      if (value && !/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) fail(`Invalid ${key}: use a PNG, JPEG, WebP or GIF image.`);
      out[key] = value;
    }
    for (const key of linkFields) {
      const value = str(edition[key] ?? "", 2000, key).trim();
      if (value) {
        try { const url = new URL(value); if (url.protocol !== "https:" || url.username || url.password) fail(`Invalid ${key}.`); }
        catch { fail(`Invalid ${key}: use an HTTPS link.`); }
      }
      out[key] = value;
    }
    for (const key of ["primaryColor", "highlightColor"]) {
      if (!/^#[0-9a-f]{6}$/i.test(edition[key])) fail(`Invalid ${key}.`);
      out[key] = edition[key];
    }
    out.footerText = str(edition.footerText ?? "", 1000, "footer");
    out.freeText = str(edition.freeText ?? "FREE", 500, "free square text");
    out.freePreset = str(edition.freePreset ?? "text", 50, "free square preset");
    if (!/^[a-z0-9-]+$/.test(out.freePreset)) fail("Invalid free square preset.");
    out.freeImageAspectRatio = Number(edition.freeImageAspectRatio) || 1;
    if (!Number.isFinite(out.freeImageAspectRatio) || out.freeImageAspectRatio <= 0) fail("Invalid free square proportions.");
    // A locally imported file must never automatically switch on a public catalogue entry.
    out.catalogueVisible = false;
    editions[id] = out;
  }
  const currentItems = source.currentItems ?? [];
  const currentCards = source.currentCards ?? [];
  if (!Array.isArray(currentItems) || currentItems.length > 500 || currentItems.some(item => typeof item !== "string" || item.length > 1000 || item === "__FREE__") || new Set(currentItems).size !== currentItems.length) fail("Invalid generated song list.");
  if (!Array.isArray(currentCards) || currentCards.length > 400) fail("Invalid saved cards.");
  const known = new Set(currentItems);
  const signatures = new Set();
  for (const card of currentCards) {
    if (!Array.isArray(card) || card.length !== 25 || card[12] !== "__FREE__" || new Set(card).size !== 25 || card.some((item, index) => index !== 12 && !known.has(item))) fail("A saved card is invalid.");
    const key = JSON.stringify(card);
    if (signatures.has(key)) fail("Duplicate saved cards.");
    signatures.add(key);
  }
  const generatedSettingsDirty = Boolean(source.generatedSettingsDirty) || (currentCards.length > 0 && (currentCards.length !== count || JSON.stringify(currentItems) !== JSON.stringify(songs)));
  return {brandId, editions, productName, count: String(count), items, masterItems, currentItems, currentCards, generatedSettingsDirty, pageSize: source.pageSize, cardsPerPage: source.cardsPerPage};
}

async function importMusicProject(file) {
  if (!file) return;
  try {
    if (file.size > 32000000) throw new Error("Project is too large (maximum 32 MB).");
    const settings = parseMusicProject(await file.text());
    if (getProductName() && !window.confirm(`Load "${settings.productName}" into the editor? Any unsaved changes to the open game will be replaced. Saved games will not be changed.`)) return;
    selectedCloudGameId = "";
    renderSavedGameOptions();
    applySettingsSnapshot(settings);
    saveSettings();
    setStatus(`Imported "${settings.productName}". Review the game, then choose Save as new.`);
  } catch (error) {
    setStatus(`Game project could not be imported: ${error.message}`, true);
  }
}

function exportMusicProject() {
  try {
    const document = {format: "music-bingo-project-v1", settings: getPersistedSettingsSnapshot()};
    const raw = JSON.stringify(document);
    parseMusicProject(raw);
    downloadBlob(new Blob([raw], {type: "application/json"}), `${getProductNameForFilename()}-music-project.json`);
    setStatus("Game project backup downloaded.");
  } catch (error) {
    setStatus(`Game project could not be exported: ${error.message}`, true);
  }
}

function applyEditionSettings(edition = {}) {
  editionRevision += 1;
  inputs.freeText.value = edition.freeText || "FREE";
  freeImageData = edition.freeImageData || "";
  freeImageAspectRatio = Number(edition.freeImageAspectRatio) || 1;
  headerImageData = edition.headerImageData || "";
  markerImageData = edition.markerImageData || "";
  inputs.spotifyFullUrl.value = edition.spotifyFullUrl || "";
  if (inputs.spotifyRound2Url) inputs.spotifyRound2Url.value = edition.spotifyRound2Url || "";
  if (inputs.spotifyRound3Url) inputs.spotifyRound3Url.value = edition.spotifyRound3Url || "";
  inputs.spotifyPreviewUrl.value = edition.spotifyPreviewUrl || "";
  inputs.youtubePlaylistUrl.value = edition.youtubePlaylistUrl || "";
  if (inputs.etsyListingUrl) inputs.etsyListingUrl.value = edition.etsyListingUrl || "";
  if (inputs.catalogueVisible) inputs.catalogueVisible.checked = edition.catalogueVisible === true;
  spotifyFullQrData = edition.spotifyFullQrData || "";
  spotifyPreviewQrData = edition.spotifyPreviewQrData || "";
  youtubePlaylistQrData = edition.youtubePlaylistQrData || "";
  selectedFreePreset = edition.freeImageData ? "custom" : (edition.freePreset === "custom" ? "text" : (edition.freePreset || "text"));
  inputs.footerText.value = edition.footerText ?? "";
  primaryColor.value = edition.primaryColor || "#e33c2f";
  highlightColor.value = edition.highlightColor || "#137b80";
  [headerImageInput, markerImageInput, freeImageInput, spotifyFullQrInput, spotifyPreviewQrInput, youtubePlaylistQrInput].forEach((input) => {
    if (input) input.value = "";
  });
  updateFreePresetSelection();
}

function switchBrandEdition() {
  brandEditions[activeEditionBrandId] = getEditionSettings();
  activeEditionBrandId = getCurrentBrand().id;
  applyEditionSettings(brandEditions[activeEditionBrandId]);
  applyBrandConfiguration(document);
  applyCurrentColors();
  renderCurrentOutput();
  updateDesignSettings();
  saveSettings();
}

function applySettingsSnapshot(savedSettings) {
  if (!savedSettings) {
    return;
  }

  isRestoringSettings = true;
  brandSelect.value = brands[savedSettings.brandId] ? savedSettings.brandId : defaultBrand.id;
  activeEditionBrandId = getCurrentBrand().id;
  brandEditions = {};
  for (const brandId of Object.keys(brands)) {
    const edition = savedSettings.editions?.[brandId];
    if (edition && typeof edition === "object" && !Array.isArray(edition)) {
      brandEditions[brandId] = structuredClone(edition);
    }
  }
  // Legacy games belong to their saved brand, or Printables when no brand was saved.
  applyEditionSettings(brandEditions[activeEditionBrandId] || savedSettings);
  applyBrandConfiguration(document);
  if (inputs.productName) {
    inputs.productName.value = savedSettings.productName ?? savedSettings.occasion ?? "";
  }
  inputs.count.value = savedSettings.count || "100";
  updateCardCountPresets();
  globalThis.window?.musicProduction?.refreshQuantities();
  inputs.items.value = savedSettings.items ?? "";
  if (inputs.masterItems) {
    inputs.masterItems.value = savedSettings.masterItems ?? "";
    inputs.masterItems.closest("details").open = Boolean(inputs.masterItems.value.trim());
  }
  currentItems = Array.isArray(savedSettings.currentItems) ? savedSettings.currentItems : [];
  currentCards = Array.isArray(savedSettings.currentCards) ? savedSettings.currentCards : [];
  generatedSettingsDirty = Boolean(savedSettings.generatedSettingsDirty);
  pageSize.value = savedSettings.pageSize || "letter";
  cardsPerPage.value = savedSettings.cardsPerPage || "2";
  headerImageInput.value = "";
  markerImageInput.value = "";
  if (freeImageInput) {
    freeImageInput.value = "";
  }
  spotifyFullQrInput.value = "";
  spotifyPreviewQrInput.value = "";
  youtubePlaylistQrInput.value = "";
  updateFreePresetSelection();
  isRestoringSettings = false;

  applyCurrentColors();
  updateDesignSettings();
  updateListHelp();
  if (currentCards.length > 0 && currentItems.length > 0) {
    renderCurrentOutput();
    renderHelpfulChecks(getHelpfulChecks(currentItems, getRequestedCardCount()));
    setStatus(`Loaded ${currentCards.length} saved card${currentCards.length === 1 ? "" : "s"}.`);
  } else {
    generateCards();
  }
}

function saveSettings() {
  if (isRestoringSettings) {
    return;
  }

  try {
    localStorage.setItem(storageKey, JSON.stringify(getPersistedSettingsSnapshot()));
  } catch {
    // If browser storage is unavailable, the generator should still work normally.
  }
}

function restoreSettings() {
  try {
    const savedSettings = JSON.parse(localStorage.getItem(storageKey));
    if (!savedSettings) {
      return;
    }

    applySettingsSnapshot(savedSettings);
  } catch {
    localStorage.removeItem(storageKey);
  } finally {
    isRestoringSettings = false;
  }
}

function resetSettings() {
  brandEditions = {};
  activeEditionBrandId = defaultBrand.id;
  editionRevision += 1;
  brandSelect.value = defaultBrand.id;
  applyBrandConfiguration(document);
  localStorage.removeItem(storageKey);
  selectedCloudGameId = "";
  if (savedGameSelect) {
    savedGameSelect.value = "";
  }
  isRestoringSettings = true;

  if (inputs.productName) {
    inputs.productName.value = "";
  }
  inputs.count.value = "100";
  updateCardCountPresets();
  inputs.items.value = "";
  if (inputs.masterItems) {
    inputs.masterItems.value = "";
    inputs.masterItems.closest("details").open = false;
  }
  inputs.freeText.value = "FREE";
  inputs.spotifyFullUrl.value = "";
  if (inputs.spotifyRound2Url) inputs.spotifyRound2Url.value = "";
  if (inputs.spotifyRound3Url) inputs.spotifyRound3Url.value = "";
  inputs.spotifyPreviewUrl.value = "";
  inputs.youtubePlaylistUrl.value = "";
  if (inputs.etsyListingUrl) inputs.etsyListingUrl.value = "";
  if (inputs.catalogueVisible) inputs.catalogueVisible.checked = false;
  selectedFreePreset = "text";
  inputs.footerText.value = "";
  pageSize.value = "letter";
  cardsPerPage.value = "2";
  primaryColor.value = "#e33c2f";
  highlightColor.value = "#137b80";
  currentCards = [];
  currentItems = [];
  generatedSettingsDirty = false;
  freeImageData = "";
  freeImageAspectRatio = 1;
  headerImageData = "";
  markerImageData = "";
  spotifyFullQrData = "";
  spotifyPreviewQrData = "";
  youtubePlaylistQrData = "";
  if (freeImageInput) {
    freeImageInput.value = "";
  }
  spotifyFullQrInput.value = "";
  spotifyPreviewQrInput.value = "";
  youtubePlaylistQrInput.value = "";
  updateFreePresetSelection();
  headerImageInput.value = "";
  markerImageInput.value = "";
  isRestoringSettings = false;

  applyCurrentColors();
  updateDesignSettings();
  updateListHelp();
  generateCards();
  setStatus("Saved settings cleared. Paste a list to start again.");
  globalThis.window?.musicProduction?.refreshQuantities();
}

function setCloudButtonsBusy(isBusy) {
  [saveGameButton, loadSavedGameButton, newCloudGameButton, deleteSavedGameButton, importMusicProjectInput, savedGameSelect].forEach((button) => {
    if (button) {
      button.disabled = isBusy;
    }
  });
}

function renderSavedGameOptions() {
  if (!savedGameSelect) {
    return;
  }

  savedGameSelect.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = savedGames.length ? "Choose a saved game" : "No saved games yet";
  savedGameSelect.append(placeholder);

  savedGames.forEach((game) => {
    const option = document.createElement("option");
    option.value = game.id;
    option.textContent = game.name || "Untitled bingo";
    savedGameSelect.append(option);
  });

  savedGameSelect.value = selectedCloudGameId;
}

async function loadSavedGames() {
  if (!supabaseClient) {
    setStatus("Supabase could not load. Check the internet connection and refresh.", true);
    return;
  }

  setCloudButtonsBusy(true);
  const { data, error } = await window.loadBingoGameList(supabaseClient, "music-bingo");
  setCloudButtonsBusy(false);

  if (error) {
    console.error(error);
    setStatus(`Saved games could not load: ${error.message}`, true);
    return;
  }

  savedGames = data || [];
  renderSavedGameOptions();
}

// Only report a successful save after the persisted record has been read back.
let cloudSaveInProgress = false;
function savedJsonMatches(left, right) {
  if (left === right) return true;
  if (left === null || right === null || typeof left !== "object" || typeof right !== "object") return false;
  if (Array.isArray(left) !== Array.isArray(right)) return false;
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  return leftKeys.length === rightKeys.length && leftKeys.every((key, index) =>
    key === rightKeys[index] && savedJsonMatches(left[key], right[key]));
}
function reportCloudSave(state, message, id = "") {
  // A last-operation receipt, not a claim that unsaved editor changes are saved.
  statusMessage.dataset.lastCloudSaveState = state;
  statusMessage.dataset.lastCloudSaveId = id;
  setStatus(message, state !== "verified");
  return {state, id, message};
}
async function saveCloudGame({ asNew = false } = {}) {
  if (cloudSaveInProgress) return {state: "busy", id: selectedCloudGameId};
  if (!supabaseClient) {
    return reportCloudSave("blocked", "Supabase could not load. Check the internet connection and refresh.");
  }
  // The dropdown is a selection, not the identity of the open editor.
  if (!asNew && savedGameSelect && savedGameSelect.value !== selectedCloudGameId) {
    return reportCloudSave("blocked", "Load the selected saved game before saving, or choose Save as new.");
  }
  const name = getProductName() || "Untitled Bingo";
  const payload = {
    name,
    data: JSON.parse(JSON.stringify(getPersistedSettingsSnapshot())),
    updated_at: new Date().toISOString(),
  };
  const previousId = selectedCloudGameId;
  const inserting = asNew || !previousId;
  cloudSaveInProgress = true;
  setCloudButtonsBusy(true);
  statusMessage.dataset.lastCloudSaveState = "saving";
  statusMessage.dataset.lastCloudSaveId = "";
  setStatus("Saving to Supabase and verifying the saved game…");
  let writtenId = "";
  try {
    const query = inserting
      ? supabaseClient.from("bingo_games").insert(payload).select("id").single()
      : supabaseClient.from("bingo_games").update(payload).eq("id", previousId)
        .or("data->>kind.is.null,data->>kind.neq.picture-bingo").select("id").single();
    const { data, error } = await query;
    if (error || !data?.id) throw new Error(error?.message || "No saved record ID was returned.");
    writtenId = String(data.id);
    selectedCloudGameId = writtenId;
    // Read exactly this record, not the entire list. Supabase JSONB may reorder
    // object keys, so compare recursively while keeping array order exact.
    const check = await supabaseClient.from("bingo_games")
      .select("id, name, data").eq("id", writtenId)
      .or("data->>kind.is.null,data->>kind.neq.picture-bingo").single();
    if (check.error || !check.data || String(check.data.id) !== writtenId ||
        check.data.name !== name || !savedJsonMatches(check.data.data, payload.data)) {
      throw new Error(check.error?.message || "Saved data did not match the editor snapshot.");
    }
    await loadSavedGames();
    return reportCloudSave("verified", `Saved "${name}" to Supabase and verified the record.`, writtenId);
  } catch (error) {
    console.error(error);
    // An interrupted write can still have succeeded. Do not insert another
    // record until the saved-game list/ID has been reconciled.
    return reportCloudSave("unverified",
      `Save could not be verified: ${error.message}. Check the saved game before retrying; do not Save as new again.`,
      writtenId || previousId);
  } finally {
    cloudSaveInProgress = false;
    setCloudButtonsBusy(false);
  }
}

async function loadSelectedCloudGame() {
  if (!supabaseClient || !savedGameSelect?.value) {
    setStatus("Choose a saved game to load.", true);
    return;
  }

  setCloudButtonsBusy(true);
  const { data, error } = await supabaseClient
    .from("bingo_games")
    .select("id, name, data")
    .eq("id", savedGameSelect.value)
    .or("data->>kind.is.null,data->>kind.neq.picture-bingo")
    .single();
  setCloudButtonsBusy(false);

  if (error) {
    console.error(error);
    setStatus(`Game could not be loaded: ${error.message}`, true);
    return;
  }

  selectedCloudGameId = data.id;
  applySettingsSnapshot(data.data);
  saveSettings();
  renderSavedGameOptions();
  setStatus(`Loaded "${data.name || "Untitled bingo"}".`);
}

async function deleteSelectedCloudGame() {
  if (!supabaseClient || !savedGameSelect?.value) {
    setStatus("Choose a saved game to delete.", true);
    return;
  }

  const game = savedGames.find((savedGame) => savedGame.id === savedGameSelect.value);
  const confirmed = window.confirm(`Delete "${game?.name || "this saved game"}" from Supabase?`);
  if (!confirmed) {
    return;
  }

  setCloudButtonsBusy(true);
  const { error } = await supabaseClient
    .from("bingo_games")
    .delete()
    .eq("id", savedGameSelect.value)
    .or("data->>kind.is.null,data->>kind.neq.picture-bingo");
  setCloudButtonsBusy(false);

  if (error) {
    console.error(error);
    setStatus(`Game could not be deleted: ${error.message}`, true);
    return;
  }

  selectedCloudGameId = "";
  await loadSavedGames();
  setStatus("Saved game deleted.");
}

function updateListHelp() {
  const itemCount = parseItems(inputs.items.value).length;
  if (itemCount === 0) {
    listHelp.textContent = "Paste one item per line. Commas also work, but one per line is easiest to check.";
  } else if (itemCount < 24) {
    listHelp.textContent = `${itemCount} unique item${itemCount === 1 ? "" : "s"} added. Add at least 24 for a full card with one free square.`;
  } else if (itemCount < 50) {
    listHelp.textContent = `${itemCount} unique items added. This works, but 50-75 gives better variety across multiple cards.`;
  } else {
    listHelp.textContent = `${itemCount} unique items added. Great list size. Around 75 is ideal when generating lots of cards.`;
  }
}

function getHelpfulChecks(items, requestedCount) {
  if (items.length < 24) {
    return [];
  }

  const checks = [];
  const longestItem = items.reduce((longest, item) => item.length > longest.length ? item : longest, "");
  const hasVeryLongWord = items.some((item) => item.split(/\s+/).some((word) => word.length > 16));
  const freeLabel = inputs.freeText.value.trim();

  if (items.length < 50) {
    checks.push("For better variety across lots of cards, 50-75 items works better than a short list.");
  }

  if (items.length !== 75) {
    checks.push(`This list has ${items.length} unique song${items.length === 1 ? "" : "s"}. For your Etsy packs, it should be exactly 75. Check for duplicates or missing songs.`);
  }

  if (requestedCount > 30 && items.length < 60) {
    checks.push("You are making quite a few cards from this list. Add more items if you want the cards to feel more different.");
  }

  if (longestItem.length > 52) {
    checks.push("Some items are very long and may print smaller. Shorten long titles or remove extra featuring details if needed.");
  } else if (hasVeryLongWord) {
    checks.push("Some long words or artist names may need extra space. Check the preview before printing.");
  }

  if (cardsPerPage.value === "2" && freeLabel.length > 16 && !getFreeImageSrc()) {
    checks.push("The free square is much smaller in 2-per-page mode, so short free-square text will print best.");
  }

  return checks;
}

function renderHelpfulChecks(checks) {
  qualityWarnings.replaceChildren();
  checks.forEach((check) => {
    const item = document.createElement("li");
    item.textContent = check;
    qualityWarnings.append(item);
  });
}

function getProductionChecklistMissingItems() {
  const missing = [];

  if (!headerImageData) {
    missing.push("header image");
  }
  if (!markerImageData) {
    missing.push("bingo marker image");
  }
  if (!inputs.spotifyFullUrl.value.trim()) {
    missing.push("full Spotify playlist link");
  }
  if (!inputs.spotifyPreviewUrl.value.trim()) {
    missing.push("embedded preview playlist link");
  }
  if (!getSpotifyFullQrData()) {
    missing.push("full playlist QR code");
  }
  if (!getSpotifyPreviewQrData()) {
    missing.push("preview playlist QR code");
  }

  return missing;
}

function validateReadyToExport(exportType) {
  if (generatedSettingsDirty) {
    setStatus("Your song list or card count changed. Click Generate cards before printing or saving PDFs.", true);
    return false;
  }

  if ((exportType === "cards-full" || exportType === "cards-two-up" || exportType === "current") && currentCards.length === 0) {
    setStatus("Click Generate cards before printing or saving PDFs.", true);
    return false;
  }

  if (currentItems.length !== 75) {
    setStatus(`This game has ${currentItems.length || parseItems(inputs.items.value).length} unique song${currentItems.length === 1 ? "" : "s"}. You need exactly 75 before exporting. Check for duplicates, then click Generate cards.`, true);
    return false;
  }

  if (exportType !== "cards-full" && exportType !== "cards-two-up" && getMasterListItems().length !== currentItems.length) {
    setStatus(`The separate master song list must have ${currentItems.length} unique entries, one per line, or be left blank.`, true);
    return false;
  }

  const missingItems = getProductionChecklistMissingItems();
  if (missingItems.length > 0) {
    setStatus(`Add these before exporting: ${missingItems.join(", ")}.`, true);
    return false;
  }

  return true;
}

function updateDesignSettings() {
  if (pageSize.value === "5x7" && cardsPerPage.value === "2") {
    cardsPerPage.value = "1";
  }

  document.body.dataset.page = pageSize.value;
  document.body.dataset.cardsPerPage = cardsPerPage.value;
  const printSizes = {
    letter: {
      1: "8.5in 11in",
      2: "11in 8.5in",
    },
    a4: {
      1: "210mm 297mm",
      2: "297mm 210mm",
    },
    "5x7": {
      1: "5in 7in",
    },
  };
  printPageStyle.textContent = `@page { size: ${printSizes[pageSize.value][cardsPerPage.value]}; margin: 0; }`;
  updatePreviewScale();
  fitAllSquareText();
}

function updateCustomColors() {
  applyCurrentColors();
}

function applyCurrentColors() {
  const colorTargets = [document.documentElement, document.body];
  colorTargets.forEach((target) => {
    target.style.setProperty("--accent", primaryColor.value);
    target.style.setProperty("--accent-2", highlightColor.value);
    target.style.setProperty("--title-color", primaryColor.value);
    target.style.setProperty("--occasion-color", highlightColor.value);
  });
}

function resetTextFitClasses(square) {
  square.classList.remove("text-tight", "text-medium", "text-long", "text-xlong");
  square.style.fontSize = "";
}

function getFreeImageSrc() {
  if (selectedFreePreset === "custom" && freeImageData) {
    return freeImageData;
  }

  return freePresetImages[selectedFreePreset] || "";
}

function createFreePresetOption(preset) {
  const label = document.createElement("label");
  label.className = "free-preset-option";

  const input = document.createElement("input");
  input.type = "radio";
  input.name = "freePreset";
  input.value = preset.id;

  const image = document.createElement("img");
  image.src = preset.src;
  image.alt = "";

  label.append(input, image, preset.label);
  return label;
}

async function loadFreePresetManifest() {
  try {
    const response = await fetch(`${freePresetBasePath}manifest.json?v=20260503-free-presets`, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Free preset manifest failed with ${response.status}`);
    }

    const presets = await response.json();
    freePresetImages = {};
    presets.forEach((preset) => {
      if (!preset.id || !preset.src) {
        return;
      }

      const normalizedPreset = {
        id: preset.id,
        label: preset.label || preset.id,
        src: preset.src.startsWith("http") || preset.src.startsWith("/") ? preset.src : `${freePresetBasePath}${encodeURIComponent(preset.src)}?v=20260504`,
      };
      freePresetImages[normalizedPreset.id] = normalizedPreset.src;

      if (!freePresetGrid.querySelector(`input[name="freePreset"][value="${normalizedPreset.id}"]`)) {
        freePresetGrid.append(createFreePresetOption(normalizedPreset));
      }
    });
  } catch (error) {
    console.warn(error);
  } finally {
    if (selectedFreePreset !== "text" && selectedFreePreset !== "custom" && !freePresetImages[selectedFreePreset]) {
      selectedFreePreset = "text";
    }
    updateFreePresetSelection();
    if (currentCards.length > 0 || currentItems.length > 0) {
      renderCurrentOutput();
    } else {
      generateCards();
    }
  }
}

function updateFreePresetSelection() {
  const selected = freePresetGrid?.querySelector(`input[name="freePreset"][value="${selectedFreePreset}"]`);
  if (selected) {
    selected.checked = true;
  }
}

function formatTitleText(value) {
  const trimmed = value.trim();
  if (!trimmed || trimmed !== trimmed.toUpperCase()) {
    return trimmed;
  }

  return trimmed.split(/(\s+|-|\/)/).map((part) => {
    if (!/[A-Z]/.test(part) || /[./]/.test(part)) {
      return part;
    }
    return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
  }).join("");
}

function parseMusicItem(value) {
  const trimmed = value.trim();
  const separatorPatterns = [
    /\s+\|\s+/,
    /\s+[–—]\s+/,
    /\s+-\s+/,
    /\s+by\s+/i,
    /\s*[|]\s*/,
    /\s+[–—]\s*/,
    /\s+-\s*/,
  ];

  for (const pattern of separatorPatterns) {
    const parts = trimmed.split(pattern);
    if (parts.length >= 2 && parts[0].trim() && parts.slice(1).join(" ").trim()) {
      return {
        title: formatTitleText(parts[0]),
        artist: parts.slice(1).join(" ").trim().toLocaleUpperCase("en-US"),
      };
    }
  }

  const looseHyphenMatch = trimmed.match(/^(.+?)[-–—](.+)$/);
  if (looseHyphenMatch) {
    return {
      title: formatTitleText(looseHyphenMatch[1]),
      artist: looseHyphenMatch[2].trim().toLocaleUpperCase("en-US"),
    };
  }

  return null;
}

function createSquare(value) {
  const square = document.createElement("div");
  square.className = "square";

  if (value === "__FREE__") {
    square.classList.add("free");
    const freeImageSrc = getFreeImageSrc();
    if (freeImageSrc) {
      const image = document.createElement("img");
      image.src = freeImageSrc;
      image.alt = inputs.freeText.value.trim() || "Free square";
      square.append(image);
    } else {
      const freeLabel = inputs.freeText.value.trim() || "FREE";
      square.textContent = freeLabel;
      applyTextFitClasses(square, freeLabel);
    }
    return square;
  }

  const musicItem = parseMusicItem(value);
  if (musicItem) {
    const title = document.createElement("span");
    title.className = "song-title";
    title.textContent = musicItem.title;

    const artist = document.createElement("span");
    artist.className = "song-artist";
    artist.textContent = musicItem.artist;

    square.classList.add("music-square");
    square.append(title, artist);
  } else {
    square.textContent = value;
  }
  applyTextFitClasses(square, value);
  return square;
}

function applyTextFitClasses(square, value) {
  if (value.split(/\s+/).some((word) => word.length > 12)) {
    square.classList.add("text-tight");
  }
  if (value.length > 42) {
    square.classList.add("text-xlong");
  } else if (value.length > 30) {
    square.classList.add("text-long");
  } else if (value.length > 18) {
    square.classList.add("text-medium");
  }
}

function fitSquareText(square) {
  if (square.querySelector("img")) {
    return;
  }

  square.style.fontSize = "";
  const computed = getComputedStyle(square);
  const baseSize = Number.parseFloat(computed.fontSize);
  const minimumSize = cardsPerPage.value === "2" ? 5.8 : 8;
  let size = baseSize;
  const artist = square.classList.contains("music-square") ? square.children[1] : null;
  if (artist) artist.style.fontSize = "";

  const overflows = () => {
    if (square.scrollHeight > square.clientHeight || square.scrollWidth > square.clientWidth) return true;
    if (!square.classList.contains("music-square")) return false;
    // Centred grid content can overflow above the cell without increasing scrollHeight.
    const box = square.getBoundingClientRect();
    const scaleY = square.offsetHeight ? box.height / square.offsetHeight : 1;
    const insetTop = (Number.parseFloat(computed.borderTopWidth) + Number.parseFloat(computed.paddingTop)) * scaleY;
    const insetBottom = (Number.parseFloat(computed.borderBottomWidth) + Number.parseFloat(computed.paddingBottom)) * scaleY;
    return [...square.children].some((child) => {
      const text = child.getBoundingClientRect();
      return text.top < box.top + insetTop - 0.5 || text.bottom > box.bottom - insetBottom + 0.5;
    });
  };

  if (artist) {
    const title = square.children[0];
    title.style.whiteSpace = "";
    const shrinkTitle = () => {
      size = Math.max(minimumSize, size - 0.5);
      square.style.fontSize = `${size}px`;
    };
    let artistSize = baseSize;
    const shrinkArtist = () => {
      artistSize = Math.max(minimumSize, artistSize - 0.5);
      artist.style.fontSize = `${artistSize}px`;
    };
    if (/^\S+$/.test(title.textContent.trim())) {
      title.style.whiteSpace = "nowrap";
      while (size > minimumSize && title.scrollWidth > title.clientWidth) {
        artist.style.fontSize = `${artistSize}px`;
        shrinkTitle();
      }
      if (title.scrollWidth > title.clientWidth) title.style.whiteSpace = "";
    }
    // Fit unbreakable artist names to the width before balancing vertical space.
    while (artistSize > minimumSize && artist.scrollWidth > artist.clientWidth) shrinkArtist();
    while ((size > minimumSize || artistSize > minimumSize) && overflows()) {
      if (artistSize > minimumSize && (size <= minimumSize || artistSize > size * 0.85)) {
        shrinkArtist();
      } else {
        shrinkTitle();
      }
    }
    return;
  }

  while (size > minimumSize && overflows()) {
    size = Math.max(minimumSize, size - 0.5);
    square.style.fontSize = `${size}px`;
  }
}

function fitAllSquareText() {
  requestAnimationFrame(() => {
    document.querySelectorAll(".square").forEach(fitSquareText);
  });
}

function getCurrentPageSize() {
  const [pageWidth, pageHeight] = pageDimensions[pageSize.value];
  const isTwoUp = cardsPerPage.value === "2";
  const cardWidth = isTwoUp ? pageHeight / 2 : pageWidth;
  const cardHeight = isTwoUp ? (pageHeight / 2) * (pageHeight / pageWidth) : pageHeight;
  return {
    pageWidth,
    pageHeight,
    sheetWidth: isTwoUp ? pageHeight : pageWidth,
    sheetHeight: isTwoUp ? pageWidth : pageHeight,
    cardWidth,
    cardHeight,
    orientation: isTwoUp ? "landscape" : "portrait",
  };
}

function getProductNameForFilename() {
  return getProductName()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || "bingo";
}

function getProductNameForTitle() {
  return getProductName()
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim() || "Bingo";
}

function getProductionFolderName() {
  return getProductNameForTitle();
}

function getProductionFileBaseName() {
  return getProductNameForTitle();
}

function getPdfFilename(exportType = "current") {
  if (exportType === "extras") return "START HERE - How to play & playlist links.pdf";
  const productName = getProductNameForFilename();
  const suffixes = {
    "cards-full": "bingo-cards",
    "cards-two-up": "bingo-cards-2-to-a-page",
    extras: "instructions",
    current: cardsPerPage.value === "2" ? "bingo-cards-2-to-a-page" : "bingo-cards",
  };
  return `${productName}-${suffixes[exportType] || suffixes.current}.pdf`;
}

function getPrintDocumentTitle(exportType) {
  if (exportType === "extras") return "START HERE: How to play & playlist links";
  const productName = getProductNameForTitle();
  const suffixes = {
    "cards-full": "Bingo Cards",
    "cards-two-up": "Bingo Cards 2 to a page",
    extras: "Instructions",
  };
  return `${productName} ${suffixes[exportType] || "Bingo Cards"}`;
}

function getProductionPdfFilename(cardCount, fileType) {
  if (fileType === "instructions") return getPdfFilename("extras");
  const baseName = getProductionFileBaseName();
  const suffixes = {
    full: "Bingo Cards",
    twoUp: "Bingo Cards 2 to a page",
    instructions: "Instructions",
  };
  return `${baseName} ${suffixes[fileType]}.pdf`;
}

function cloneForPdf(page, width, height) {
  const clone = page.cloneNode(true);
  clone.style.width = `${width}px`;
  clone.style.height = `${height}px`;
  clone.style.margin = "0";
  clone.style.transform = "none";
  clone.style.boxShadow = "none";
  clone.style.setProperty("--preview-scale", "1");
  return clone;
}

function createPdfSheet(width, height, isTwoUp = false) {
  const sheet = document.createElement("div");
  sheet.className = `pdf-export-sheet${isTwoUp ? " two-up" : ""}`;
  sheet.style.width = `${width}px`;
  sheet.style.height = `${height}px`;
  return sheet;
}

function createPdfExportArea({ includeCards = true, includeExtras = true } = {}) {
  const sizing = getCurrentPageSize();
  const exportArea = document.createElement("div");
  exportArea.className = "pdf-export-area";
  exportArea.style.width = `${sizing.sheetWidth}px`;
  exportArea.style.setProperty("--screen-page-width", `${sizing.cardWidth}px`);
  exportArea.style.setProperty("--screen-page-height", `${sizing.cardHeight}px`);

  if (includeCards) {
    const cards = [...cardsContainer.querySelectorAll(".bingo-card")];
    for (let index = 0; index < cards.length; index += cardsPerPage.value === "2" ? 2 : 1) {
      const sheet = createPdfSheet(sizing.sheetWidth, sizing.sheetHeight, cardsPerPage.value === "2");
      sheet.append(cloneForPdf(cards[index], sizing.cardWidth, sizing.cardHeight));
      if (cardsPerPage.value === "2" && cards[index + 1]) {
        sheet.append(cloneForPdf(cards[index + 1], sizing.cardWidth, sizing.cardHeight));
      }
      exportArea.append(sheet);
    }
  }

  if (includeExtras) {
    [...extrasContainer.querySelectorAll(".extra-page")].forEach((page) => {
      const sheet = createPdfSheet(sizing.sheetWidth, sizing.sheetHeight);
      sheet.append(cloneForPdf(page, sizing.sheetWidth, sizing.sheetHeight));
      exportArea.append(sheet);
    });
  }

  return { exportArea, sizing };
}

function addPdfExportOverrides(clonedDocument) {
  const style = clonedDocument.createElement("style");
  style.textContent = `
    .pdf-export-area,
    .pdf-export-sheet,
    .pdf-export-area .bingo-card,
    .pdf-export-area .extra-page {
      box-shadow: none !important;
    }

    .pdf-export-area .card-header {
      background: #fff !important;
      background-image: none !important;
    }

    .pdf-export-area .square.free {
      background: #fff !important;
    }

    .pdf-export-area .instructions-page section,
    .pdf-export-area .marker-token {
      background: #fff !important;
    }

    .pdf-export-area .bingo-pack.instructions-page .free-bonus {
      background: rgba(233, 35, 124, 0.09) !important;
    }
  `;
  clonedDocument.head.append(style);
}

function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  const value = Number.parseInt(clean.length === 3
    ? clean.split("").map((letter) => letter + letter).join("")
    : clean, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mixWithWhite(hex, amount = 0.85) {
  const [red, green, blue] = hexToRgb(hex);
  return [
    Math.round(red + (255 - red) * amount),
    Math.round(green + (255 - green) * amount),
    Math.round(blue + (255 - blue) * amount),
  ];
}

function setPdfColor(pdf, method, color) {
  const rgb = Array.isArray(color) ? color : hexToRgb(color);
  pdf[method](rgb[0], rgb[1], rgb[2]);
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function drawFittedText(pdf, text, x, y, width, height, options = {}) {
  const {
    align = "center",
    valign = "middle",
    maxSize = 14,
    minSize = 6,
    font = "helvetica",
    style = "bold",
    color = "#191714",
    lineHeight = 1.12,
  } = options;
  let fontSize = maxSize;
  let lines = [];

  pdf.setFont(font, style);
  setPdfColor(pdf, "setTextColor", color);

  do {
    pdf.setFontSize(fontSize);
    lines = pdf.splitTextToSize(text, width);
    if (lines.length * fontSize * lineHeight <= height) {
      break;
    }
    fontSize -= 0.5;
  } while (fontSize > minSize);

  const renderedHeight = lines.length * fontSize * lineHeight;
  const startY = valign === "top"
    ? y + fontSize
    : y + ((height - renderedHeight) / 2) + fontSize;
  const textX = align === "left" ? x : x + width / 2;

  lines.forEach((line, index) => {
    pdf.text(line, textX, startY + index * fontSize * lineHeight, { align });
  });
}

function drawBingoCardPdf(pdf, cardItems, x, y, width, height) {
  const primary = primaryColor.value;
  const highlight = highlightColor.value;
  const muted = "#70685f";
  const scale = width / 816;
  const paddingX = width * 0.052;
  const paddingTop = height * 0.028;
  const paddingBottom = height * 0.022;
  const headerHeight = height * 0.19;
  const footerHeight = height * 0.045;
  const gridGap = width * 0.016;
  const gridTop = y + paddingTop + headerHeight + height * 0.02;
  const gridHeight = height - paddingTop - paddingBottom - headerHeight - footerHeight - height * 0.04;
  const gridWidth = width - paddingX * 2;
  const cellSize = Math.min((gridWidth - gridGap * 4) / 5, (gridHeight - gridGap * 4) / 5);
  const gridX = x + (width - (cellSize * 5 + gridGap * 4)) / 2;
  const footerY = gridTop + cellSize * 5 + gridGap * 4 + height * 0.018;

  setPdfColor(pdf, "setDrawColor", primary);
  pdf.setLineWidth(Math.max(1, 2 * scale));
  pdf.rect(x, y, width, height);

  setPdfColor(pdf, "setDrawColor", primary);
  pdf.setLineWidth(Math.max(2, 4 * scale));
  pdf.line(x + paddingX, y + paddingTop + headerHeight, x + width - paddingX, y + paddingTop + headerHeight);

  cardItems.forEach((value, index) => {
    const col = index % 5;
    const row = Math.floor(index / 5);
    const cellX = gridX + col * (cellSize + gridGap);
    const cellY = gridTop + row * (cellSize + gridGap);
    const isFree = value === "__FREE__";

    setPdfColor(pdf, "setDrawColor", isFree ? primary : highlight);
    setPdfColor(pdf, "setFillColor", isFree ? mixWithWhite(highlight, 0.83) : "#ffffff");
    pdf.setLineWidth(Math.max(0.6, isFree ? 2 * scale : 1 * scale));
    pdf.roundedRect(cellX, cellY, cellSize, cellSize, 5 * scale, 5 * scale, "FD");

    if (isFree && freeImageData) {
      try {
        const imageFormat = freeImageData.includes("image/jpeg") || freeImageData.includes("image/jpg") ? "JPEG" : "PNG";
        const imageBox = cellSize * 0.72;
        const imageRatio = freeImageAspectRatio > 0 ? freeImageAspectRatio : 1;
        const imageWidth = imageRatio >= 1 ? imageBox : imageBox * imageRatio;
        const imageHeight = imageRatio >= 1 ? imageBox / imageRatio : imageBox;
        const imageX = cellX + (cellSize - imageWidth) / 2;
        const imageY = cellY + (cellSize - imageHeight) / 2;
        pdf.addImage(freeImageData, imageFormat, imageX, imageY, imageWidth, imageHeight);
      } catch {
        drawFittedText(pdf, inputs.freeText.value.trim() || "FREE", cellX + 6, cellY + 6, cellSize - 12, cellSize - 12, {
          maxSize: 18 * scale,
          minSize: 6,
          color: primary,
        });
      }
      return;
    }

    drawFittedText(pdf, isFree ? (inputs.freeText.value.trim() || "FREE") : value, cellX + 7 * scale, cellY + 7 * scale, cellSize - 14 * scale, cellSize - 14 * scale, {
      maxSize: isFree ? 20 * scale : 15.5 * scale,
      minSize: cardsPerPage.value === "2" ? 5.5 : 7.5,
      color: isFree ? primary : "#191714",
      lineHeight: 1.1,
    });
  });

  const footerText = inputs.footerText.value.trim();
  if (footerText) {
    setPdfColor(pdf, "setDrawColor", highlight);
    pdf.setLineWidth(Math.max(1, 1.5 * scale));
    pdf.line(x + paddingX, footerY, x + width - paddingX, footerY);
    drawFittedText(pdf, footerText, x + paddingX, footerY + footerHeight * 0.18, width - paddingX * 2, footerHeight * 0.55, {
      maxSize: clamp(15 * scale, 6, 16),
      minSize: 5,
      color: muted,
    });
  }
}

function addPdfPage(pdf, sizing, pageIndex) {
  if (pageIndex > 0) {
    pdf.addPage([sizing.sheetWidth, sizing.sheetHeight], sizing.orientation);
  }
}

function drawInstructionsPdf(pdf, sizing, pageIndex) {
  addPdfPage(pdf, sizing, pageIndex);
  const margin = sizing.sheetWidth * 0.08;
  let y = sizing.sheetHeight * 0.11;
  drawFittedText(pdf, "Game guide", margin, y, sizing.sheetWidth - margin * 2, 34, {
    maxSize: 20,
    color: highlightColor.value,
    font: "helvetica",
  });
  y += 40;
  drawFittedText(pdf, "How to play", margin, y, sizing.sheetWidth - margin * 2, 64, {
    maxSize: 48,
    minSize: 24,
    font: "times",
    style: "bold",
    color: primaryColor.value,
  });
  y += 90;
  const steps = [
    "Print the bingo cards and give one card to each player.",
    "Print the master checklist for the host to use as the call sheet.",
    "Choose your winning pattern before the game starts.",
    "Call items in any order and tick each one off as it is used.",
    "Players cover matching squares with markers, counters, or a pen.",
    "The first player to complete the chosen pattern calls Bingo.",
  ];
  steps.forEach((step, index) => {
    drawFittedText(pdf, `${index + 1}. ${step}`, margin, y, sizing.sheetWidth - margin * 2, 34, {
      align: "left",
      valign: "top",
      maxSize: 18,
      minSize: 10,
      style: "normal",
    });
    y += 42;
  });
  y += 18;
  drawFittedText(pdf, "Common winning patterns", margin, y, sizing.sheetWidth - margin * 2, 32, {
    align: "left",
    maxSize: 22,
    color: primaryColor.value,
  });
  y += 34;
  drawFittedText(pdf, "One row, one column, a diagonal line, four corners, or a full house.", margin, y, sizing.sheetWidth - margin * 2, 50, {
    align: "left",
    maxSize: 18,
    style: "normal",
  });
}

function drawMasterListPdf(pdf, sizing, pageIndex, items) {
  addPdfPage(pdf, sizing, pageIndex);
  const margin = sizing.sheetWidth * 0.055;
  const sortedItems = [...items].sort((first, second) => first.localeCompare(second, undefined, { sensitivity: "base" }));
  drawFittedText(pdf, "Complete Songlist", margin, 42, sizing.sheetWidth - margin * 2, 54, {
    maxSize: 40,
    font: "times",
    style: "bold",
    color: primaryColor.value,
  });
  const columns = cardsPerPage.value === "2" ? 4 : 3;
  const rows = Math.ceil(sortedItems.length / columns);
  const top = 120;
  const columnWidth = (sizing.sheetWidth - margin * 2) / columns;
  const rowHeight = Math.min(24, (sizing.sheetHeight - top - 60) / rows);

  sortedItems.forEach((item, index) => {
    const column = Math.floor(index / rows);
    const row = index % rows;
    const x = margin + column * columnWidth;
    const y = top + row * rowHeight;
    setPdfColor(pdf, "setDrawColor", highlightColor.value);
    pdf.rect(x, y + 4, 10, 10);
    drawFittedText(pdf, `${String(index + 1).padStart(2, "0")}  ${item}`, x + 16, y, columnWidth - 20, rowHeight, {
      align: "left",
      maxSize: 11,
      minSize: 6,
      style: "bold",
    });
  });
}

function drawMarkersPdf(pdf, sizing, pageIndex) {
  addPdfPage(pdf, sizing, pageIndex);
  const across = cardsPerPage.value === "2" ? 11 : 6;
  const down = cardsPerPage.value === "2" ? 9 : 7;
  const margin = sizing.sheetWidth * 0.05;
  const top = 105;
  const gap = 8;
  const token = Math.min((sizing.sheetWidth - margin * 2 - gap * (across - 1)) / across, (sizing.sheetHeight - top - 50 - gap * (down - 1)) / down);
  drawFittedText(pdf, "Bingo markers", margin, 42, sizing.sheetWidth - margin * 2, 50, {
    maxSize: 38,
    font: "times",
    style: "bold",
    color: primaryColor.value,
  });
  for (let index = 0; index < across * down; index += 1) {
    const col = index % across;
    const row = Math.floor(index / across);
    const x = margin + col * (token + gap);
    const y = top + row * (token + gap);
    setPdfColor(pdf, "setDrawColor", highlightColor.value);
    setPdfColor(pdf, "setFillColor", mixWithWhite(highlightColor.value, 0.86));
    pdf.circle(x + token / 2, y + token / 2, token / 2, "FD");
    drawFittedText(pdf, getProductName() || "Bingo", x + token * 0.12, y + token * 0.16, token * 0.76, token * 0.45, {
      maxSize: token * 0.12,
      minSize: 4,
      color: primaryColor.value,
    });
    drawFittedText(pdf, "BINGO", x + token * 0.16, y + token * 0.6, token * 0.68, token * 0.22, {
      maxSize: token * 0.13,
      minSize: 4,
      color: highlightColor.value,
      font: "times",
    });
  }
}

function setPdfBusy(isBusy) {
  printFullSizeButton.disabled = isBusy;
  printTwoUpButton.disabled = isBusy;
  printExtrasButton.disabled = isBusy;
  pngSamplePackButton.disabled = isBusy;
  productionFolderButton.disabled = isBusy;
  customerFilesButton.disabled = isBusy;
  form.querySelector("#generateButton").disabled = isBusy;
  resetButton.disabled = isBusy;
  printFullSizeButton.textContent = isBusy ? "Preparing..." : "Print full size cards";
  printTwoUpButton.textContent = isBusy ? "Preparing..." : "Print 2-up cards";
  printExtrasButton.textContent = isBusy ? "Preparing..." : "Print instructions";
  pngSamplePackButton.textContent = isBusy ? "Preparing..." : "PNG sample pack";
  productionFolderButton.textContent = isBusy ? "Preparing..." : "Export production folders";
  customerFilesButton.textContent = isBusy ? "Preparing..." : "Download selected customer files";
}

function getExportSettingsSnapshot() {
  return {
    pageSize: pageSize.value,
    cardsPerPage: cardsPerPage.value,
  };
}

function restoreExportSettings(previousSettings) {
  pageSize.value = previousSettings.pageSize;
  cardsPerPage.value = previousSettings.cardsPerPage;
  updateDesignSettings();
  renderCurrentOutput();
}

function applyExportMode(exportType) {
  if (exportType === "cards-full") {
    cardsPerPage.value = "1";
  } else if (exportType === "extras") {
    if (pageSize.value === "5x7") {
      pageSize.value = "letter";
    }
    cardsPerPage.value = "1";
  } else if (exportType === "cards-two-up") {
    if (pageSize.value === "5x7") {
      pageSize.value = "letter";
    }
    cardsPerPage.value = "2";
  }
}

async function waitForPrintableImages(container = document) {
  const images = [...container.querySelectorAll("img")];
  await Promise.all(images.map((image) => {
    if (image.complete && image.naturalWidth > 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      image.addEventListener("load", resolve, { once: true });
      image.addEventListener("error", resolve, { once: true });
    });
  }));
}

function createPngExportArea(width, height) {
  const exportArea = document.createElement("div");
  exportArea.className = "pdf-export-area png-export-area";
  exportArea.style.width = `${width}px`;
  exportArea.style.minHeight = `${height}px`;
  exportArea.style.setProperty("--screen-page-width", `${width}px`);
  exportArea.style.setProperty("--screen-page-height", `${height}px`);
  return exportArea;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function canvasToBlob(canvas, type = "image/png", quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("Canvas could not be exported."));
      }
    }, type, quality);
  });
}

function dataUrlToBlob(dataUrl) {
  const [metadata, data] = dataUrl.split(",");
  const mimeMatch = metadata.match(/^data:([^;]+);base64$/);
  if (!mimeMatch || !data) {
    throw new Error("Unsupported data URL.");
  }

  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: mimeMatch[1] });
}

async function renderElementToPngBlob(element) {
  await waitForPrintableImages(element);
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const canvas = await html2canvas(element, {
    backgroundColor: "#ffffff",
    scale: pngExportScale,
    useCORS: true,
    allowTaint: true,
    logging: false,
    onclone: addPdfExportOverrides,
  });
  return canvasToBlob(canvas);
}

async function addElementPngToZip(zip, filename, element, width, height) {
  const exportArea = createPngExportArea(width, height);
  exportArea.append(element);
  document.body.append(exportArea);

  try {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const blob = await renderElementToPngBlob(element);
    zip.file(filename, blob);
  } finally {
    exportArea.remove();
  }
}

async function withTemporaryCardLayout(cardsPerPageValue, callback) {
  const previousSettings = getExportSettingsSnapshot();
  cardsPerPage.value = cardsPerPageValue;
  updateDesignSettings();
  renderCurrentOutput();

  try {
    return await callback();
  } finally {
    restoreExportSettings(previousSettings);
  }
}

function createTwoUpSampleSheet(cardElements, startIndex, sizing) {
  const sheet = createPdfSheet(sizing.sheetWidth, sizing.sheetHeight, true);
  sheet.append(cloneForPdf(cardElements[startIndex], sizing.cardWidth, sizing.cardHeight));
  if (cardElements[startIndex + 1]) {
    sheet.append(cloneForPdf(cardElements[startIndex + 1], sizing.cardWidth, sizing.cardHeight));
  }
  return sheet;
}

function renderInstructionsForCount(cardCount) {
  const previousCount = inputs.count.value;
  inputs.count.value = String(cardCount);
  try {
    const page = renderInstructions();
    page.classList.add("png-sample-instructions-page");
    return page;
  } finally {
    inputs.count.value = previousCount;
  }
}

async function exportPngSamplePack() {
  if (!validateReadyToExport("current")) {
    return;
  }

  if (!window.html2canvas || !window.JSZip) {
    setStatus("The PNG exporter is still loading. Please try again in a moment.", true);
    return;
  }

  const originalCardsPerPage = cardsPerPage.value;
  const zip = new JSZip();
  const baseName = getProductNameForFilename();
  const brandId = getCurrentBrand().id;
  const previousBrandDisabled = brandSelect.disabled;

  brandSelect.disabled = true;
  setPdfBusy(true);
  setStatus("Creating PNG sample pack...");

  try {
    if (brandId === "all-occasions-bingo") {
      zip.file("assets/listing-data.json", JSON.stringify({
        version: 1,
        title: getProductName(),
        previewUrl: inputs.spotifyPreviewUrl.value.trim(),
        spotifyUrl: inputs.spotifyFullUrl.value.trim(),
      }, null, 2));
    }
    const previewQrData = getSpotifyPreviewQrData();
    if (previewQrData) {
      zip.file("assets/preview-qr.png", dataUrlToBlob(previewQrData));
    }
    if (markerImageData) {
      zip.file("assets/bingo-marker.png", dataUrlToBlob(markerImageData));
    }

    await withTemporaryCardLayout("1", async () => {
      const sizing = getCurrentPageSize();
      const cards = [...cardsContainer.querySelectorAll(".bingo-card")].slice(0, 20);
      for (const [index, card] of cards.entries()) {
        const clone = cloneForPdf(card, sizing.cardWidth, sizing.cardHeight);
        await addElementPngToZip(zip, `full-size-cards/card-${String(index + 1).padStart(2, "0")}.png`, clone, sizing.cardWidth, sizing.cardHeight);
        setStatus(`Creating PNG sample pack... full-size card ${index + 1} of ${cards.length}`);
      }
    });

    await withTemporaryCardLayout("2", async () => {
      const sizing = getCurrentPageSize();
      const cards = [...cardsContainer.querySelectorAll(".bingo-card")].slice(0, 4);
      for (let index = 0; index < Math.min(2, Math.ceil(cards.length / 2)); index += 1) {
        const sheet = createTwoUpSampleSheet(cards, index * 2, sizing);
        await addElementPngToZip(zip, `two-up-cards/two-up-${String(index + 1).padStart(2, "0")}.png`, sheet, sizing.sheetWidth, sizing.sheetHeight);
        setStatus(`Creating PNG sample pack... 2-up sheet ${index + 1}`);
      }
    });

    await withTemporaryCardLayout("1", async () => {
      const sizing = getCurrentPageSize();
      const markerPages = renderMarkers();
      for (const [index, page] of markerPages.entries()) {
        await addElementPngToZip(zip, `extras/bingo-markers-${index === 0 ? "large" : "small"}.png`, page, sizing.sheetWidth, sizing.sheetHeight);
      }

      const masterPages = renderMasterList(getMasterListItems());
      for (const [index, page] of masterPages.entries()) {
        await addElementPngToZip(zip, `extras/complete-songlist-${String(index + 1).padStart(2, "0")}.png`, page, sizing.sheetWidth, sizing.sheetHeight);
      }

      for (const cardCount of [50, 100, 200, 300]) {
        const page = renderInstructionsForCount(cardCount);
        await addElementPngToZip(zip, `instructions/instructions-${cardCount}-cards.png`, page, sizing.sheetWidth, sizing.sheetHeight);
      }
    });

    const blob = await zip.generateAsync({ type: "blob" });
    downloadBlob(blob, `${baseName}-${brandId}-png-sample-pack.zip`);
    setStatus("Downloaded PNG sample pack.");
  } catch (error) {
    console.error(error);
    setStatus("The PNG sample pack could not be created. Please try again.", true);
  } finally {
    brandSelect.disabled = previousBrandDisabled;
    cardsPerPage.value = originalCardsPerPage;
    updateDesignSettings();
    renderCurrentOutput();
    setPdfBusy(false);
  }
}

function addBingoPdfLinks(pdf, sheet, sizing) {
  const bounds = sheet.getBoundingClientRect();
  sheet.querySelectorAll(".bingo-pack.instructions-page a[href], .bingo-thank-you a[href], .bingo-pack .free-bonus img").forEach(element => {
    const rect = element.getBoundingClientRect();
    pdf.link(
      (rect.left - bounds.left) * sizing.sheetWidth / bounds.width,
      (rect.top - bounds.top) * sizing.sheetHeight / bounds.height,
      rect.width * sizing.sheetWidth / bounds.width,
      rect.height * sizing.sheetHeight / bounds.height,
      { url: element.tagName === "A" ? element.href : FREE_BONUS_GAME_URL },
    );
  });
}

async function createPdfBlobFromCurrentLayout(exportType = "current", options = {}) {
  const {
    scale = pdfExportScale,
    jpegQuality = pdfJpegQuality,
  } = options;

  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  await waitForPrintableImages(document.body);

  const { exportArea, sizing } = createPdfExportArea({
    includeCards: exportType !== "extras",
    includeExtras: exportType === "current" || exportType === "extras",
  });
  document.body.append(exportArea);

  try {
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({
      orientation: sizing.orientation,
      unit: "px",
      format: [sizing.sheetWidth, sizing.sheetHeight],
      compress: true,
    });
    const sheets = [...exportArea.querySelectorAll(".pdf-export-sheet")];

    for (const [index, sheet] of sheets.entries()) {
      if (index > 0) {
        pdf.addPage([sizing.sheetWidth, sizing.sheetHeight], sizing.orientation);
      }

      const canvas = await html2canvas(sheet, {
        backgroundColor: "#ffffff",
        scale,
        useCORS: true,
        allowTaint: true,
        logging: false,
        onclone: addPdfExportOverrides,
      });
      const image = canvas.toDataURL("image/jpeg", jpegQuality);
      pdf.addImage(image, "JPEG", 0, 0, sizing.sheetWidth, sizing.sheetHeight);
      addBingoPdfLinks(pdf, sheet, sizing);
      canvas.width = 0;
      canvas.height = 0;
    }

    const blob = pdf.output("blob");
    const sizeMb = blob.size / (1024 * 1024);
    return {
      blob,
      pageCount: sheets.length,
      sizeMb,
    };
  } finally {
    exportArea.remove();
  }
}

async function downloadPdf(exportType = "current") {
  const previousSettings = getExportSettingsSnapshot();

  if (!validateReadyToExport(exportType)) {
    return;
  }

  applyExportMode(exportType);
  updateDesignSettings();
  renderCurrentOutput();

  if (currentCards.length === 0) {
    setStatus("Add at least 24 unique list items before downloading a PDF.", true);
    restoreExportSettings(previousSettings);
    return;
  }

  if (!window.html2canvas || !window.jspdf?.jsPDF) {
    setStatus("The PDF maker is still loading. Please try again in a moment.", true);
    restoreExportSettings(previousSettings);
    return;
  }

  setPdfBusy(true);
  setStatus("Creating your PDF...");

  try {
    const pdfResult = await createPdfBlobFromCurrentLayout(exportType);
    const filename = getPdfFilename(exportType);
    downloadBlob(pdfResult.blob, filename);
    setStatus(`Downloaded ${pdfResult.pageCount} PDF page${pdfResult.pageCount === 1 ? "" : "s"} at about ${pdfResult.sizeMb.toFixed(1)} MB${pdfResult.sizeMb > etsyMaxFileSizeMb ? ". Etsy limit is 20 MB, so split this set or reduce card count." : "."}`, pdfResult.sizeMb > etsyMaxFileSizeMb);
  } catch (error) {
    console.error(error);
    setStatus("The PDF could not be created. Please use Print or save PDF instead.", true);
  } finally {
    setPdfBusy(false);
    restoreExportSettings(previousSettings);
  }
}

async function writeBlobToDirectory(directoryHandle, filename, blob) {
  const fileHandle = await directoryHandle.getFileHandle(filename, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(blob);
  await writable.close();
}

const nativePdfResources = { images: new Map() };

function nativePrintStyles(area) {
  const declarations = [];
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    for (const rule of rules) {
      if (!rule.media || !rule.conditionText.includes("print")) continue;
      for (const child of rule.cssRules) {
        if (!child.selectorText) continue;
        const selectors = child.selectorText.split(",").map(selector => {
          selector = selector.trim();
          // A zero-specificity scope keeps print rules at their original
          // priority relative to the existing brand and component styles.
          return selector.startsWith("body") ? selector.replace(/^body/, ":where(.native-pdf-area):is(div)") : ":where(.native-pdf-area) " + selector;
        });
        declarations.push(selectors.join(",") + "{" + child.style.cssText + "}");
      }
    }
  }
  const style = document.createElement("style");
  style.textContent = declarations.join("\n");
  area.append(style);
}

async function createNativeProductionPdf(cardCount, exportType, packageCards, onProgress) {
  const previousSettings = getExportSettingsSnapshot();
  const previousCount = inputs.count.value;
  inputs.count.value = String(cardCount);
  applyExportMode(exportType);
  updateDesignSettings();
  const sizing = getCurrentPageSize();
  const area = createPngExportArea(sizing.sheetWidth, sizing.sheetHeight);
  area.classList.add("native-pdf-area");
  Object.assign(area.dataset, document.body.dataset);
  nativePrintStyles(area);
  document.body.append(area);
  try {
    if (exportType === "extras") {
      await window.MusicVectorPdf.withTimeout(Promise.all([400,500,700,800,900].map(weight => document.fonts.load(`${weight} 16px "Alegreya Sans"`))),"PDF fonts took too long to load. Retry this PDF.");
    }
    await window.MusicVectorPdf.withTimeout(document.fonts.ready,"PDF fonts took too long to load. Retry this PDF.");
    const extras = exportType === "extras"
      ? [renderInstructions(),renderTips(),...renderMasterList(getMasterListItems()),...renderMarkers(),renderThankYou()]
      : null;
    const perPage = exportType === "cards-two-up" ? 2 : 1;
    const pages = extras ? extras.length : Math.ceil(packageCards.length / perPage);
    return await window.MusicVectorPdf.render({
      sizing, pages, onProgress, resources:nativePdfResources, loadBrandFonts:Boolean(extras),
      buildPage:async index => {
        const sheet = createPdfSheet(sizing.sheetWidth,sizing.sheetHeight,perPage === 2);
        if (extras) {
          const frame = createExtraFrame(extras[index].cloneNode(true));
          frame.style.width = `${sizing.sheetWidth}px`;
          sheet.append(frame);
        }
        else for (const card of packageCards.slice(index*perPage,(index+1)*perPage)) {
          const width = sizing.cardWidth - (perPage === 2 ? 7.68 : 0);
          const height = sizing.cardHeight - (perPage === 2 ? 7.68 : 0);
          const element = cloneForPdf(createCardElement(card),width,height);
          if (perPage === 2) element.style.margin = "0 3.84px";
          sheet.append(element);
        }
        area.append(sheet);
        try {
          await window.MusicVectorPdf.withTimeout(Promise.all([...sheet.querySelectorAll("img")].map(image => image.decode())),"PDF artwork took too long to load. Retry this PDF.");
          sheet.querySelectorAll(".square").forEach(fitSquareText);
          return {sheet,dispose:()=>sheet.remove()};
        } catch(error) { sheet.remove(); throw error; }
      },
    });
  } finally {
    area.remove();
    inputs.count.value = previousCount;
    pageSize.value = previousSettings.pageSize;
    cardsPerPage.value = previousSettings.cardsPerPage;
    updateDesignSettings();
    fitAllSquareText();
  }
}

async function createProductionPdfForCount(cardCount, exportType, packageCards) {
  return createNativeProductionPdf(cardCount,exportType,packageCards);
}

async function exportProductionFolders() {
  try { return await window.musicProduction.start({destination:"folder"}); }
  catch(error) {setStatus(error.message,true);throw error;}
}

async function downloadAllCustomerFiles() {
  try { return await window.musicProduction.start({destination:"zip"}); }
  catch(error) {setStatus(error.message,true);throw error;}
}

async function printExport(exportType) {
  const previousSettings = getExportSettingsSnapshot();
  const previousTitle = document.title;

  if (!validateReadyToExport(exportType)) {
    return;
  }

  isRestoringSettings = true;
  applyExportMode(exportType);
  document.body.dataset.printExport = exportType === "extras" ? "extras" : "cards";
  updateDesignSettings();
  renderCurrentOutput();
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  await waitForPrintableImages(document.body);
  isRestoringSettings = false;

  if ((exportType === "cards-full" || exportType === "cards-two-up") && currentCards.length === 0) {
    setStatus("Add at least 24 unique list items before printing cards.", true);
    delete document.body.dataset.printExport;
    document.title = previousTitle;
    restoreExportSettings(previousSettings);
    return;
  }

  const restoreAfterPrint = () => {
    window.removeEventListener("afterprint", restoreAfterPrint);
    delete document.body.dataset.printExport;
    document.title = previousTitle;
    isRestoringSettings = true;
    restoreExportSettings(previousSettings);
    isRestoringSettings = false;
  };

  window.addEventListener("afterprint", restoreAfterPrint, { once: true });
  requestAnimationFrame(() => {
    document.title = getPrintDocumentTitle(exportType);
    window.print();
    setTimeout(() => {
      if (document.body.dataset.printExport) {
        restoreAfterPrint();
      }
    }, 1200);
  });
}

function createCardElement(cardItems) {
  const card = cardTemplate.content.firstElementChild.cloneNode(true);
  const cardHeader = card.querySelector(".card-header");
  if (headerImageData) {
    const image = document.createElement("img");
    image.className = "header-image";
    image.src = headerImageData;
    image.alt = getProductName() || "Bingo header";
    cardHeader.append(image);
    card.classList.add("has-header-image");
  } else {
    const placeholder = document.createElement("p");
    placeholder.className = "header-placeholder";
    placeholder.textContent = "Upload header image";
    cardHeader.append(placeholder);
  }
  card.querySelector("footer").textContent = inputs.footerText.value.trim();

  const grid = card.querySelector(".bingo-grid");
  cardItems.forEach((value) => grid.append(createSquare(value)));
  return card;
}

function renderCards(cards) {
  cardsContainer.replaceChildren();
  cards.forEach((cardItems) => {
    const frame = document.createElement("div");
    frame.className = "card-frame";
    frame.append(createCardElement(cardItems));
    cardsContainer.append(frame);
  });

  cardTotal.textContent = `${cards.length} card${cards.length === 1 ? "" : "s"}`;
  fitAllSquareText();
  updatePreviewScale();
}

function renderCurrentOutput() {
  if (currentCards.length > 0) {
    renderCards(currentCards);
  }

  if (currentItems.length > 0) {
    renderExtras(currentItems);
  }
}

function markCardsNeedRegeneration() {
  generatedSettingsDirty = true;
  updateListHelp();
  const items = parseItems(inputs.items.value);
  const requestedCount = getRequestedCardCount();
  renderHelpfulChecks(getHelpfulChecks(items, requestedCount));

  if (currentCards.length > 0) {
    setStatus("Your list or card count changed. Click Generate cards before printing or saving PDFs.", true);
  }
}

function createExtraFrame(page) {
  const frame = document.createElement("div");
  frame.className = "extra-frame";
  if (page.classList.contains("bingo-pack")) frame.classList.add("bingo-pack-frame");
  if (page.classList.contains("instructions-page")) {
    frame.classList.add("instructions-frame");
  }
  if (page.classList.contains("thank-you-page")) {
    frame.classList.add("thank-you-frame");
  }
  frame.append(page);
  return frame;
}

function updateHeadingPreview() {
  const markerOccasion = getProductName() || "Bingo";
  const footerText = inputs.footerText.value.trim();

  extrasContainer.querySelectorAll(".marker-occasion").forEach((heading) => {
    heading.textContent = markerOccasion;
  });

  document.querySelectorAll(".bingo-card footer, .extra-page footer").forEach((footer) => {
    footer.textContent = footerText;
  });
}

function updateFreeSquarePreview() {
  const freeLabel = inputs.freeText.value.trim() || "FREE";

  cardsContainer.querySelectorAll(".square.free").forEach((square) => {
    const image = square.querySelector("img");
    if (image) {
      image.alt = freeLabel;
      return;
    }

    resetTextFitClasses(square);
    square.textContent = freeLabel;
    applyTextFitClasses(square, freeLabel);
    fitSquareText(square);
  });

  const items = parseItems(inputs.items.value);
  const requestedCount = getRequestedCardCount();
  renderHelpfulChecks(getHelpfulChecks(items, requestedCount));
}

function setOptionalLink(anchor, url) {
  const cleanUrl = url.trim();
  if (!cleanUrl) {
    anchor.removeAttribute("href");
    anchor.textContent = "Add link before exporting";
    anchor.classList.add("missing-link");
    return;
  }

  anchor.href = cleanUrl;
  anchor.textContent = cleanUrl;
  anchor.classList.remove("missing-link");
}

function createQrDataUrl(value) {
  const cleanValue = value.trim();
  if (!cleanValue || typeof window.qrcode !== "function" || !document.createElement) {
    return "";
  }

  try {
    const qr = window.qrcode(0, "M");
    qr.addData(cleanValue);
    qr.make();

    const moduleCount = qr.getModuleCount();
    const margin = 4;
    const scale = 8;
    const size = (moduleCount + margin * 2) * scale;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;

    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, size, size);
    context.fillStyle = "#000000";

    for (let row = 0; row < moduleCount; row += 1) {
      for (let column = 0; column < moduleCount; column += 1) {
        if (qr.isDark(row, column)) {
          context.fillRect((column + margin) * scale, (row + margin) * scale, scale, scale);
        }
      }
    }

    return canvas.toDataURL("image/png");
  } catch (error) {
    console.warn("QR code could not be generated.", error);
    return "";
  }
}

function getEffectiveQrData(url, fallbackQrData = "") {
  return createQrDataUrl(url) || fallbackQrData;
}

function getSpotifyFullQrData() {
  return getEffectiveQrData(inputs.spotifyFullUrl.value, spotifyFullQrData);
}

function getSpotifyPreviewQrData() {
  return getEffectiveQrData(inputs.spotifyPreviewUrl.value, spotifyPreviewQrData);
}

function getYoutubePlaylistQrData() {
  return getEffectiveQrData(inputs.youtubePlaylistUrl.value, youtubePlaylistQrData);
}

function createPlaylistCard({ title, description, url, qrData, qrAlt }) {
  const card = document.createElement("div");
  card.className = "playlist-card";

  const text = document.createElement("div");
  text.className = "playlist-card-text";

  const heading = document.createElement("h5");
  heading.textContent = title;

  const copy = document.createElement("p");
  copy.textContent = description;

  const link = document.createElement("a");
  link.target = "_blank";
  link.rel = "noopener";
  setOptionalLink(link, url);

  text.append(heading, copy, link);

  const qr = document.createElement("div");
  qr.className = "playlist-qr";
  if (qrData) {
    const image = document.createElement("img");
    image.src = qrData;
    image.alt = qrAlt;
    qr.append(image);
  } else {
    qr.textContent = "QR";
    qr.classList.add("missing-qr");
  }

  card.append(text, qr);
  return card;
}

function hasCompleteYoutubePlaylist() {
  return Boolean(inputs.youtubePlaylistUrl.value.trim() && getYoutubePlaylistQrData());
}

function getRequestedCardCount() {
  return Math.min(Math.max(Math.floor(Number(inputs.count.value)) || 1, 1), 400);
}

function renderInstructions() {
  const isBingoBrand = getCurrentBrand().id === "all-occasions-bingo";
  const template = isBingoBrand ? bingoInstructionsTemplate : instructionsTemplate;
  const page = template.content.firstElementChild.cloneNode(true);
  if (isBingoBrand) {
    page.querySelector(".bingo-pack-game").textContent = getProductName() || "Music Bingo";
    const bonus = page.querySelector(".free-bonus");
    bonus.querySelector("a").href = FREE_BONUS_GAME_URL;
    bonus.querySelector("img").src = createQrDataUrl(FREE_BONUS_GAME_URL);
    page.querySelector(".bingo-ready p").textContent = "Print your cards and cut out the markers. Check the music before guests arrive (see page 2).";
  }
  const brandImage = page.querySelector(".instructions-brand-image");
  if (headerImageData) {
    brandImage.src = headerImageData;
    brandImage.alt = getProductName() || "Music bingo";
  } else {
    brandImage.remove();
  }

  const hasYoutubePlaylist = hasCompleteYoutubePlaylist();
  if (hasYoutubePlaylist) {
    page.classList.add("has-youtube-playlist");
  }

  const includedList = page.querySelector(".included-pack ul");
  const includedItems = [
    `${getRequestedCardCount()} full-size bingo cards`,
    `${getRequestedCardCount()} bingo cards, 2 to a page`,
    "Spotify playlist link and QR code",
    "Embedded preview playlist link and QR code",
    "Master calling checklist",
    "Bingo markers in 2 sizes",
  ];
  if (hasYoutubePlaylist) {
    includedItems.splice(4, 0, "YouTube playlist link and QR code");
  }
  if (isBingoBrand) {
    includedItems[3] = "Short-clips player link and QR code";
    includedItems[hasYoutubePlaylist ? 5 : 4] = "Complete Songlist";
  }
  includedItems.forEach((item) => {
    const listItem = document.createElement("li");
    listItem.textContent = item;
    includedList.append(listItem);
  });

  const playlistLinks = page.querySelector(".playlist-links");
  const spotifyFullQr = getSpotifyFullQrData();
  const spotifyPreviewQr = getSpotifyPreviewQrData();
  const youtubePlaylistQr = getYoutubePlaylistQrData();
  const playlistCards = [
    createPlaylistCard({
      title: isBingoBrand ? "Full-song Spotify playlist" : "Full Spotify playlist",
      description: isBingoBrand ? "Full songs in Spotify. Press the main Play button. Shuffle is fine." : "Open the playlist and press the main Play button. Shuffle is fine, or follow the master checklist.",
      url: inputs.spotifyFullUrl.value,
      qrData: spotifyFullQr,
      qrAlt: "QR code for the full Spotify playlist",
    }),
  ];

  if (hasYoutubePlaylist) {
    playlistCards.push(createPlaylistCard({
      title: "YouTube playlist",
      description: "Use the playlist Play button so the host stays inside the playlist.",
      url: inputs.youtubePlaylistUrl.value,
      qrData: youtubePlaylistQr,
      qrAlt: "QR code for the YouTube playlist",
    }));
  }

  playlistCards.push(
    createPlaylistCard({
      title: isBingoBrand ? "Short-clips player" : "Embedded preview playlist",
      description: isBingoBrand ? "Approximately 30-second song previews where available. The host opens this page for short-clips play." : "Use this option for shorter song previews if the host does not want to log in.",
      url: inputs.spotifyPreviewUrl.value,
      qrData: spotifyPreviewQr,
      qrAlt: "QR code for the embedded preview playlist",
    }),
  );

  playlistLinks.append(...playlistCards);
  if (isBingoBrand) {
    playlistCards.forEach((card) => {
      const link = card.querySelector("a");
      if (link.hasAttribute("href")) link.textContent = `Open ${card.querySelector("h5").textContent}`;
    });
  }

  const quickStartItems = page.querySelectorAll(".how-to-play li");
  if (!isBingoBrand && quickStartItems[1]) {
    quickStartItems[1].textContent = hasYoutubePlaylist
      ? "Open the Spotify playlist, YouTube playlist, or embedded preview link."
      : "Open the Spotify playlist or embedded preview link.";
  }
  if (!isBingoBrand && quickStartItems[2]) {
    quickStartItems[2].textContent = hasYoutubePlaylist
      ? "Press the main Play button on the playlist. Do not click individual song or video titles."
      : "Press the main Play button on the playlist. Do not click individual song titles.";
  }

  page.querySelector("footer").textContent = inputs.footerText.value.trim();
  if (isBingoBrand) {
    const area = document.createElement("div");
    area.className = "bingo-pack-measure";
    area.append(page);
    document.body.append(area);
    const content = page.querySelector(".instructions-content");
    if (page.scrollHeight > page.clientHeight || content.scrollHeight > content.clientHeight) {
      page.classList.add("bingo-pack-compact");
    }
    area.remove();
  }
  return page;
}

function renderTips() {
  const page = tipsTemplate.content.firstElementChild.cloneNode(true);
  const songCount = parseItems(inputs.items.value).length;
  const countCheck = page.querySelector(".playlist-count-check");
  countCheck.textContent = songCount > 0
    ? `Before the game starts, check the playlist shows ${songCount} song${songCount === 1 ? "" : "s"} and that they are playable.`
    : "Before the game starts, check that every playlist track is visible and playable.";
  page.querySelector("footer").textContent = inputs.footerText.value.trim();
  if (getCurrentBrand().id === "all-occasions-bingo") {
    decorateBingoPackHeader(page, "Before You Start", "A few checks for a smooth-running game.", false);
    const heading = page.querySelector(".tips-grid section:last-child h4");
    if (heading) heading.textContent = "Music use note";
  }
  return page;
}

function getMasterListPageSize() {
  return cardsPerPage.value === "2" ? 90 : 84;
}

function getMasterListColumnCount(itemCount) {
  if (cardsPerPage.value === "2") {
    return itemCount > 72 ? 5 : 4;
  }
  return itemCount > 60 ? 4 : 3;
}

function decorateBingoPackHeader(page, title, subtitle, artwork = true) {
  page.classList.add("bingo-pack");
  const header = page.querySelector("header");
  header.replaceChildren();
  const brand = document.createElement("div");
  brand.className = "bingo-pack-brand";
  const name = document.createElement("strong");
  name.textContent = "All Occasions Bingo";
  const tagline = document.createElement("span");
  tagline.textContent = "Print. Play. Bingo. Repeat!";
  brand.append(name, tagline);
  header.append(brand);
  if (artwork && headerImageData) {
    const image = document.createElement("img");
    image.className = "bingo-pack-artwork";
    image.src = headerImageData;
    image.alt = getProductName() || "Music Bingo";
    header.append(image);
  }
  const heading = document.createElement("h3");
  heading.textContent = title;
  const game = document.createElement("p");
  game.className = "bingo-pack-game";
  game.textContent = getProductName() || "Music Bingo";
  const description = document.createElement("p");
  description.className = "extra-subtitle";
  description.textContent = subtitle;
  header.append(heading, game, description);
}

function renderMasterListPage(items, startIndex, pageIndex, pageCount, layout = {}) {
  const page = masterListTemplate.content.firstElementChild.cloneNode(true);
  const list = page.querySelector(".master-list");
  const subtitle = page.querySelector(".extra-subtitle");
  const isBingoBrand = getCurrentBrand().id === "all-occasions-bingo";
  const columnCount = isBingoBrand ? (layout.columns || 3) : getMasterListColumnCount(items.length);
  const rowCount = Math.ceil(items.length / columnCount);

  list.style.setProperty("--master-list-columns", columnCount);
  if (isBingoBrand && layout.compact) page.classList.add("bingo-songlist-compact");
  const columns = [];
  if (isBingoBrand) {
    for (let column = 0; column < columnCount; column += 1) {
      const container = document.createElement("div");
      container.className = "bingo-songlist-column";
      columns.push(container);
      list.append(container);
    }
  }
  page.querySelector("footer").textContent = inputs.footerText.value.trim();
  if (!isBingoBrand && items.length > 76) {
    page.classList.add("master-list-ultra-compact");
  } else if (!isBingoBrand && items.length > 54) {
    page.classList.add("master-list-compact");
  }

  if (pageCount > 1) {
    subtitle.textContent = `Call items in any order and tick them off as you go. Page ${pageIndex + 1} of ${pageCount}.`;
  }

  items.forEach((item, index) => {
    const column = Math.floor(index / rowCount);
    const rowPosition = index % rowCount;
    const row = document.createElement("div");
    row.className = "master-list-item";
    row.style.gridColumn = String(column + 1);
    row.style.gridRow = String(rowPosition + 1);

    const box = document.createElement("span");
    box.className = "check-box";
    box.setAttribute("aria-hidden", "true");

    const number = document.createElement("span");
    number.className = "master-number";
    number.textContent = String(startIndex + index + 1).padStart(2, "0");

    const text = document.createElement("span");
    text.className = "master-text";
    text.textContent = item;

    row.append(box, number, text);
    if (isBingoBrand) columns[column].append(row);
    else list.append(row);
  });
  if (isBingoBrand) {
    decorateBingoPackHeader(page, "Complete Songlist", `${items.length} songs - tick each song as it plays. Page ${pageIndex + 1} of ${pageCount}.`);
  }
  return page;
}

function renderMasterList(items) {
  const sortedItems = [...items].sort((first, second) => first.localeCompare(second, undefined, { sensitivity: "base" }));
  if (getCurrentBrand().id === "all-occasions-bingo") {
    return renderBingoSonglist(sortedItems);
  }
  const pageSize = getMasterListPageSize();
  const pageCount = Math.ceil(sortedItems.length / pageSize);
  const pages = [];

  for (let startIndex = 0; startIndex < sortedItems.length; startIndex += pageSize) {
    pages.push(renderMasterListPage(
      sortedItems.slice(startIndex, startIndex + pageSize),
      startIndex,
      pages.length,
      pageCount,
    ));
  }

  return pages;
}

function renderBingoSonglist(items) {
  const pages = [];
  const area = document.createElement("div");
  area.className = "bingo-pack-measure";
  document.body.append(area);
  try {
    // Try the complete list first, using independent columns to avoid wasted row height.
    if (items.length > 0 && items.length <= 84) {
      for (const layout of [{ columns: 3 }, { columns: 3, compact: true }, { columns: 4, compact: true }]) {
        const page = renderMasterListPage(items, 0, 0, 1, layout);
        area.replaceChildren(page);
        const list = page.querySelector(".master-list");
        if (list.scrollHeight <= list.clientHeight + 1) return [page];
      }
    }
    let start = 0;
    while (start < items.length) {
      let low = 1;
      let high = Math.min(84, items.length - start);
      let best = 1;
      // Measure actual wrapped rows at the export dimensions rather than estimating text length.
      while (low <= high) {
        const count = Math.floor((low + high) / 2);
        const page = renderMasterListPage(items.slice(start, start + count), start, pages.length, 1);
        area.replaceChildren(page);
        const list = page.querySelector(".master-list");
        if (list.scrollHeight <= list.clientHeight + 1) {
          best = count;
          low = count + 1;
        } else {
          high = count - 1;
        }
      }
      pages.push(renderMasterListPage(items.slice(start, start + best), start, pages.length, 1));
      start += best;
    }
  } finally {
    area.remove();
  }
  pages.forEach((page, index) => {
    page.querySelector(".extra-subtitle").textContent = `${items.length} songs - tick each song as it plays. Page ${index + 1} of ${pages.length}.`;
  });
  return pages;
}

function renderMarkersPage(size = "large") {
  const page = markersTemplate.content.firstElementChild.cloneNode(true);
  const grid = page.querySelector(".markers-grid");
  const markerCount = size === "small" ? 99 : 42;
  const occasion = getProductName() || "Bingo";
  const subtitle = page.querySelector(".extra-subtitle");
  page.classList.add(size === "small" ? "markers-page-small" : "markers-page-large");
  subtitle.textContent = size === "small"
    ? "Cut these out for smaller card sets or larger groups."
    : "Cut these out for full-size cards or easier handling.";
  page.querySelector("footer").textContent = inputs.footerText.value.trim();

  if (getCurrentBrand().id === "all-occasions-bingo") {
    const area = document.createElement("div");
    area.className = "bingo-pack-measure";
    area.append(page);
    document.body.append(area);
    const headerHeight = page.querySelector("header").getBoundingClientRect().height;
    const footerHeight = page.querySelector("footer").getBoundingClientRect().height;
    area.remove();
    decorateBingoPackHeader(page, "Bingo Markers", subtitle.textContent, false);
    page.querySelector("header").style.height = `${headerHeight}px`;
    page.querySelector("footer").style.height = `${footerHeight}px`;
  }
  for (let marker = 0; marker < markerCount; marker += 1) {
    const token = document.createElement("span");
    token.className = "marker-token";

    if (markerImageData) {
      token.classList.add("has-marker-image");
      const image = document.createElement("img");
      image.className = "marker-image";
      image.src = markerImageData;
      image.alt = `${occasion} bingo marker`;
      token.append(image);
      grid.append(token);
      continue;
    }

    const occasionText = document.createElement("span");
    occasionText.className = "marker-occasion";
    occasionText.textContent = occasion;
    const bingoText = document.createElement("span");
    bingoText.className = "marker-bingo";
    bingoText.textContent = "BINGO";

    token.append(occasionText, bingoText);
    grid.append(token);
  }
  return page;
}

function renderMarkers() {
  return [renderMarkersPage("large"), renderMarkersPage("small")];
}

function renderThankYou() {
  const page = thankYouTemplate.content.firstElementChild.cloneNode(true);
  applyBrandConfiguration(page);
  if (getCurrentBrand().id === "all-occasions-bingo") {
    page.classList.add("bingo-thank-you");
    const line = document.createElement("p");
    line.className = "free-bonus-link";
    const link = document.createElement("a");
    link.href = FREE_BONUS_GAME_URL;
    link.textContent = "Want another game free? Visit alloccasionsbingo.com/free";
    line.append(link);
    page.querySelector(".thank-you-content > section:last-of-type").append(line);
  }
  return page;
}

function renderExtras(items) {
  extrasContainer.replaceChildren();
  document.body.dataset.hasExtras = "false";

  extrasContainer.append(createExtraFrame(renderInstructions()));
  extrasContainer.append(createExtraFrame(renderTips()));

  renderMasterList(getMasterListItems(items)).forEach((page) => {
    extrasContainer.append(createExtraFrame(page));
  });

  renderMarkers().forEach((page) => {
    extrasContainer.append(createExtraFrame(page));
  });

  extrasContainer.append(createExtraFrame(renderThankYou()));

  if (extrasContainer.children.length > 0) {
    document.body.dataset.hasExtras = "true";
  }

  updatePreviewScale();
}

function updatePreviewScale() {
  const [pageWidth, pageHeight] = pageDimensions[pageSize.value];
  const isTwoUp = cardsPerPage.value === "2";
  const cardWidth = isTwoUp ? pageHeight / 2 : pageWidth;
  const cardHeight = isTwoUp ? (pageHeight / 2) * (pageHeight / pageWidth) : pageHeight;
  const extraWidth = isTwoUp ? pageHeight : pageWidth;
  const extraHeight = isTwoUp ? pageWidth : pageHeight;
  [document.documentElement, document.body].forEach((target) => {
    target.style.setProperty("--screen-page-width", `${cardWidth}px`);
    target.style.setProperty("--screen-page-height", `${cardHeight}px`);
    target.style.setProperty("--two-up-card-height", `${Math.round(cardHeight)}px`);
  });

  requestAnimationFrame(() => {
    document.querySelectorAll(".card-frame").forEach((frame) => {
      const availableWidth = frame.clientWidth;
      const scale = availableWidth > 0 ? availableWidth / cardWidth : 1;
      frame.style.setProperty("--preview-scale", scale.toFixed(4));
      frame.style.height = `${cardHeight * scale}px`;
    });

    document.querySelectorAll(".extra-frame").forEach((frame) => {
      const availableWidth = frame.clientWidth;
      const scale = availableWidth > 0 ? availableWidth / extraWidth : 1;
      frame.style.setProperty("--preview-scale", scale.toFixed(4));
      frame.style.height = `${extraHeight * scale}px`;
    });
  });
}

function generateCards() {
  const items = parseItems(inputs.items.value);
  updateListHelp();
  const requestedCount = getRequestedCardCount();
  inputs.count.value = requestedCount;

  if (items.length < 24) {
    currentCards = [];
    currentItems = [];
    cardsContainer.replaceChildren();
    extrasContainer.replaceChildren();
    renderHelpfulChecks([]);
    cardTotal.textContent = "0 cards";
    setStatus(items.length === 0
      ? "Paste your bingo list to get started."
      : "Add at least 24 unique list items for a 5 x 5 card with one free square.",
    true);
    return;
  }

  const cards = makeUniqueCards(items, requestedCount);
  currentCards = cards;
  currentItems = items;
  generatedSettingsDirty = false;
  renderCards(cards);
  renderExtras(items);
  renderHelpfulChecks(getHelpfulChecks(items, requestedCount));

  const countWarning = items.length === 75 ? "" : ` You have ${items.length} unique songs; Etsy packs should have exactly 75.`;
  const note = cards.length === requestedCount
    ? `Generated ${cards.length} unique card${cards.length === 1 ? "" : "s"} from ${items.length} items.`
    : `Generated ${cards.length} unique cards before combinations ran out. Add more items for more variety.`;
  setStatus(`${note}${countWarning}`, items.length !== 75);
  saveSettings();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  generateCards();
});

inputs.items.addEventListener("input", () => {
  markCardsNeedRegeneration();
  saveSettings();
});

inputs.masterItems?.addEventListener("input", saveSettings);
inputs.masterItems?.addEventListener("change", () => {
  if (currentItems.length) renderExtras(currentItems);
});

freePresetGrid.addEventListener("change", (event) => {
  if (event.target.name !== "freePreset") {
    return;
  }

  selectedFreePreset = event.target.value;
  if (selectedFreePreset !== "custom") {
    freeImageData = "";
    if (freeImageInput) {
      freeImageInput.value = "";
    }
  }
  renderCurrentOutput();
  saveSettings();
});

freeImageInput?.addEventListener("change", () => {
  const uploadRevision = editionRevision;
  const file = freeImageInput.files[0];
  if (!file) {
    freeImageData = "";
    freeImageAspectRatio = 1;
    selectedFreePreset = "text";
    updateFreePresetSelection();
    renderCurrentOutput();
    saveSettings();
    return;
  }

  const reader = new FileReader();
  reader.addEventListener("load", () => {
    if (uploadRevision !== editionRevision) return;
    freeImageData = reader.result;
    selectedFreePreset = "custom";
    const image = new Image();
    image.addEventListener("load", () => {
      if (uploadRevision !== editionRevision) return;
      freeImageAspectRatio = image.naturalWidth && image.naturalHeight ? image.naturalWidth / image.naturalHeight : 1;
      updateFreePresetSelection();
      renderCurrentOutput();
      saveSettings();
    });
    image.addEventListener("error", () => {
      if (uploadRevision !== editionRevision) return;
      freeImageAspectRatio = 1;
      updateFreePresetSelection();
      renderCurrentOutput();
      saveSettings();
    });
    image.src = freeImageData;
  });
  reader.readAsDataURL(file);
});

function selectHeaderColors(pixels) {
  const buckets = new Map();
  for (let index = 0; index < pixels.length; index += 4) {
    const rgb = [pixels[index], pixels[index + 1], pixels[index + 2]];
    const brightest = Math.max(...rgb);
    const darkest = Math.min(...rgb);
    if (pixels[index + 3] < 192 || brightest < 45 || darkest > 235) continue;
    const key = rgb.map(value => Math.floor(value / 32)).join(",");
    const bucket = buckets.get(key) || { count: 0, sum: [0, 0, 0] };
    bucket.count += 1;
    rgb.forEach((value, channel) => { bucket.sum[channel] += value; });
    buckets.set(key, bucket);
  }
  const candidates = [...buckets.values()].map(bucket => {
    const rgb = bucket.sum.map(value => Math.round(value / bucket.count));
    const saturation = (Math.max(...rgb) - Math.min(...rgb)) / Math.max(...rgb);
    return { rgb, score: bucket.count * (0.1 + saturation * saturation), saturation };
  });
  const colourful = candidates.filter(candidate => candidate.saturation > 0.25);
  const ranked = (colourful.length ? colourful : candidates).sort((a, b) => b.score - a.score);
  if (!ranked.length) return null;
  const first = ranked[0];
  const second = ranked.find(candidate => Math.hypot(...candidate.rgb.map((value, channel) => value - first.rgb[channel])) >= 90) || first;
  const toHex = candidate => `#${candidate.rgb.map(value => value.toString(16).padStart(2, "0")).join("")}`;
  return [toHex(first), toHex(second)];
}

function suggestHeaderColors(data, file, uploadRevision, previousColors) {
  const image = new Image();
  image.addEventListener("load", () => {
    // Ignore results from a different upload/edition or colours edited while decoding.
    if (uploadRevision !== editionRevision || headerImageInput.files[0] !== file || headerImageData !== data ||
        primaryColor.value !== previousColors[0] || highlightColor.value !== previousColors[1]) return;
    try {
      const canvas = document.createElement("canvas");
      const ratio = Math.min(1, 160 / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      const context = canvas.getContext("2d", { willReadFrequently: true });
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const colors = selectHeaderColors(context.getImageData(0, 0, canvas.width, canvas.height).data);
      if (!colors) return;
      [primaryColor.value, highlightColor.value] = colors;
      updateCustomColors();
      saveSettings();
    } catch (error) {
      // Colour suggestions are optional; a valid header must still work without them.
      console.warn("Header colour suggestions unavailable.", error);
    }
  });
  image.src = data;
}

headerImageInput.addEventListener("change", () => {
  const uploadRevision = editionRevision;
  const file = headerImageInput.files[0];
  const previousColors = [primaryColor.value, highlightColor.value];
  if (!file) {
    headerImageData = "";
    renderCurrentOutput();
    saveSettings();
    return;
  }

  const reader = new FileReader();
  reader.addEventListener("load", () => {
    if (uploadRevision !== editionRevision || headerImageInput.files[0] !== file) return;
    headerImageData = reader.result;
    renderCurrentOutput();
    saveSettings();
    suggestHeaderColors(headerImageData, file, uploadRevision, previousColors);
  });
  reader.readAsDataURL(file);
});

markerImageInput.addEventListener("change", () => {
  const uploadRevision = editionRevision;
  const file = markerImageInput.files[0];
  if (!file) {
    markerImageData = "";
    renderCurrentOutput();
    saveSettings();
    return;
  }

  const reader = new FileReader();
  reader.addEventListener("load", () => {
    if (uploadRevision !== editionRevision) return;
    markerImageData = reader.result;
    renderCurrentOutput();
    saveSettings();
  });
  reader.readAsDataURL(file);
});

function handleQrUpload(input, updateData) {
  const uploadRevision = editionRevision;
  const file = input.files[0];
  if (!file) {
    updateData("");
    renderCurrentOutput();
    saveSettings();
    return;
  }

  const reader = new FileReader();
  reader.addEventListener("load", () => {
    if (uploadRevision !== editionRevision) return;
    updateData(reader.result);
    renderCurrentOutput();
    saveSettings();
  });
  reader.readAsDataURL(file);
}

spotifyFullQrInput.addEventListener("change", () => {
  handleQrUpload(spotifyFullQrInput, (value) => {
    spotifyFullQrData = value;
  });
});

spotifyPreviewQrInput.addEventListener("change", () => {
  handleQrUpload(spotifyPreviewQrInput, (value) => {
    spotifyPreviewQrData = value;
  });
});

youtubePlaylistQrInput.addEventListener("change", () => {
  handleQrUpload(youtubePlaylistQrInput, (value) => {
    youtubePlaylistQrData = value;
  });
});

[primaryColor, highlightColor].forEach((control) => {
  control.addEventListener("input", () => {
    updateCustomColors();
    saveSettings();
  });
});

[pageSize, cardsPerPage].forEach((control) => {
  control.addEventListener("change", () => {
    updateDesignSettings();
    renderCurrentOutput();
    saveSettings();
  });
});

[inputs.productName, inputs.footerText, inputs.spotifyFullUrl, inputs.spotifyPreviewUrl, inputs.youtubePlaylistUrl, inputs.spotifyRound2Url, inputs.spotifyRound3Url].filter(Boolean).forEach((control) => {
  control.addEventListener("input", () => {
    updateHeadingPreview();
    renderCurrentOutput();
    saveSettings();
  });
});

[inputs.freeText].forEach((control) => {
  control.addEventListener("input", () => {
    updateFreeSquarePreview();
    saveSettings();
  });
});

[inputs.etsyListingUrl, inputs.catalogueVisible].filter(Boolean).forEach((control) => {
  control.addEventListener("change", () => {
    if (control === inputs.etsyListingUrl) control.value = normalizeEtsyListingUrl(control.value);
    saveSettings();
  });
});

function updateCardCountPresets(customSelected = false) {
  const value = inputs.count.value;
  const selected = !customSelected && ["50", "100", "200", "300"].includes(value) ? value : "custom";
  document.querySelectorAll("#cardCountPresets button").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.count === selected));
  });
  document.querySelector("#customCardCount").hidden = selected !== "custom";
}

document.querySelector("#cardCountPresets").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-count]");
  if (!button) return;
  if (button.dataset.count === "custom") {
    updateCardCountPresets(true);
    inputs.count.focus();
    inputs.count.select();
    return;
  }
  if (inputs.count.value !== button.dataset.count) {
    inputs.count.value = button.dataset.count;
    markCardsNeedRegeneration();
    saveSettings();
  }
  updateCardCountPresets();
});

[inputs.count].forEach((control) => {
  control.addEventListener("input", () => {
    markCardsNeedRegeneration();
    saveSettings();
  });
});

brandSelect.addEventListener("change", switchBrandEdition);

printFullSizeButton.addEventListener("click", () => printExport("cards-full"));
printTwoUpButton.addEventListener("click", () => printExport("cards-two-up"));
printExtrasButton.addEventListener("click", () => printExport("extras"));
pngSamplePackButton.addEventListener("click", exportPngSamplePack);
productionFolderButton.addEventListener("click", () => {exportProductionFolders().catch(() => {});});
customerFilesButton.addEventListener("click", () => {downloadAllCustomerFiles().catch(() => {});});
resetButton.addEventListener("click", resetSettings);
savedGameSelect?.addEventListener("change", () => {
  if (savedGameSelect.value !== selectedCloudGameId) {
    setStatus("Selection changed. Click Load selected game before saving to that record.");
  }
});
saveGameButton?.addEventListener("click", () => saveCloudGame());
newCloudGameButton?.addEventListener("click", () => saveCloudGame({ asNew: true }));
loadSavedGameButton?.addEventListener("click", loadSelectedCloudGame);
deleteSavedGameButton?.addEventListener("click", deleteSelectedCloudGame);
importMusicProjectInput?.addEventListener("change", async () => {
  const file = importMusicProjectInput.files[0];
  importMusicProjectInput.value = "";
  await importMusicProject(file);
});
exportMusicProjectButton?.addEventListener("click", exportMusicProject);

window.addEventListener("resize", updatePreviewScale);

applyBrandConfiguration(document);
restoreSettings();
updateCardCountPresets();
updateFreePresetSelection();
applyCurrentColors();
updateDesignSettings();
updateListHelp();
loadFreePresetManifest();
loadSavedGames();

