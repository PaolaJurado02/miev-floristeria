/**
 * Miev Floristería — Lógica del Panel Administrativo
 *
 * Soporta dos modos de publicación real:
 * 1. Google Sheets + Google Drive (vía google-apps-script/Code.gs) — cero GitHub, solo URL y tu clave privada.
 *    Cada cambio se guarda al instante en "Menú Miev Floristería" y las fotos nuevas se suben a "Fotos Miev".
 * 2. GitHub Pages directo (alternativa) — token fine-grained guardado únicamente en tu navegador.
 */

const DRAFT_KEY = "miev_admin_draft_v1";
const GH_CFG_KEY = "miev_admin_gh_cfg_v1";
const SHEET_CFG_KEY = "miev_admin_sheet_cfg_v1";

const DEFAULT_GH = {
  owner: "PaolaJurado02",
  repo: "miev-floristeria",
  branch: "main",
  token: ""
};

const LEGACY_FOTO_MAP = {
  "rosas-gerberas.jpg": "assets/rosas-gerberas.jpg",
  "tulipanes.jpg": "assets/tulipanes-rosas.jpg",
  "tulipanes-rosas.jpg": "assets/tulipanes-rosas.jpg",
  "gerberas-naranja.jpg": "assets/gerberas-naranjas.jpg",
  "gerberas-naranjas.jpg": "assets/gerberas-naranjas.jpg",
  "caja-azul.jpg": "assets/caja-gerberas-azules.jpg",
  "caja-gerberas-azules.jpg": "assets/caja-gerberas-azules.jpg"
};

let catalog = {
  settings: {
    brandName: "Miev Floristería",
    whatsapp: "",
    instagram: "",
    city: "",
    currency: "MXN",
    availabilityNote: "Pedidos bajo cotización y disponibilidad de temporada",
    sheetApiUrl: ""
  },
  products: []
};

let isDirty = false;
let editingId = null;
let pendingPhotoDataUrl = null;
let pendingPhotoName = "";
let sheetConnected = false;

const dom = {
  syncBadge: document.getElementById("sync-status-badge"),
  dirtyBar: document.getElementById("dirty-bar"),
  dirtyMessage: document.getElementById("dirty-message"),
  btnDirtyPublish: document.getElementById("btn-dirty-publish"),
  tabs: Array.from(document.querySelectorAll(".adm-tab")),
  panels: {
    catalog: document.getElementById("panel-catalog"),
    settings: document.getElementById("panel-settings"),
    publish: document.getElementById("panel-publish")
  },
  tabCatalogCount: document.getElementById("tab-catalog-count"),
  statTotal: document.getElementById("stat-total"),
  statAvailable: document.getElementById("stat-available"),
  statPriced: document.getElementById("stat-priced"),
  statSoldout: document.getElementById("stat-soldout"),
  productList: document.getElementById("adm-product-list"),
  btnAddProduct: document.getElementById("btn-add-product"),
  // Settings
  settingsForm: document.getElementById("settings-form"),
  setBrand: document.getElementById("set-brand"),
  setCurrency: document.getElementById("set-currency"),
  setWhatsapp: document.getElementById("set-whatsapp"),
  setInstagram: document.getElementById("set-instagram"),
  setCity: document.getElementById("set-city"),
  setNote: document.getElementById("set-note"),
  btnSaveSettings: document.getElementById("btn-save-settings"),
  // Google Sheets
  sheetConnPill: document.getElementById("sheet-conn-pill"),
  sheetApiUrl: document.getElementById("sheet-api-url"),
  sheetPassword: document.getElementById("sheet-password"),
  btnConnectSheet: document.getElementById("btn-connect-sheet"),
  btnSyncSheet: document.getElementById("btn-sync-sheet"),
  btnDisconnectSheet: document.getElementById("btn-disconnect-sheet"),
  sheetLog: document.getElementById("sheet-log"),
  // GitHub
  connPill: document.getElementById("conn-pill"),
  ghOwner: document.getElementById("gh-owner"),
  ghRepo: document.getElementById("gh-repo"),
  ghBranch: document.getElementById("gh-branch"),
  ghToken: document.getElementById("gh-token"),
  btnTestGh: document.getElementById("btn-test-gh"),
  btnPublishGh: document.getElementById("btn-publish-gh"),
  btnClearGh: document.getElementById("btn-clear-gh"),
  publishLog: document.getElementById("publish-log"),
  btnExportJson: document.getElementById("btn-export-json"),
  inputImportJson: document.getElementById("input-import-json"),
  btnResetDraft: document.getElementById("btn-reset-draft"),
  // Modal
  editModal: document.getElementById("edit-modal"),
  editModalTitle: document.getElementById("edit-modal-title"),
  editCloseBtn: document.getElementById("edit-close-btn"),
  editCancelBtn: document.getElementById("edit-cancel-btn"),
  editSaveBtn: document.getElementById("edit-save-btn"),
  productForm: document.getElementById("product-form"),
  photoDropzone: document.getElementById("photo-dropzone"),
  prodPhotoInput: document.getElementById("prod-photo-input"),
  prodPhotoPreview: document.getElementById("prod-photo-preview"),
  prodPhotoPlaceholder: document.getElementById("prod-photo-placeholder"),
  prodPhotoNote: document.getElementById("prod-photo-note"),
  prodName: document.getElementById("prod-name"),
  prodCategory: document.getElementById("prod-category"),
  prodPrice: document.getElementById("prod-price"),
  prodStatus: document.getElementById("prod-status"),
  prodDesc: document.getElementById("prod-desc"),
  prodWrap: document.getElementById("prod-wrap"),
  prodFlowers: document.getElementById("prod-flowers"),
  toast: document.getElementById("adm-toast")
};

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function slugify(str) {
  return String(str || "ramo")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 42) || "ramo";
}

