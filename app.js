/**
 * Miev Floristería — Catálogo dinámico conectado a data/catalogo.json
 * Incluye soporte para precios, disponibilidad (Activo / Agotado),
 * categorías dinámicas, WhatsApp, Instagram y vista previa local desde admin.html.
 */
const DEFAULT_CATALOG = {
  settings: {
    brandName: "Miev Floristería",
    whatsapp: "",
    instagram: "",
    city: "",
    currency: "MXN",
    availabilityNote: "Pedidos bajo cotización y disponibilidad de temporada"
  },
  products: [
    {
      id: "rosas-gerberas",
      name: "Ramo de rosas y gerberas",
      description: "Rosas naranjas, gerberas y margaritas amarillas en papel color vino.",
      category: "Ramos",
      price: null,
      available: true,
      image: "assets/rosas-gerberas.jpg",
      alt: "Ramo de rosas naranjas, gerberas y margaritas amarillas envuelto en papel color vino con tarjeta Miev",
      wrap: "Papel coreano color vino con sello y tarjeta Miev",
      flowers: "Rosas naranjas, gerberas, margaritas amarillas y follaje fino"
    },
    {
      id: "tulipanes-rosas",
      name: "Ramo de tulipanes rosas",
      description: "Tulipanes rosas en papel rosa metálico con encaje blanco.",
      category: "Ramos",
      price: null,
      available: true,
      image: "assets/tulipanes-rosas.jpg",
      alt: "Ramo de tulipanes rosas frescos en papel rosa metálico y encaje blanco calado de Miev Floristería",
      wrap: "Papel rosa metálico, encaje blanco calado y listón satinado",
      flowers: "Tulipanes rosas frescos de temporada"
    },
    {
      id: "gerberas-naranjas",
      name: "Ramo de gerberas naranjas",
      description: "Gerberas naranjas con crisantemos blancos y craspedias amarillas.",
      category: "Ramos",
      price: null,
      available: true,
      image: "assets/gerberas-naranjas.jpg",
      alt: "Ramo de gerberas naranjas vibrantes con crisantemos blancos, craspedias amarillas y listón naranja",
      wrap: "Papel translúcido crema con filo dorado y listón naranja",
      flowers: "Gerberas naranjas, crisantemos blancos, craspedias amarillas y follaje verde"
    },
    {
      id: "caja-gerberas-azules",
      name: "Caja de gerberas azules",
      description: "Gerberas azules, rosas blancas y tulipanes en caja blanca con listón.",
      category: "Arreglos",
      price: null,
      available: true,
      image: "assets/caja-gerberas-azules.jpg",
      alt: "Arreglo de gerberas azules, rosas blancas y tulipanes blancos en caja cilíndrica blanca con listón azul",
      wrap: "Caja cilíndrica blanca con sello negro Miev y listón organza azul",
      flowers: "Gerberas azules, rosas blancas, tulipanes blancos y acentos azules"
    }
  ]
};

let MIEV_CONFIG = { ...DEFAULT_CATALOG.settings };
let PRODUCTS = [...DEFAULT_CATALOG.products];
let activeFilter = "Todos";
let activeProductId = null;
let modalQty = 1;
let bag = [];

