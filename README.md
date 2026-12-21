# Miev Floristería

Sitio web y panel administrativo de **Miev Floristería**, publicado con GitHub Pages.

## Estructura
- `index.html`, `styles.css`, `app.js`: tienda pública con catálogo filtrable, vista de detalle con dedicatoria, lista de pedido y generador de encargo personalizado.
- `admin.html`, `admin.css`, `admin.js`: panel administrativo para subir fotos, actualizar precios, marcar agotados, agregar/eliminar ramos y configurar datos de contacto.
- `data/catalogo.json`: fuente única de productos y configuración del negocio.
- `assets/`: fotos optimizadas de los arreglos.

## Cómo publicar cambios desde el panel administrativo
1. Abre `admin.html` en tu navegador (o usa el enlace **Administrar** en el pie de página).
2. En la pestaña **Publicar y conexión**, pega un token personal *fine-grained* de GitHub con permiso `Contents: Read and write` **solo** sobre este repositorio. El token se guarda únicamente en tu navegador (`localStorage`), nunca en el código público.
3. Edita precios, sube fotos o agrega nuevos ramos y presiona **Publicar cambios**. En ~30 a 60 segundos los verán todos los clientes en la tienda pública.