function normalizeImage(p) {
  const img = String((p && p.image) || "").trim();
  const foto = String((p && p.foto) || "").trim();
  if (img.startsWith("http://") || img.startsWith("https://") || img.startsWith("data:") || img.startsWith("assets/")) {
    return img;
  }
  const key = (img || foto).toLowerCase();
  return LEGACY_FOTO_MAP[key] || img || foto || "assets/rosas-gerberas.jpg";
}

function normalizeProducts(list) {
  return (list || []).map((p) => ({
    ...p,
    image: normalizeImage(p)
  }));
}

function showToast(msg) {
  dom.toast.textContent = msg;
  dom.toast.classList.add("is-visible");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => dom.toast.classList.remove("is-visible"), 2800);
}

function setDirty(dirty, msg = "Tienes cambios sin publicar en tu borrador.") {
  isDirty = dirty;
  if (sheetConnected && !dirty) {
    dom.syncBadge.textContent = "Conectado a Google Sheets";
    dom.syncBadge.classList.remove("is-dirty");
  } else {
    dom.syncBadge.textContent = dirty ? "Cambios sin publicar" : "Al día";
    dom.syncBadge.classList.toggle("is-dirty", dirty);
  }
  dom.dirtyMessage.textContent = msg;
  dom.dirtyBar.hidden = !dirty;
}

function saveDraft() {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(catalog));
    setDirty(true);
  } catch {
    showToast("El borrador es demasiado grande. Publica cambios o reduce fotos.");
  }
}

function formatPriceLabel(price) {
  if (typeof price !== "number" || Number.isNaN(price) || price <= 0) return "Consultar precio";
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: catalog.settings.currency || "MXN",
    maximumFractionDigits: 0
  }).format(price);
}

function switchTab(tabName) {
  dom.tabs.forEach((t) => {
    const active = t.dataset.tab === tabName;
    t.classList.toggle("is-active", active);
    t.setAttribute("aria-selected", String(active));
  });
  Object.entries(dom.panels).forEach(([name, el]) => {
    el.hidden = name !== tabName;
  });
}

function renderStats() {
  const total = catalog.products.length;
  const available = catalog.products.filter((p) => p.available !== false).length;
  const priced = catalog.products.filter((p) => typeof p.price === "number" && p.price > 0).length;
  const soldout = total - available;

  dom.tabCatalogCount.textContent = String(total);
  dom.statTotal.textContent = String(total);
  dom.statAvailable.textContent = String(available);
  dom.statPriced.textContent = String(priced);
  dom.statSoldout.textContent = String(soldout);
}

