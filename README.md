# Miev Floristería

Sitio web y panel administrativo de **Miev Floristería**, publicado con GitHub Pages.

## Estructura
- `index.html`, `styles.css`, `app.js`: tienda pública con catálogo filtrable, vista de detalle con dedicatoria, lista de pedido y generador de encargo personalizado.
- `admin.html`, `admin.css`, `admin.js`: panel administrativo para subir fotos, actualizar precios, marcar agotados, agregar/eliminar ramos y configurar datos de contacto.
- `data/catalogo.json`: fuente única de productos y configuración del negocio.
- `assets/`: fotos optimizadas de los arreglos.

## Cómo editar precios, fotos y ramos desde `admin.html`
1. **Opción recomendada (Google Sheets + Google Drive, sin tocar GitHub):**
   - Abre tu hoja **Menú Miev Floristería** → **Extensiones → Apps Script**.
   - Pega el contenido de `google-apps-script/Code.gs`, cambia `ADMIN_PASSWORD` por tu clave privada e impleméntalo como **Aplicación web** (*Ejecutar como: Yo*, *Acceso: Cualquier usuario*).
   - Pega la URL `/exec` y tu clave en `admin.html` → pestaña **Publicar y conexión**.
   - Cada cambio se guarda directo en tu hoja y las fotos nuevas se suben a tu carpeta **Fotos Miev**.
2. **Opción alternativa (GitHub Pages directo):**
   - En `admin.html` → **Publicar y conexión**, pega un token personal *fine-grained* de GitHub con permiso `Contents: Read and write` solo sobre este repositorio (se guarda únicamente en tu navegador).
   - Presiona **Publicar cambios** para actualizar `data/catalogo.json` y `assets/`.