const dom = {
  header: document.getElementById("site-header"),
  grid: document.getElementById("product-grid"),
  filterBar: document.getElementById("filter-bar"),
  bagCount: document.getElementById("bag-count"),
  bagSubtitle: document.getElementById("bag-subtitle"),
  bagItems: document.getElementById("bag-items"),
  bagFooter: document.getElementById("bag-footer"),
  bagTotalLabel: document.getElementById("bag-total-label"),
  bagDrawer: document.getElementById("bag-drawer"),
  bagBackdrop: document.getElementById("bag-backdrop"),
  openBagBtn: document.getElementById("open-bag-btn"),
  closeBagBtn: document.getElementById("bag-close-btn"),
  bagCopyBtn: document.getElementById("bag-copy-btn"),
  bagWhatsapp: document.getElementById("bag-whatsapp-link"),
  bagSentPrompt: document.getElementById("bag-sent-prompt"),
  bagClearBtn: document.getElementById("bag-clear-btn"),
  bagKeepBtn: document.getElementById("bag-keep-btn"),
  bagCustomer: document.getElementById("bag-customer"),
  bagDate: document.getElementById("bag-date"),
  modal: document.getElementById("product-modal"),
  modalCloseBtn: document.getElementById("modal-close-btn"),
  modalImg: document.getElementById("modal-img"),
  modalCategory: document.getElementById("modal-category"),
  modalTitle: document.getElementById("modal-title"),
  modalPrice: document.getElementById("modal-price"),
  modalDesc: document.getElementById("modal-desc"),
  modalWrap: document.getElementById("modal-wrap"),
  modalFlowers: document.getElementById("modal-flowers"),
  modalNote: document.getElementById("modal-note"),
  modalQtyMinus: document.getElementById("modal-qty-minus"),
  modalQtyPlus: document.getElementById("modal-qty-plus"),
  modalQtyVal: document.getElementById("modal-qty-val"),
  modalAddBtn: document.getElementById("modal-add-btn"),
  customForm: document.getElementById("custom-form"),
  customResult: document.getElementById("custom-result"),
  customSummaryText: document.getElementById("custom-summary-text"),
  copyCustomBtn: document.getElementById("copy-custom-btn"),
  customWhatsapp: document.getElementById("custom-whatsapp-link"),
  footerSocial: document.getElementById("footer-social"),
  footerWhatsapp: document.getElementById("footer-whatsapp-link"),
  footerInstagram: document.getElementById("footer-instagram-link"),
  footerCity: document.getElementById("footer-city"),
  footerNote: document.getElementById("footer-contact-note"),
  menuToggle: document.getElementById("menu-toggle"),
  mobileNav: document.getElementById("mobile-nav"),
  toast: document.getElementById("toast")
};

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function cleanPhone(raw) {
  let digits = String(raw || "").replace(/[^\d]/g, "");
  if (!digits) return "";
  // Quitar prefijo internacional 00 o 011 si existiera
  if (digits.startsWith("011")) digits = digits.slice(3);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  // Si es número mexicano de 10 dígitos (sin código de país), anteponer 52
  if (digits.length === 10 && (MIEV_CONFIG.currency || "MXN") === "MXN") {
    digits = `52${digits}`;
  }
  return digits;
}

function buildWhatsappUrl(text) {
  const waDigits = cleanPhone(MIEV_CONFIG.whatsapp);
  if (!waDigits) return "";
  return `https://wa.me/${waDigits}?text=${encodeURIComponent(text)}`;
}

function formatPrice(price) {
  if (typeof price !== "number" || Number.isNaN(price) || price <= 0) {
    return "Consultar precio";
  }
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: MIEV_CONFIG.currency || "MXN",
    maximumFractionDigits: 0
  }).format(price);
}

function showToast(message) {
  dom.toast.textContent = message;
  dom.toast.classList.add("is-visible");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    dom.toast.classList.remove("is-visible");
  }, 2600);
}