function renderProductList() {
  renderStats();

  if (catalog.products.length === 0) {
    dom.productList.innerHTML = `
      <div class="adm-card" style="text-align:center;">
        <h3>Aún no hay ramos en el catálogo</h3>
        <p class="card-desc">Usa el botón "+ Agregar nuevo ramo" para subir el primero.</p>
      </div>
    `;
    return;
  }

  dom.productList.innerHTML = catalog.products
    .map((p, idx) => {
      const isAvail = p.available !== false;
      const isLocalPhoto = String(p.image || "").startsWith("data:image/");
      const priceVal = typeof p.price === "number" && p.price > 0 ? p.price : "";
      return `
        <article class="adm-product-card${isAvail ? "" : " is-soldout"}">
          <div class="adm-thumb">
            <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" />
            ${isLocalPhoto ? `<span class="new-photo-tag">Foto nueva</span>` : ""}
          </div>

          <div class="adm-prod-info">
            <div class="adm-prod-meta">
              <span class="chip">${escapeHtml(p.category)}</span>
              <span class="chip ${isAvail ? "is-ok" : "is-off"}">${isAvail ? "Disponible" : "Agotado"}</span>
              <span class="chip">${formatPriceLabel(p.price)}</span>
            </div>
            <h3>${escapeHtml(p.name)}</h3>
            <p class="adm-prod-desc">${escapeHtml(p.description)}</p>
          </div>

          <div class="adm-prod-controls">
            <label class="quick-price" title="Editar precio rápido">
              <span>$</span>
              <input type="number" min="0" step="1" placeholder="Sin precio" value="${priceVal}" data-price-index="${idx}" aria-label="Precio de ${escapeHtml(p.name)}" />
              <span>${escapeHtml(catalog.settings.currency || "MXN")}</span>
            </label>
            <div class="card-btn-row">
              <button type="button" class="btn btn-ghost btn-sm" data-action="toggle" data-index="${idx}">
                ${isAvail ? "Marcar agotado" : "Activar"}
              </button>
              <button type="button" class="btn btn-ghost btn-sm" data-action="edit" data-index="${idx}">Editar</button>
              <button type="button" class="btn btn-danger-outline btn-sm" data-action="delete" data-index="${idx}">Eliminar</button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

function hydrateSettingsForm() {
  const s = catalog.settings || {};
  dom.setBrand.value = s.brandName || "Miev Floristería";
  dom.setCurrency.value = s.currency || "MXN";
  dom.setWhatsapp.value = s.whatsapp || "";
  dom.setInstagram.value = s.instagram || "";
  dom.setCity.value = s.city || "";
  dom.setNote.value = s.availabilityNote || "";
  if (dom.btnSaveSettings) {
    dom.btnSaveSettings.textContent = sheetConnected ? "Guardar en Google Sheets" : "Guardar datos en borrador";
  }
}

function compressImage(file, maxW = 960, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxW) {
          height = Math.round((height * maxW) / width);
          width = maxW;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => reject(new Error("No se pudo leer la imagen."));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error("No se pudo cargar el archivo."));
    reader.readAsDataURL(file);
  });
}

async function handleSelectedPhoto(file) {
  if (!file || !file.type.startsWith("image/")) {
    showToast("Selecciona un archivo de imagen válido.");
    return;
  }
  dom.prodPhotoNote.textContent = "Optimizando imagen...";
  try {
    const dataUrl = await compressImage(file);
    pendingPhotoDataUrl = dataUrl;
    pendingPhotoName = file.name || "foto.jpg";
    dom.prodPhotoPreview.src = dataUrl;
    dom.prodPhotoPreview.hidden = false;
    dom.prodPhotoPlaceholder.hidden = true;
    const approxKb = Math.round((dataUrl.length * 0.75) / 1024);
    dom.prodPhotoNote.textContent = `Foto lista (${approxKb} KB optimizada)`;
  } catch (err) {
    dom.prodPhotoNote.textContent = "Error al procesar la foto.";
    showToast(err.message);
  }
}

function openProductModal(index = null) {
  pendingPhotoDataUrl = null;
  pendingPhotoName = "";
  dom.prodPhotoInput.value = "";
  dom.editSaveBtn.textContent = sheetConnected ? "Guardar en Google Sheets" : "Guardar en borrador";

  if (index === null) {
    editingId = null;
    dom.editModalTitle.textContent = "Agregar nuevo ramo";
    dom.prodName.value = "";
    dom.prodCategory.value = "Ramos";
    dom.prodPrice.value = "";
    dom.prodStatus.value = "true";
    dom.prodDesc.value = "";
    dom.prodWrap.value = "";
    dom.prodFlowers.value = "";
    dom.prodPhotoPreview.hidden = true;
    dom.prodPhotoPreview.src = "";
    dom.prodPhotoPlaceholder.hidden = false;
    dom.prodPhotoNote.textContent = "Sube una foto para el nuevo ramo";
  } else {
    const p = catalog.products[index];
    if (!p) return;
    editingId = p.id;
    dom.editModalTitle.textContent = `Editar: ${p.name}`;
    dom.prodName.value = p.name || "";
    dom.prodCategory.value = p.category || "Ramos";
    dom.prodPrice.value = typeof p.price === "number" && p.price > 0 ? String(p.price) : "";
    dom.prodStatus.value = p.available === false ? "false" : "true";
    dom.prodDesc.value = p.description || "";
    dom.prodWrap.value = p.wrap || "";
    dom.prodFlowers.value = p.flowers || "";
    if (p.image) {
      dom.prodPhotoPreview.src = p.image;
      dom.prodPhotoPreview.hidden = false;
      dom.prodPhotoPlaceholder.hidden = true;
      dom.prodPhotoNote.textContent = "Foto actual (puedes elegir otra para reemplazarla)";
    } else {
      dom.prodPhotoPreview.hidden = true;
      dom.prodPhotoPlaceholder.hidden = false;
      dom.prodPhotoNote.textContent = "Sin imagen";
    }
  }

  dom.editModal.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeProductModal() {
  dom.editModal.hidden = true;
  document.body.style.overflow = "";
}

// =========================================================
// Google Sheets + Google Drive (Apps Script Web App)
// =========================================================
function getSheetConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(SHEET_CFG_KEY) || "null");
    if (saved) return { url: String(saved.url || "").trim(), password: String(saved.password || "") };
  } catch {}
  return { url: "", password: "" };
}

function saveSheetConfig(url, password) {
  const cfg = { url: String(url || "").trim(), password: String(password || "") };
  localStorage.setItem(SHEET_CFG_KEY, JSON.stringify(cfg));
  return cfg;
}

function setSheetLog(text, type = "") {
  dom.sheetLog.hidden = false;
  dom.sheetLog.textContent = text;
  dom.sheetLog.className = `publish-log${type ? ` is-${type}` : ""}`;
}

function updateSheetPill(connected) {
  sheetConnected = Boolean(connected);
  dom.sheetConnPill.textContent = connected ? "Conectado" : "Sin conectar";
  dom.sheetConnPill.classList.toggle("is-connected", connected);
  dom.btnSyncSheet.hidden = !connected;
  dom.btnDisconnectSheet.hidden = !connected;
  if (dom.btnSaveSettings) {
    dom.btnSaveSettings.textContent = connected ? "Guardar en Google Sheets" : "Guardar datos en borrador";
  }
  setDirty(isDirty);
}

async function sheetPost(payload) {
  const cfg = getSheetConfig();
  if (!cfg.url || !cfg.password) {
    throw new Error("Conecta primero tu Google Sheet con URL y clave.");
  }
  const res = await fetch(cfg.url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ ...payload, password: cfg.password })
  });
  const data = await res.json();
  if (!data || !data.ok) {
    throw new Error((data && data.error) || "Error al guardar en Google Sheets.");
  }
  return data;
}

async function connectSheet(silent = false) {
  const url = dom.sheetApiUrl.value.trim();
  const password = dom.sheetPassword.value;
  if (!url || !password) {
    if (!silent) setSheetLog("Pega la URL de Apps Script y tu clave de administración.", "error");
    return false;
  }
  dom.btnConnectSheet.disabled = true;
  if (!silent) setSheetLog("Verificando conexión con Menú Miev Floristería...");
  saveSheetConfig(url, password);

  try {
    const data = await sheetPost({ action: "verify" });
    catalog = {
      settings: { ...catalog.settings, ...(data.settings || {}), sheetApiUrl: url },
      products: normalizeProducts(data.products || [])
    };
    localStorage.removeItem(DRAFT_KEY);
    updateSheetPill(true);
    setDirty(false);
    renderProductList();
    hydrateSettingsForm();
    if (!silent) {
      setSheetLog(`¡Conectado! Se cargaron ${catalog.products.length} ramos desde Menú Miev Floristería. Cada cambio que hagas aquí se guarda directo en tu hoja.`, "ok");
      showToast("Google Sheet conectado");
    }
    return true;
  } catch (err) {
    updateSheetPill(false);
    if (!silent) {
      setSheetLog(`No se pudo conectar: ${err.message}`, "error");
    }
    return false;
  } finally {
    dom.btnConnectSheet.disabled = false;
  }
}

// =========================================================
// GitHub Pages directo (alternativa)
// =========================================================
function getGhConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(GH_CFG_KEY) || "null");
    if (saved) return { ...DEFAULT_GH, ...saved };
  } catch {}
  return { ...DEFAULT_GH };
}

function saveGhConfig() {
  const cfg = {
    owner: dom.ghOwner.value.trim(),
    repo: dom.ghRepo.value.trim(),
    branch: dom.ghBranch.value.trim() || "main",
    token: dom.ghToken.value.trim()
  };
  localStorage.setItem(GH_CFG_KEY, JSON.stringify(cfg));
  updateConnPill(cfg);
  return cfg;
}

function updateConnPill(cfg) {
  const hasToken = Boolean(cfg && cfg.token && cfg.owner && cfg.repo);
  dom.connPill.textContent = hasToken ? "Token guardado" : "Sin conectar";
  dom.connPill.classList.toggle("is-connected", hasToken);
  dom.btnClearGh.hidden = !hasToken;
}

function setPublishLog(text, type = "") {
  dom.publishLog.hidden = false;
  dom.publishLog.textContent = text;
  dom.publishLog.className = `publish-log${type ? ` is-${type}` : ""}`;
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function ghGetSha(cfg, path) {
  const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${path}?ref=${encodeURIComponent(cfg.branch)}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: "application/vnd.github+json"
    }
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Error ${res.status} al leer ${path}`);
  }
  const data = await res.json();
  return data.sha || null;
}

