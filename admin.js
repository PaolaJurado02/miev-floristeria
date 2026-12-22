/**
 * Miev Floristería — Lógica del Panel Administrativo (solo Google Sheets + Drive)
 *
 * Cada cambio se guarda al instante en "Menú Miev Floristería" y las fotos
 * nuevas se suben automáticamente a la carpeta "Fotos Miev" en Google Drive.
 */

const SHEET_CFG_KEY = "miev_admin_sheet_cfg_v1";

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

let editingId = null;
let pendingPhotoDataUrl = null;
let sheetConnected = false;

const dom = {
  syncBadge: document.getElementById("sync-status-badge"),
  catalogConnectHint: document.getElementById("catalog-connect-hint"),
  btnGoConnect: document.getElementById("btn-go-connect"),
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
  loadingOverlay: document.getElementById("adm-loading-overlay"),
  loadingText: document.getElementById("adm-loading-text"),
  toast: document.getElementById("adm-toast")
};

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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

function showLoading(message = "Cargando desde Google Sheet...") {
  if (dom.loadingText) dom.loadingText.textContent = message;
  if (dom.loadingOverlay) dom.loadingOverlay.hidden = false;
  if (dom.syncBadge) {
    dom.syncBadge.textContent = "Cargando...";
    dom.syncBadge.classList.remove("is-dirty");
    dom.syncBadge.classList.add("is-loading");
  }
}

function hideLoading() {
  if (dom.loadingOverlay) dom.loadingOverlay.hidden = true;
  if (dom.syncBadge) {
    dom.syncBadge.classList.remove("is-loading");
    dom.syncBadge.textContent = sheetConnected ? "Conectado" : "Sin conectar";
    dom.syncBadge.classList.toggle("is-dirty", !sheetConnected);
  }
}