function applySettings() {
  if (MIEV_CONFIG.availabilityNote && dom.footerNote) {
    dom.footerNote.textContent = MIEV_CONFIG.availabilityNote;
  }

  const waDigits = cleanPhone(MIEV_CONFIG.whatsapp);
  const igHandle = String(MIEV_CONFIG.instagram || "").trim().replace(/^@/, "");
  const city = String(MIEV_CONFIG.city || "").trim();

  let hasAny = false;
  const footerWaUrl = buildWhatsappUrl(`Hola ${MIEV_CONFIG.brandName || "Miev Floristería"}, me gustaría información sobre sus arreglos.`);
  if (footerWaUrl && dom.footerWhatsapp) {
    dom.footerWhatsapp.href = footerWaUrl;
    dom.footerWhatsapp.hidden = false;
    hasAny = true;
  } else if (dom.footerWhatsapp) {
    dom.footerWhatsapp.hidden = true;
  }
  if (igHandle && dom.footerInstagram) {
    const igUrl = igHandle.startsWith("http") ? igHandle : `https://instagram.com/${igHandle}`;
    dom.footerInstagram.href = igUrl;
    dom.footerInstagram.textContent = igHandle.startsWith("http") ? "Instagram" : `@${igHandle}`;
    dom.footerInstagram.hidden = false;
    hasAny = true;
  }
  if (city && dom.footerCity) {
    dom.footerCity.textContent = city;
    dom.footerCity.hidden = false;
    hasAny = true;
  }
  if (dom.footerSocial) {
    dom.footerSocial.hidden = !hasAny;
  }
}

function renderFilterBar() {
  const counts = { Todos: PRODUCTS.length };
  PRODUCTS.forEach((p) => {
    const cat = p.category || "Ramos";
    counts[cat] = (counts[cat] || 0) + 1;
  });

  const categories = ["Todos", ...Object.keys(counts).filter((c) => c !== "Todos")];
  if (!categories.includes(activeFilter)) activeFilter = "Todos";

  dom.filterBar.innerHTML = categories
    .map((cat) => {
      const isActive = cat === activeFilter;
      const slug = cat.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      return `
        <button type="button" class="filter-pill ${isActive ? "is-active" : ""}" role="tab" aria-selected="${isActive}" data-filter="${escapeHtml(cat)}" id="filter-${slug}">
          ${escapeHtml(cat)} <span class="pill-count">${counts[cat]}</span>
        </button>
      `;
    })
    .join("");
}

function renderCatalog() {
  const items = activeFilter === "Todos"
    ? PRODUCTS
    : PRODUCTS.filter((p) => p.category === activeFilter);

  dom.grid.innerHTML = "";

  items.forEach((product, index) => {
    const isSoldOut = product.available === false;
    const card = document.createElement("article");
    card.className = `product-card${isSoldOut ? " is-soldout" : ""}`;
    card.style.animationDelay = `${index * 60}ms`;
    card.innerHTML = `
      <button type="button" class="product-media" data-action="detail" data-id="${escapeHtml(product.id)}" aria-label="Ver detalles de ${escapeHtml(product.name)}">
        <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.alt || product.name)}" loading="lazy" />
        <span class="product-badge${isSoldOut ? " is-soldout" : ""}">${isSoldOut ? "Agotado" : escapeHtml(product.category)}</span>
      </button>
      <div class="product-body">
        <div class="product-title-row">
          <h3 class="product-title">${escapeHtml(product.name)}</h3>
          <span class="product-price">${formatPrice(product.price)}</span>
        </div>
        <p class="product-desc">${escapeHtml(product.description)}</p>
        <div class="product-actions">
          <button type="button" class="btn btn-primary btn-grow" data-action="quick-add" data-id="${escapeHtml(product.id)}" id="add-${escapeHtml(product.id)}" ${isSoldOut ? "disabled" : ""}>
            ${isSoldOut ? "Agotado" : "Agregar al pedido"}
          </button>
          <button type="button" class="btn btn-ghost" data-action="detail" data-id="${escapeHtml(product.id)}" id="detail-${escapeHtml(product.id)}">
            Ver detalle
          </button>
        </div>
      </div>
    `;
    dom.grid.appendChild(card);
  });
}

function addToBag(productId, qty = 1, note = "") {
  const prod = PRODUCTS.find((p) => p.id === productId);
  if (!prod || prod.available === false) return;
  const cleanNote = note.trim();
  const existing = bag.find((item) => item.id === productId && item.note === cleanNote);
  if (existing) {
    existing.qty += qty;
  } else {
    bag.push({ id: productId, qty, note: cleanNote });
  }
  updateBagUI();
  showToast(`Agregado: ${prod.name}`);
}