async function ghPutFile(cfg, path, base64Content, message) {
  const sha = await ghGetSha(cfg, path);
  const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${path}`;
  const payload = {
    message,
    content: base64Content,
    branch: cfg.branch
  };
  if (sha) payload.sha = sha;

  const res = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Error ${res.status} al subir ${path}`);
  }
}

async function testGitHubConnection() {
  const cfg = saveGhConfig();
  if (!cfg.owner || !cfg.repo || !cfg.token) {
    setPublishLog("Completa usuario, repositorio y tu token privado de GitHub.", "error");
    return;
  }
  dom.btnTestGh.disabled = true;
  setPublishLog("Probando conexión con GitHub...");
  try {
    const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        Accept: "application/vnd.github+json"
      }
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.message || `No se pudo acceder al repositorio (HTTP ${res.status})`);
    }
    const repoInfo = await res.json();
    const canPush = repoInfo.permissions ? repoInfo.permissions.push : true;
    dom.connPill.textContent = canPush ? "Conectado" : "Solo lectura";
    dom.connPill.classList.toggle("is-connected", Boolean(canPush));
    setPublishLog(
      canPush
        ? `Conexión exitosa con ${cfg.owner}/${cfg.repo} (rama ${cfg.branch}). Ya puedes publicar cambios.`
        : "Conectado, pero el token no tiene permiso de escritura (Contents: Read and write).",
      canPush ? "ok" : "error"
    );
  } catch (err) {
    setPublishLog(`Error de conexión: ${err.message}`, "error");
  } finally {
    dom.btnTestGh.disabled = false;
  }
}