function renderSkeletons(count = 3) {
  dom.productList.setAttribute("aria-busy", "true");
  dom.productList.innerHTML = Array.from({ length: count })
    .map(() => `
      <div class="skeleton-card" aria-hidden="true">
        <div class="skel skel-thumb"></div>
        <div class="skel-body">
          <div class="skel skel-chip"></div>
          <div class="skel skel-title"></div>
          <div class="skel skel-line"></div>
        </div>
        <div class="skel skel-action"></div>
      </div>
    `)
    .join("");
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

function requireSheetConnection() {
  if (sheetConnected) return true;
  switchTab("publish");
  setSheetLog("Conecta tu Google Sheet con tu clave para guardar cambios.", "error");
  dom.sheetPassword.focus();
  showToast("Primero conecta tu Google Sheet");
  return false;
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
  dom.productList.setAttribute("aria-busy", "false");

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
      const priceVal = typeof p.price === "number" && p.price > 0 ? p.price : "";
      return `
        <article class="adm-product-card${isAvail ? "" : " is-soldout"}">
          <div class="adm-thumb">
            <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" />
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
  if (!requireSheetConnection()) return;
  pendingPhotoDataUrl = null;
  dom.prodPhotoInput.value = "";
  dom.editSaveBtn.textContent = "Guardar en Google Sheet";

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
  dom.syncBadge.classList.remove("is-loading");
  dom.syncBadge.textContent = connected ? "Conectado" : "Sin conectar";
  dom.syncBadge.classList.toggle("is-dirty", !connected);
  dom.btnSyncSheet.hidden = !connected;
  dom.btnDisconnectSheet.hidden = !connected;
  dom.catalogConnectHint.hidden = connected;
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

async function connectSheet(silent = false, label = "Cargando precios desde Google Sheet...") {
  const url = dom.sheetApiUrl.value.trim();
  const password = dom.sheetPassword.value;
  if (!url || !password) {
    if (!silent) setSheetLog("Pega la URL de Apps Script y tu clave de administración.", "error");
    return false;
  }
  dom.btnConnectSheet.disabled = true;
  dom.btnSyncSheet.disabled = true;
  if (!silent) {
    showLoading(label);
    setSheetLog("Verificando conexión con Menú Miev Floristería...");
  } else {
    renderSkeletons(3);
  }
  saveSheetConfig(url, password);

  try {
    const data = await sheetPost({ action: "verify" });
    catalog = {
      settings: { ...catalog.settings, ...(data.settings || {}), sheetApiUrl: url },
      products: normalizeProducts(data.products || [])
    };
    updateSheetPill(true);
    renderProductList();
    hydrateSettingsForm();
    if (!silent) {
      setSheetLog(`¡Conectado! Se cargaron ${catalog.products.length} ramos desde Menú Miev Floristería.`, "ok");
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
    dom.btnSyncSheet.disabled = false;
    if (!silent) hideLoading();
  }
}

async function loadInitialCatalog() {
  const savedSheet = getSheetConfig();
  renderSkeletons(3);
  dom.syncBadge.textContent = "Cargando...";
  dom.syncBadge.classList.remove("is-dirty");
  dom.syncBadge.classList.add("is-loading");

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
    showToast("No se pudo cargar el catálogo base.");
  }

  const prefillUrl = savedSheet.url || catalog.settings.sheetApiUrl || "";
  dom.sheetApiUrl.value = prefillUrl;
  dom.sheetPassword.value = savedSheet.password || "";

  if (savedSheet.url && savedSheet.password) {
    const ok = await connectSheet(true);
    if (ok) return;
  }

  // Si aún no hay clave guardada, mostrar datos en vivo de solo lectura si existe la URL
  if (prefillUrl) {
    try {
      const liveRes = await fetch(`${prefillUrl}?v=${Date.now()}`, { cache: "no-store" });
      if (liveRes.ok) {
        const liveData = await liveRes.json();
        if (liveData && liveData.ok && Array.isArray(liveData.products)) {
          catalog = {
            settings: { ...catalog.settings, ...(liveData.settings || {}), sheetApiUrl: prefillUrl },
            products: normalizeProducts(liveData.products)
          };
        }
      }
    } catch {}
  }

  updateSheetPill(false);
  renderProductList();
  hydrateSettingsForm();
}

// =========================================================
// Eventos
// =========================================================
dom.tabs.forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

dom.btnGoConnect.addEventListener("click", () => {
  switchTab("publish");
  dom.sheetPassword.focus();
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
  if (!requireSheetConnection()) return;

  const name = dom.prodName.value.trim();
  const category = dom.prodCategory.value.trim() || "Ramos";
  const rawPrice = dom.prodPrice.value.trim();
  const price = rawPrice === "" ? null : Number(rawPrice);
  const available = dom.prodStatus.value === "true";
  const description = dom.prodDesc.value.trim();
  const wrap = dom.prodWrap.value.trim();
  const flowers = dom.prodFlowers.value.trim();
  const existing = editingId ? catalog.products.find((p) => p.id === editingId) : null;

  dom.editSaveBtn.disabled = true;
  const saveMsg = pendingPhotoDataUrl ? "Subiendo foto a Drive y guardando..." : "Guardando en Google Sheet...";
  dom.editSaveBtn.textContent = saveMsg;
  showLoading(saveMsg);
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
    showToast(editingId ? `Guardado: ${name}` : `Ramo agregado: ${name}`);
  } catch (err) {
    showToast(`Error: ${err.message}`);
  } finally {
    dom.editSaveBtn.disabled = false;
    dom.editSaveBtn.textContent = "Guardar en Google Sheet";
    hideLoading();
  }
});

dom.productList.addEventListener("change", async (e) => {
  const input = e.target.closest("[data-price-index]");
  if (!input) return;
  const idx = Number(input.dataset.priceIndex);
  const target = catalog.products[idx];
  if (!target) return;

  if (!requireSheetConnection()) {
    input.value = typeof target.price === "number" && target.price > 0 ? target.price : "";
    return;
  }

  const raw = input.value.trim();
  const num = raw === "" ? null : Number(raw);
  const cleanPrice = Number.isFinite(num) && num > 0 ? num : null;

  input.disabled = true;
  showLoading("Actualizando precio en Google Sheet...");
  try {
    const data = await sheetPost({
      action: "update_price",
      id: target.id,
      price: cleanPrice === null ? "" : cleanPrice
    });
    catalog.products = normalizeProducts(data.products || []);
    renderProductList();
    showToast(`Precio actualizado: ${target.name}`);
  } catch (err) {
    showToast(`Error: ${err.message}`);
    input.disabled = false;
  } finally {
    hideLoading();
  }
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
    if (!requireSheetConnection()) return;
    const nextAvail = p.available === false;
    btn.disabled = true;
    showLoading("Actualizando disponibilidad...");
    try {
      const data = await sheetPost({
        action: "toggle_available",
        id: p.id,
        available: nextAvail
      });
      catalog.products = normalizeProducts(data.products || []);
      renderProductList();
      showToast(nextAvail ? "Marcado como disponible" : "Marcado como agotado");
    } catch (err) {
      showToast(`Error: ${err.message}`);
      btn.disabled = false;
    } finally {
      hideLoading();
    }
  } else if (action === "delete") {
    if (!requireSheetConnection()) return;
    if (!confirm(`¿Eliminar "${p.name}" del catálogo?`)) return;
    btn.disabled = true;
    showLoading("Eliminando de Google Sheet...");
    try {
      const data = await sheetPost({
        action: "delete_product",
        id: p.id
      });
      catalog.products = normalizeProducts(data.products || []);
      renderProductList();
      showToast("Ramo eliminado de Google Sheet");
    } catch (err) {
      showToast(`Error: ${err.message}`);
      btn.disabled = false;
    } finally {
      hideLoading();
    }
  }
});

dom.settingsForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!requireSheetConnection()) return;

  const nextSettings = {
    brandName: dom.setBrand.value.trim() || "Miev Floristería",
    currency: dom.setCurrency.value || "MXN",
    whatsapp: dom.setWhatsapp.value.trim(),
    instagram: dom.setInstagram.value.trim(),
    city: dom.setCity.value.trim(),
    availabilityNote: dom.setNote.value.trim() || "Pedidos bajo cotización y disponibilidad de temporada"
  };

  dom.btnSaveSettings.disabled = true;
  showLoading("Guardando datos del negocio...");
  try {
    const data = await sheetPost({ action: "save_settings", settings: nextSettings });
    catalog.settings = { ...catalog.settings, ...(data.settings || nextSettings) };
    renderProductList();
    showToast("Datos guardados en Google Sheet");
  } catch (err) {
    showToast(`Error: ${err.message}`);
  } finally {
    dom.btnSaveSettings.disabled = false;
    hideLoading();
  }
});

dom.btnConnectSheet.addEventListener("click", () => connectSheet(false, "Conectando con Google Sheet..."));
dom.btnSyncSheet.addEventListener("click", () => connectSheet(false, "Recargando precios desde Google Sheet..."));
dom.btnDisconnectSheet.addEventListener("click", () => {
  localStorage.removeItem(SHEET_CFG_KEY);
  dom.sheetPassword.value = "";
  updateSheetPill(false);
  setSheetLog("Google Sheet desconectado en este navegador.");
  showToast("Google Sheet desconectado");
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !dom.editModal.hidden) closeProductModal();
});

loadInitialCatalog();