function updateBagUI() {
  const totalItems = bag.reduce((sum, item) => sum + item.qty, 0);
  dom.bagCount.textContent = String(totalItems);
  dom.bagSubtitle.textContent = totalItems === 1 ? "1 artículo seleccionado" : `${totalItems} artículos seleccionados`;

  if (bag.length === 0) {
    dom.bagItems.innerHTML = `
      <div class="bag-empty">
        <p>Tu lista de pedido está vacía.<br />Elige tus ramos o arreglos favoritos del catálogo.</p>
        <button type="button" class="btn btn-ghost" id="bag-browse-btn">Explorar catálogo</button>
      </div>
    `;
    dom.bagFooter.style.display = "none";
    const browseBtn = document.getElementById("bag-browse-btn");
    if (browseBtn) {
      browseBtn.addEventListener("click", () => {
        closeBag();
        document.getElementById("catalogo").scrollIntoView({ behavior: "smooth" });
      });
    }
    return;
  }

  dom.bagFooter.style.display = "flex";
  dom.bagItems.innerHTML = bag
    .map((entry, idx) => {
      const p = PRODUCTS.find((item) => item.id === entry.id);
      if (!p) return "";
      const noteHtml = entry.note
        ? `<div class="bag-item-note">Tarjeta: "${escapeHtml(entry.note)}"</div>`
        : "";
      return `
        <div class="bag-item">
          <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" />
          <div>
            <div class="bag-item-title">${escapeHtml(p.name)}</div>
            <div class="bag-item-meta">${escapeHtml(p.category)} · ${formatPrice(p.price)}</div>
            ${noteHtml}
            <div class="bag-item-controls">
              <div class="bag-qty">
                <button type="button" data-bag-action="dec" data-index="${idx}" aria-label="Disminuir cantidad">−</button>
                <span>${entry.qty}</span>
                <button type="button" data-bag-action="inc" data-index="${idx}" aria-label="Aumentar cantidad">+</button>
              </div>
              <button type="button" class="remove-btn" data-bag-action="remove" data-index="${idx}">Quitar</button>
            </div>
          </div>
        </div>
      `;
    })
    .join("");

  const hasAllPrices = bag.every((entry) => {
    const p = PRODUCTS.find((item) => item.id === entry.id);
    return p && typeof p.price === "number" && p.price > 0;
  });

  if (hasAllPrices) {
    const sum = bag.reduce((acc, entry) => {
      const p = PRODUCTS.find((item) => item.id === entry.id);
      return acc + p.price * entry.qty;
    }, 0);
    dom.bagTotalLabel.textContent = formatPrice(sum);
  } else {
    dom.bagTotalLabel.textContent = "A cotizar";
  }

  updateBagWhatsappLink();
}

function buildBagSummary() {
  const lines = [`Hola ${MIEV_CONFIG.brandName || "Miev Floristería"}, me gustaría pedir/cotizar:`];
  bag.forEach((entry) => {
    const p = PRODUCTS.find((item) => item.id === entry.id);
    if (!p) return;
    const pricePart = typeof p.price === "number" && p.price > 0 ? ` — ${formatPrice(p.price * entry.qty)}` : "";
    lines.push(`• ${entry.qty}x ${p.name} (${p.category})${pricePart}`);
    if (entry.note) lines.push(`  Dedicatoria: "${entry.note}"`);
  });
  const totalText = dom.bagTotalLabel.textContent;
  if (totalText && totalText !== "A cotizar") {
    lines.push(`Total estimado: ${totalText}`);
  }
  const customer = dom.bagCustomer.value.trim();
  const date = dom.bagDate.value;
  if (customer) lines.push(`Nombre: ${customer}`);
  if (date) lines.push(`Fecha deseada: ${date}`);
  return lines.join("\n");
}

