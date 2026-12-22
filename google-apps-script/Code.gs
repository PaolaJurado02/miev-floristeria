/**
 * Miev Floristería — Conector gratuito Google Sheets + Google Drive
 *
 * Qué hace este script:
 * - Permite que tu tienda pública lea en vivo precios, ramos y estado (Disponible/Agotado)
 *   directamente desde tu hoja "Menú Miev Floristería".
 * - Permite que admin.html (usando TU clave privada) modifique precios, agregue/elimine ramos
 *   y suba fotos nuevas directamente a tu carpeta "Fotos Miev" en Google Drive.
 *
 * Instalación rápida (una sola vez):
 * 1. Abre tu hoja "Menú Miev Floristería".
 * 2. Menú Extensiones -> Apps Script.
 * 3. Borra el código de ejemplo, pega TODO este archivo y guarda.
 * 4. Cambia la clave en ADMIN_PASSWORD (abajo) por una contraseña que solo tú sepas.
 * 5. Botón "Implementar" -> "Nueva implementación":
 *    - Tipo: Aplicación web
 *    - Ejecutar como: Yo
 *    - Quién tiene acceso: Cualquier usuario
 * 6. Copia la URL que termina en /exec y pégala en admin.html (o mándasela al asistente).
 */

const ADMIN_PASSWORD = "CAMBIA_ESTA_CLAVE";
const FOTOS_FOLDER_ID = "1oM8O3lWJ2V48pCgH03znkIbEye4VVCZO";
const CONFIG_SHEET_NAME = "Config";

const EXPECTED_HEADERS = [
  "nombre",
  "descripcion",
  "categoria",
  "precio",
  "foto",
  "id",
  "disponible",
  "envoltura",
  "flores",
  "foto_url"
];

function jsonOutput(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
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

function getCatalogSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheets()[0];
  ensureHeaders(sheet);
  return sheet;
}

function ensureHeaders(sheet) {
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const current = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map((v) => String(v || "").trim().toLowerCase());
  if (current.length === 1 && current[0] === "") {
    sheet.getRange(1, 1, 1, EXPECTED_HEADERS.length).setValues([EXPECTED_HEADERS]);
    return;
  }
  EXPECTED_HEADERS.forEach((h) => {
    if (current.indexOf(h) === -1) {
      current.push(h);
      sheet.getRange(1, current.length).setValue(h);
    }
  });
}

function getHeaderMap(sheet) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const map = {};
  headers.forEach((h, i) => {
    const key = String(h || "").trim().toLowerCase();
    if (key) map[key] = i;
  });
  return map;
}

function getConfigSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(CONFIG_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG_SHEET_NAME);
    sheet.getRange(1, 1, 1, 2).setValues([["clave", "valor"]]);
    sheet.getRange(2, 1, 6, 2).setValues([
      ["brandName", "Miev Floristería"],
      ["whatsapp", ""],
      ["instagram", ""],
      ["city", ""],
      ["currency", "MXN"],
      ["availabilityNote", "Pedidos bajo cotización y disponibilidad de temporada"]
    ]);
  }
  return sheet;
}

function readSettings() {
  const defaults = {
    brandName: "Miev Floristería",
    whatsapp: "",
    instagram: "",
    city: "",
    currency: "MXN",
    availabilityNote: "Pedidos bajo cotización y disponibilidad de temporada"
  };
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) return defaults;

  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  rows.forEach((row) => {
    const k = String(row[0] || "").trim();
    if (k && Object.prototype.hasOwnProperty.call(defaults, k)) {
      defaults[k] = String(row[1] == null ? "" : row[1]).trim();
    }
  });
  return defaults;
}

function saveSettings(newSettings) {
  const sheet = getConfigSheet();
  const keys = ["brandName", "whatsapp", "instagram", "city", "currency", "availabilityNote"];
  const current = readSettings();
  const merged = Object.assign({}, current);
  keys.forEach((k) => {
    if (newSettings && Object.prototype.hasOwnProperty.call(newSettings, k)) {
      merged[k] = String(newSettings[k] == null ? "" : newSettings[k]).trim();
    }
  });
  sheet.clearContents();
  sheet.getRange(1, 1, 1, 2).setValues([["clave", "valor"]]);
  sheet.getRange(2, 1, keys.length, 2).setValues(keys.map((k) => [k, merged[k]]));
  return merged;
}

function readProducts() {
  const sheet = getCatalogSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const map = getHeaderMap(sheet);
  const rows = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
  const products = [];

  rows.forEach((row, idx) => {
    const name = String(row[map.nombre] || "").trim();
    if (!name) return;

    const rawPrice = row[map.precio];
    const parsedPrice = rawPrice === "" || rawPrice == null ? null : Number(String(rawPrice).replace(/[^0-9.]/g, ""));
    const rawAvail = String(row[map.disponible] == null ? "SI" : row[map.disponible]).trim().toUpperCase();
    const available = !(rawAvail === "NO" || rawAvail === "FALSE" || rawAvail === "AGOTADO" || rawAvail === "0");

    const rowId = String(row[map.id] || "").trim() || `${slugify(name)}-${idx + 2}`;
    const foto = String(row[map.foto] || "").trim();
    const fotoUrl = String(row[map.foto_url] || "").trim();

    products.push({
      id: rowId,
      rowNumber: idx + 2,
      name: name,
      description: String(row[map.descripcion] || "").trim(),
      category: String(row[map.categoria] || "Ramos").trim() || "Ramos",
      price: Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : null,
      available: available,
      foto: foto,
      image: fotoUrl || foto,
      alt: `${name} de Miev Floristería`,
      wrap: String(row[map.envoltura] || "").trim(),
      flowers: String(row[map.flores] || "").trim()
    });
  });

  return products;
}

