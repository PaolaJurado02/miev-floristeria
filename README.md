# Miev Floristería

Sitio web y panel administrativo de **Miev Floristería**, publicado con GitHub Pages y conectado a **Google Sheets** (`Menú Miev Floristería`) y **Google Drive** (`Fotos Miev`).

## Estructura
- `index.html`, `styles.css`, `app.js`: tienda pública con catálogo en vivo, filtros, vista de detalle con dedicatoria, lista de pedido con envío por WhatsApp (con aviso para vaciar pedido) y generador de encargo personalizado.
- `admin.html`, `admin.css`, `admin.js`: panel administrativo conectado exclusivamente a Google Sheets + Google Drive.
- `google-apps-script/Code.gs`: conector Web App que actualiza la hoja y sube fotos nuevas a la carpeta **Fotos Miev**.
- `data/catalogo.json`: respaldo inicial del catálogo y URL pública del conector de Google Apps Script.
- `assets/`: fotos optimizadas de los arreglos originales.