function updateBagWhatsappLink() {
  const waUrl = buildWhatsappUrl(buildBagSummary());
  if (!waUrl || bag.length === 0) {
    dom.bagWhatsapp.hidden = true;
    dom.bagWhatsapp.href = "#";
    return;
  }
  dom.bagWhatsapp.href = waUrl;
  dom.bagWhatsapp.hidden = false;
}

function openProductModal(productId) {
  const p = PRODUCTS.find((item) => item.id === productId);
  if (!p) return;
  const isSoldOut = p.available === false;
  activeProductId = p.id;
  modalQty = 1;
  dom.modalImg.src = p.image;
  dom.modalImg.alt = p.alt || p.name;
  dom.modalCategory.textContent = isSoldOut ? `${p.category} · Agotado` : p.category;
  dom.modalTitle.textContent = p.name;
  dom.modalPrice.textContent = formatPrice(p.price);
  dom.modalDesc.textContent = p.description;
  dom.modalWrap.textContent = p.wrap || "Presentación clásica Miev con sello y tarjeta";
  dom.modalFlowers.textContent = p.flowers || "Flores frescas de temporada";
  dom.modalNote.value = "";
  dom.modalQtyVal.textContent = "1";
  dom.modalAddBtn.disabled = isSoldOut;
  dom.modalAddBtn.textContent = isSoldOut ? "Agotado por ahora" : "Agregar al pedido";
  dom.modal.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeProductModal() {
  dom.modal.hidden = true;
  document.body.style.overflow = "";
}

function openBag() {
  dom.bagDrawer.hidden = false;
  dom.bagBackdrop.hidden = false;
  dom.openBagBtn.setAttribute("aria-expanded", "true");
  document.body.style.overflow = "hidden";
}

function closeBag() {
  dom.bagDrawer.hidden = true;
  dom.bagBackdrop.hidden = true;
  dom.openBagBtn.setAttribute("aria-expanded", "false");
  document.body.style.overflow = "";
}

async function copyText(text, successMsg) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMsg);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
    showToast(successMsg);
  }
}

const LEGACY_FOTO_MAP = {
  "rosas-gerberas.jpg": "assets/rosas-gerberas.jpg",
  "tulipanes.jpg": "assets/tulipanes-rosas.jpg",
  "tulipanes-rosas.jpg": "assets/tulipanes-rosas.jpg",
  "gerberas-naranja.jpg": "assets/gerberas-naranjas.jpg",
  "gerberas-naranjas.jpg": "assets/gerberas-naranjas.jpg",
  "caja-azul.jpg": "assets/caja-gerberas-azules.jpg",
  "caja-gerberas-azules.jpg": "assets/caja-gerberas-azules.jpg"
};

function normalizeProductImage(p) {
  const img = String((p && p.image) || "").trim();
  const foto = String((p && p.foto) || "").trim();
  if (img.startsWith("http://") || img.startsWith("https://") || img.startsWith("data:") || img.startsWith("assets/")) {
    return img;
  }
  const key = (img || foto).toLowerCase();
  return LEGACY_FOTO_MAP[key] || img || foto || "assets/rosas-gerberas.jpg";
}

function normalizeProducts(list) {
  return list.map((p) => ({
    ...p,
    image: normalizeProductImage(p)
  }));
}