async function publishToGitHub() {
  const cfg = saveGhConfig();
  if (!cfg.token) {
    switchTab("publish");
    setPublishLog("Conecta Google Sheets arriba o pega tu token privado de GitHub aquí.", "error");
    dom.ghToken.focus();
    return;
  }

  dom.btnPublishGh.disabled = true;
  dom.btnDirtyPublish.disabled = true;
  const logLines = ["Iniciando publicación..."];
  setPublishLog(logLines.join("\n"));

  try {
    const clone = JSON.parse(JSON.stringify(catalog));
    let uploadedCount = 0;

    for (let i = 0; i < clone.products.length; i++) {
      const p = clone.products[i];
      if (String(p.image || "").startsWith("data:image/")) {
        const base64Body = p.image.split(",")[1];
        const fileName = `${slugify(p.name)}-${Date.now().toString(36)}.jpg`;
        const assetPath = `assets/${fileName}`;
        logLines.push(`Subiendo foto: ${assetPath}...`);
        setPublishLog(logLines.join("\n"));
        await ghPutFile(cfg, assetPath, base64Body, `Subir foto para ${p.name}`);
        p.image = assetPath;
        uploadedCount++;
      }
    }

    logLines.push("Actualizando data/catalogo.json...");
    setPublishLog(logLines.join("\n"));
    const jsonText = JSON.stringify(clone, null, 2) + "\n";
    await ghPutFile(cfg, "data/catalogo.json", utf8ToBase64(jsonText), "Actualizar catálogo desde panel admin Miev");

    catalog = clone;
    localStorage.removeItem(DRAFT_KEY);
    setDirty(false);
    renderProductList();
    logLines.push(
      `¡Publicado con éxito! (${uploadedCount} ${uploadedCount === 1 ? "foto nueva" : "fotos nuevas"}).`
    );
    logLines.push("GitHub Pages actualizará tu página pública en ~30 a 60 segundos.");
    setPublishLog(logLines.join("\n"), "ok");
    showToast("Cambios publicados en Miev Floristería");
  } catch (err) {
    logLines.push(`Error: ${err.message}`);
    setPublishLog(logLines.join("\n"), "error");
    showToast("No se pudo publicar. Revisa el detalle.");
  } finally {
    dom.btnPublishGh.disabled = false;
    dom.btnDirtyPublish.disabled = false;
  }
}