function uploadPhotoToDrive(name, dataUrl) {
  const folder = DriveApp.getFolderById(FOTOS_FOLDER_ID);
  const parts = String(dataUrl || "").split(",");
  if (parts.length < 2) throw new Error("Imagen inválida");
  const mimeMatch = parts[0].match(/data:([^;]+);base64/);
  const mimeType = mimeMatch ? mimeMatch[1] : "image/jpeg";
  const ext = mimeType.indexOf("png") !== -1 ? "png" : "jpg";
  const fileName = `${slugify(name)}-${Date.now().toString(36)}.${ext}`;
  const blob = Utilities.newBlob(Utilities.base64Decode(parts[1]), mimeType, fileName);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  const url = `https://drive.google.com/thumbnail?id=${file.getId()}&sz=w1000`;
  return { fileName, url, fileId: file.getId() };
}

function findRowById(sheet, targetId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  const map = getHeaderMap(sheet);
  const rows = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
  for (let i = 0; i < rows.length; i++) {
    const name = String(rows[i][map.nombre] || "").trim();
    const id = String(rows[i][map.id] || "").trim() || `${slugify(name)}-${i + 2}`;
    if (id === targetId) return i + 2;
  }
  return -1;
}

function doGet() {
  try {
    return jsonOutput({
      ok: true,
      settings: readSettings(),
      products: readProducts(),
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    return jsonOutput({ ok: false, error: err.message });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e.postData && e.postData.contents) || "{}");
    const action = String(body.action || "");
    const password = String(body.password || "");

    if (!password || password !== ADMIN_PASSWORD || ADMIN_PASSWORD === "CAMBIA_ESTA_CLAVE") {
      return jsonOutput({
        ok: false,
        error: ADMIN_PASSWORD === "CAMBIA_ESTA_CLAVE"
          ? "Cambia ADMIN_PASSWORD en el script antes de usar el panel."
          : "Clave incorrecta."
      });
    }

    if (action === "verify") {
      return jsonOutput({ ok: true, settings: readSettings(), products: readProducts() });
    }

    const sheet = getCatalogSheet();
    const map = getHeaderMap(sheet);
    const colCount = sheet.getLastColumn();

    if (action === "save_product") {
      const p = body.product || {};
      const name = String(p.name || "").trim();
      if (!name) throw new Error("Falta el nombre del ramo.");

      let foto = String(p.foto || "").trim();
      let fotoUrl = String(p.fotoUrl || "").trim();

      if (body.photoDataUrl && String(body.photoDataUrl).startsWith("data:image/")) {
        const uploaded = uploadPhotoToDrive(name, body.photoDataUrl);
        foto = uploaded.fileName;
        fotoUrl = uploaded.url;
      }

      const rowIndex = p.id ? findRowById(sheet, String(p.id)) : -1;
      const newId = rowIndex > 0 ? String(p.id) : (String(p.id || "").trim() || `${slugify(name)}-${Date.now().toString(36).slice(-4)}`);
      const rowValues = rowIndex > 0
        ? sheet.getRange(rowIndex, 1, 1, colCount).getValues()[0]
        : new Array(colCount).fill("");

      rowValues[map.nombre] = name;
      rowValues[map.descripcion] = String(p.description || "").trim();
      rowValues[map.categoria] = String(p.category || "Ramos").trim() || "Ramos";
      rowValues[map.precio] = p.price == null || p.price === "" ? "" : Number(p.price);
      if (foto) rowValues[map.foto] = foto;
      rowValues[map.id] = newId;
      rowValues[map.disponible] = p.available === false ? "NO" : "SI";
      rowValues[map.envoltura] = String(p.wrap || "").trim();
      rowValues[map.flores] = String(p.flowers || "").trim();
      if (fotoUrl) rowValues[map.foto_url] = fotoUrl;

      if (rowIndex > 0) {
        sheet.getRange(rowIndex, 1, 1, colCount).setValues([rowValues]);
      } else {
        sheet.appendRow(rowValues);
      }

      return jsonOutput({ ok: true, id: newId, settings: readSettings(), products: readProducts() });
    }

    if (action === "update_price") {
      const rowIndex = findRowById(sheet, String(body.id || ""));
      if (rowIndex < 0) throw new Error("No se encontró el ramo en la hoja.");
      const val = body.price == null || body.price === "" ? "" : Number(body.price);
      sheet.getRange(rowIndex, map.precio + 1).setValue(val);
      return jsonOutput({ ok: true, settings: readSettings(), products: readProducts() });
    }

    if (action === "toggle_available") {
      const rowIndex = findRowById(sheet, String(body.id || ""));
      if (rowIndex < 0) throw new Error("No se encontró el ramo en la hoja.");
      sheet.getRange(rowIndex, map.disponible + 1).setValue(body.available ? "SI" : "NO");
      return jsonOutput({ ok: true, settings: readSettings(), products: readProducts() });
    }

    if (action === "delete_product") {
      const rowIndex = findRowById(sheet, String(body.id || ""));
      if (rowIndex < 0) throw new Error("No se encontró el ramo en la hoja.");
      sheet.deleteRow(rowIndex);
      return jsonOutput({ ok: true, settings: readSettings(), products: readProducts() });
    }

    if (action === "save_settings") {
      const saved = saveSettings(body.settings || {});
      return jsonOutput({ ok: true, settings: saved, products: readProducts() });
    }

    return jsonOutput({ ok: false, error: `Acción no soportada: ${action}` });
  } catch (err) {
    return jsonOutput({ ok: false, error: err.message });
  }
}