async function loadCatalogData() {
  const params = new URLSearchParams(window.location.search);
  const usePreview = params.get("preview") === "local";

  if (usePreview) {
    try {
      const draftRaw = localStorage.getItem("miev_admin_draft_v1");
      if (draftRaw) {
        const draft = JSON.parse(draftRaw);
        if (draft && Array.isArray(draft.products)) {
          MIEV_CONFIG = { ...DEFAULT_CATALOG.settings, ...(draft.settings || {}) };
          PRODUCTS = normalizeProducts(draft.products);
          const banner = document.createElement("div");
          banner.className = "preview-banner";
          banner.innerHTML = `<span>Vista previa de cambios sin publicar</span><a href="admin.html">Volver al panel Admin</a>`;
          document.body.prepend(banner);
          return;
        }
      }
    } catch {
      // Continuar al archivo JSON público
    }
  }

  try {
    const res = await fetch(`data/catalogo.json?v=${Date.now()}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.products)) {
        MIEV_CONFIG = { ...DEFAULT_CATALOG.settings, ...(data.settings || {}) };
        PRODUCTS = normalizeProducts(data.products);
      }
    }
  } catch {
    // Usar respaldo integrado si no hay servidor HTTP
  }

  // Si está conectada la hoja de Google Sheets vía Apps Script, cargar datos en vivo
  const sheetUrl = String(MIEV_CONFIG.sheetApiUrl || "").trim();
  if (sheetUrl) {
    try {
      const liveRes = await fetch(`${sheetUrl}?v=${Date.now()}`, { cache: "no-store" });
      if (liveRes.ok) {
        const liveData = await liveRes.json();
        if (liveData && liveData.ok && Array.isArray(liveData.products) && liveData.products.length > 0) {
          const fallbackByName = new Map(
            PRODUCTS.map((item) => [String(item.name || "").trim().toLowerCase(), item])
          );
          const fallbackByImg = new Map(
            PRODUCTS.map((item) => [String(item.image || "").trim().toLowerCase(), item])
          );
          MIEV_CONFIG = { ...MIEV_CONFIG, ...(liveData.settings || {}) };
          PRODUCTS = normalizeProducts(liveData.products).map((lp) => {
            const match =
              fallbackByName.get(String(lp.name || "").trim().toLowerCase()) ||
              fallbackByImg.get(String(lp.image || "").trim().toLowerCase());
            return {
              ...lp,
              wrap: lp.wrap || (match ? match.wrap : ""),
              flowers: lp.flowers || (match ? match.flowers : "")
            };
          });
        }
      }
    } catch {
      // Mantener respaldo de data/catalogo.json si Google Sheets no responde
    }
  }
}

// Eventos
dom.filterBar.addEventListener("click", (e) => {
  const btn = e.target.closest(".filter-pill");
  if (!btn) return;
  activeFilter = btn.dataset.filter;
  dom.filterBar.querySelectorAll(".filter-pill").forEach((b) => {
    const selected = b === btn;
    b.classList.toggle("is-active", selected);
    b.setAttribute("aria-selected", String(selected));
  });
  renderCatalog();
});

dom.grid.addEventListener("click", (e) => {
  const trigger = e.target.closest("[data-action]");
  if (!trigger) return;
  const { action, id } = trigger.dataset;
  if (action === "detail") openProductModal(id);
  if (action === "quick-add") addToBag(id, 1, "");
});

dom.modalCloseBtn.addEventListener("click", closeProductModal);
dom.modal.addEventListener("click", (e) => {
  if (e.target === dom.modal) closeProductModal();
});

dom.modalQtyMinus.addEventListener("click", () => {
  modalQty = Math.max(1, modalQty - 1);
  dom.modalQtyVal.textContent = String(modalQty);
});

dom.modalQtyPlus.addEventListener("click", () => {
  modalQty = Math.min(20, modalQty + 1);
  dom.modalQtyVal.textContent = String(modalQty);
});

dom.modalAddBtn.addEventListener("click", () => {
  if (!activeProductId) return;
  addToBag(activeProductId, modalQty, dom.modalNote.value);
  closeProductModal();
  openBag();
});

dom.openBagBtn.addEventListener("click", openBag);
dom.closeBagBtn.addEventListener("click", closeBag);
dom.bagBackdrop.addEventListener("click", closeBag);

dom.bagItems.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-bag-action]");
  if (!btn) return;
  const idx = Number(btn.dataset.index);
  const action = btn.dataset.bagAction;
  if (action === "inc") bag[idx].qty += 1;
  if (action === "dec") {
    bag[idx].qty -= 1;
    if (bag[idx].qty <= 0) bag.splice(idx, 1);
  }
  if (action === "remove") bag.splice(idx, 1);
  updateBagUI();
});

dom.bagCustomer.addEventListener("input", updateBagWhatsappLink);
dom.bagDate.addEventListener("change", updateBagWhatsappLink);
dom.bagWhatsapp.addEventListener("click", (e) => {
  updateBagWhatsappLink();
  if (dom.bagWhatsapp.hidden || !dom.bagWhatsapp.getAttribute("href").startsWith("https://wa.me/")) {
    e.preventDefault();
    showToast("Configura el número de WhatsApp en Admin.");
    return;
  }
  if (dom.bagSentPrompt) {
    dom.bagSentPrompt.hidden = false;
  }
});
if (dom.bagClearBtn) {
  dom.bagClearBtn.addEventListener("click", () => {
    bag = [];
    dom.bagCustomer.value = "";
    dom.bagDate.value = "";
    if (dom.bagSentPrompt) dom.bagSentPrompt.hidden = true;
    updateBagUI();
    closeBag();
    showToast("Pedido vaciado. ¡Gracias por elegir Miev!");
  });
}
if (dom.bagKeepBtn) {
  dom.bagKeepBtn.addEventListener("click", () => {
    if (dom.bagSentPrompt) dom.bagSentPrompt.hidden = true;
  });
}
dom.bagCopyBtn.addEventListener("click", () => {
  copyText(buildBagSummary(), "Resumen del pedido copiado");
});

dom.customForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const data = new FormData(dom.customForm);
  const name = (data.get("name") || "").toString().trim();
  const occasion = (data.get("occasion") || "").toString();
  const style = (data.get("style") || "").toString();
  const date = (data.get("date") || "").toString();
  const colors = (data.get("colors") || "").toString().trim();
  const message = (data.get("message") || "").toString().trim();

  const lines = [
    `Hola ${MIEV_CONFIG.brandName || "Miev Floristería"}, me gustaría cotizar un arreglo personalizado:`,
    `• Nombre: ${name}`,
    `• Ocasión: ${occasion}`,
    `• Estilo: ${style}`
  ];
  if (date) lines.push(`• Fecha deseada: ${date}`);
  if (colors) lines.push(`• Colores / flores: ${colors}`);
  if (message) lines.push(`• Dedicatoria: "${message}"`);

  const summary = lines.join("\n");
  dom.customSummaryText.textContent = summary;
  dom.customResult.hidden = false;

  const customWaUrl = buildWhatsappUrl(summary);
  if (customWaUrl) {
    dom.customWhatsapp.href = customWaUrl;
    dom.customWhatsapp.hidden = false;
  } else {
    dom.customWhatsapp.hidden = true;
    dom.customWhatsapp.href = "#";
  }

  showToast("Resumen de encargo listo");
});

dom.copyCustomBtn.addEventListener("click", () => {
  copyText(dom.customSummaryText.textContent, "Resumen de encargo copiado");
});

dom.menuToggle.addEventListener("click", () => {
  const expanded = dom.menuToggle.getAttribute("aria-expanded") === "true";
  dom.menuToggle.setAttribute("aria-expanded", String(!expanded));
  dom.mobileNav.hidden = expanded;
});

document.querySelectorAll(".mobile-nav-link").forEach((link) => {
  link.addEventListener("click", () => {
    dom.mobileNav.hidden = true;
    dom.menuToggle.setAttribute("aria-expanded", "false");
  });
});

window.addEventListener("scroll", () => {
  dom.header.classList.toggle("is-scrolled", window.scrollY > 10);
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!dom.modal.hidden) closeProductModal();
    if (!dom.bagDrawer.hidden) closeBag();
  }
});

(async function init() {
  await loadCatalogData();
  applySettings();
  renderFilterBar();
  renderCatalog();
  updateBagUI();
})();