async function loadInitialCatalog() {
  const draftRaw = localStorage.getItem(DRAFT_KEY);
  const savedSheet = getSheetConfig();

  try {
    const res = await fetch(`data/catalogo.json?v=${Date.now()}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.products)) {
        catalog = {
          settings: { ...catalog.settings, ...(data.settings || {}) },
          products: normalizeProducts(data.products)
        };
      }
    }
  } catch {
    showToast("No se pudo leer data/catalogo.json");
  }

  // Prefill URL de Google Apps Script desde catalogo.json o localStorage
  const prefillUrl = savedSheet.url || catalog.settings.sheetApiUrl || "";
  dom.sheetApiUrl.value = prefillUrl;
  dom.sheetPassword.value = savedSheet.password || "";

  if (savedSheet.url && savedSheet.password) {
    const ok = await connectSheet(true);
    if (ok) return;
  }

  if (draftRaw) {
    try {
      const draft = JSON.parse(draftRaw);
      if (draft && Array.isArray(draft.products)) {
        catalog = {
          settings: { ...catalog.settings, ...(draft.settings || {}) },
          products: normalizeProducts(draft.products)
        };
        setDirty(true, "Borrador recuperado en este navegador. Recuerda publicar tus cambios.");
      }
    } catch {}
  }

  renderProductList();
  hydrateSettingsForm();
}

// =========================================================
// Eventos
// =========================================================
dom.tabs.forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

dom.btnAddProduct.addEventListener("click", () => openProductModal(null));
dom.editCloseBtn.addEventListener("click", closeProductModal);
dom.editCancelBtn.addEventListener("click", closeProductModal);
dom.editModal.addEventListener("click", (e) => {
  if (e.target === dom.editModal) closeProductModal();
});

dom.prodPhotoInput.addEventListener("change", (e) => {
  const file = e.target.files && e.target.files[0];
  if (file) handleSelectedPhoto(file);
});

["dragenter", "dragover"].forEach((ev) => {
  dom.photoDropzone.addEventListener(ev, (e) => {
    e.preventDefault();
    dom.photoDropzone.classList.add("is-drag");
  });
});

["dragleave", "drop"].forEach((ev) => {
  dom.photoDropzone.addEventListener(ev, (e) => {
    e.preventDefault();
    dom.photoDropzone.classList.remove("is-drag");
  });
});

dom.photoDropzone.addEventListener("drop", (e) => {
  const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  if (file) handleSelectedPhoto(file);
});

dom.productForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = dom.prodName.value.trim();
  const category = dom.prodCategory.value.trim() || "Ramos";
  const rawPrice = dom.prodPrice.value.trim();
  const price = rawPrice === "" ? null : Number(rawPrice);
  const available = dom.prodStatus.value === "true";
  const description = dom.prodDesc.value.trim();
  const wrap = dom.prodWrap.value.trim();
  const flowers = dom.prodFlowers.value.trim();

  if (editingId === null && !pendingPhotoDataUrl && !sheetConnected) {
    showToast("Sube una foto para agregar el nuevo ramo.");
    return;
  }

  // Modo directo a Google Sheets + Drive
  if (sheetConnected) {
    const existing = editingId ? catalog.products.find((p) => p.id === editingId) : null;
    dom.editSaveBtn.disabled = true;
    dom.editSaveBtn.textContent = pendingPhotoDataUrl ? "Subiendo foto a Drive..." : "Guardando...";
    try {
      const data = await sheetPost({
        action: "save_product",
        product: {
          id: editingId || "",
          name,
          category,
          price: Number.isFinite(price) && price > 0 ? price : "",
          available,
          description,
          wrap: wrap || "Presentación clásica Miev con sello y tarjeta",
          flowers: flowers || "Flores frescas de temporada",
          foto: existing ? (existing.foto || "") : "",
          fotoUrl: existing && String(existing.image || "").startsWith("http") ? existing.image : ""
        },
        photoDataUrl: pendingPhotoDataUrl || ""
      });
      catalog.products = normalizeProducts(data.products || []);
      renderProductList();
      closeProductModal();
      showToast(editingId ? `Guardado en Google Sheets: ${name}` : `Ramo agregado a Google Sheets: ${name}`);
    } catch (err) {
      showToast(`Error: ${err.message}`);
    } finally {
      dom.editSaveBtn.disabled = false;
      dom.editSaveBtn.textContent = "Guardar en Google Sheets";
    }
    return;
  }

  // Modo borrador local / GitHub
  if (editingId === null) {
    let id = slugify(name);
    if (catalog.products.some((p) => p.id === id)) {
      id = `${id}-${Date.now().toString(36).slice(-4)}`;
    }
    catalog.products.unshift({
      id,
      name,
      description,
      category,
      price: Number.isFinite(price) && price > 0 ? price : null,
      available,
      image: pendingPhotoDataUrl,
      alt: `${name} de Miev Floristería`,
      wrap: wrap || "Presentación clásica Miev con sello y tarjeta",
      flowers: flowers || "Flores frescas de temporada"
    });
    showToast(`Agregado: ${name}`);
  } else {
    const target = catalog.products.find((p) => p.id === editingId);
    if (target) {
      target.name = name;
      target.category = category;
      target.price = Number.isFinite(price) && price > 0 ? price : null;
      target.available = available;
      target.description = description;
      target.wrap = wrap;
      target.flowers = flowers;
      if (pendingPhotoDataUrl) {
        target.image = pendingPhotoDataUrl;
      }
      target.alt = `${name} de Miev Floristería`;
      showToast(`Actualizado: ${name}`);
    }
  }

  saveDraft();
  renderProductList();
  closeProductModal();
});

dom.productList.addEventListener("change", async (e) => {
  const input = e.target.closest("[data-price-index]");
  if (!input) return;
  const idx = Number(input.dataset.priceIndex);
  const raw = input.value.trim();
  const num = raw === "" ? null : Number(raw);
  const cleanPrice = Number.isFinite(num) && num > 0 ? num : null;
  const target = catalog.products[idx];

  if (sheetConnected && target) {
    input.disabled = true;
    try {
      const data = await sheetPost({
        action: "update_price",
        id: target.id,
        price: cleanPrice === null ? "" : cleanPrice
      });
      catalog.products = normalizeProducts(data.products || []);
      renderProductList();
      showToast(`Precio actualizado en Google Sheets: ${target.name}`);
    } catch (err) {
      showToast(`Error: ${err.message}`);
      input.disabled = false;
    }
    return;
  }

  target.price = cleanPrice;
  saveDraft();
  renderProductList();
  showToast("Precio actualizado en borrador");
});

dom.productList.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const idx = Number(btn.dataset.index);
  const action = btn.dataset.action;
  const p = catalog.products[idx];
  if (!p) return;

  if (action === "edit") {
    openProductModal(idx);
  } else if (action === "toggle") {
    const nextAvail = p.available === false;
    if (sheetConnected) {
      btn.disabled = true;
      try {
        const data = await sheetPost({
          action: "toggle_available",
          id: p.id,
          available: nextAvail
        });
        catalog.products = normalizeProducts(data.products || []);
        renderProductList();
        showToast(nextAvail ? "Disponible en Google Sheets" : "Marcado como agotado en Google Sheets");
      } catch (err) {
        showToast(`Error: ${err.message}`);
        btn.disabled = false;
      }
      return;
    }
    p.available = nextAvail;
    saveDraft();
    renderProductList();
    showToast(p.available ? "Marcado como disponible" : "Marcado como agotado");
  } else if (action === "delete") {
    if (!confirm(`¿Eliminar "${p.name}" del catálogo?`)) return;
    if (sheetConnected) {
      btn.disabled = true;
      try {
        const data = await sheetPost({
          action: "delete_product",
          id: p.id
        });
        catalog.products = normalizeProducts(data.products || []);
        renderProductList();
        showToast("Ramo eliminado de Google Sheets");
      } catch (err) {
        showToast(`Error: ${err.message}`);
        btn.disabled = false;
      }
      return;
    }
    catalog.products.splice(idx, 1);
    saveDraft();
    renderProductList();
    showToast("Ramo eliminado del borrador");
  }
});

dom.settingsForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const nextSettings = {
    brandName: dom.setBrand.value.trim() || "Miev Floristería",
    currency: dom.setCurrency.value || "MXN",
    whatsapp: dom.setWhatsapp.value.trim(),
    instagram: dom.setInstagram.value.trim(),
    city: dom.setCity.value.trim(),
    availabilityNote: dom.setNote.value.trim() || "Pedidos bajo cotización y disponibilidad de temporada"
  };

  if (sheetConnected) {
    dom.btnSaveSettings.disabled = true;
    try {
      const data = await sheetPost({ action: "save_settings", settings: nextSettings });
      catalog.settings = { ...catalog.settings, ...(data.settings || nextSettings) };
      renderProductList();
      showToast("Datos guardados en Google Sheets");
    } catch (err) {
      showToast(`Error: ${err.message}`);
    } finally {
      dom.btnSaveSettings.disabled = false;
    }
    return;
  }

  catalog.settings = { ...catalog.settings, ...nextSettings };
  saveDraft();
  renderProductList();
  showToast("Datos guardados en borrador");
});

// Google Sheets buttons
dom.btnConnectSheet.addEventListener("click", () => connectSheet(false));
dom.btnSyncSheet.addEventListener("click", () => connectSheet(false));
dom.btnDisconnectSheet.addEventListener("click", () => {
  localStorage.removeItem(SHEET_CFG_KEY);
  dom.sheetPassword.value = "";
  updateSheetPill(false);
  setSheetLog("Google Sheet desconectado en este navegador.");
  showToast("Google Sheet desconectado");
});

// GitHub buttons
dom.btnTestGh.addEventListener("click", testGitHubConnection);
dom.btnPublishGh.addEventListener("click", publishToGitHub);
dom.btnDirtyPublish.addEventListener("click", publishToGitHub);

dom.btnClearGh.addEventListener("click", () => {
  dom.ghToken.value = "";
  const cfg = saveGhConfig();
  updateConnPill(cfg);
  setPublishLog("Token eliminado de este navegador.");
  showToast("GitHub desconectado");
});

dom.btnExportJson.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(catalog, null, 2) + "\n"], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "catalogo.json";
  a.click();
  URL.revokeObjectURL(url);
  showToast("catalogo.json descargado");
});

dom.inputImportJson.addEventListener("change", async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!data || !Array.isArray(data.products)) throw new Error("Formato inválido");
    catalog = {
      settings: { ...catalog.settings, ...(data.settings || {}) },
      products: normalizeProducts(data.products)
    };
    saveDraft();
    renderProductList();
    hydrateSettingsForm();
    showToast("Catálogo importado en borrador");
  } catch {
    showToast("El archivo JSON no es válido.");
  }
  e.target.value = "";
});

dom.btnResetDraft.addEventListener("click", async () => {
  if (!confirm("¿Descartar los cambios no publicados y recargar el catálogo actual?")) return;
  localStorage.removeItem(DRAFT_KEY);
  setDirty(false);
  await loadInitialCatalog();
  showToast("Borrador descartado");
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !dom.editModal.hidden) closeProductModal();
});

// Init
(function init() {
  const gh = getGhConfig();
  dom.ghOwner.value = gh.owner;
  dom.ghRepo.value = gh.repo;
  dom.ghBranch.value = gh.branch;
  dom.ghToken.value = gh.token;
  updateConnPill(gh);
  loadInitialCatalog();
})();
