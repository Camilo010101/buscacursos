# BuscaCursos

Catálogo de cursos, charlas, concursos, hackathons y fondos para universitarios en Chile.

- `public/` es el sitio (HTML, CSS y JS sin dependencias). Lee `public/datos/catalogo.json`.
- `recolector/recolectar.mjs` visita las fuentes, descarta lo vencido y reescribe el catálogo.
  Se ejecuta con `node recolector/recolectar.mjs` (Node 20 o superior, sin instalar nada).
- `recolector/fuentes.mjs` tiene una función por fuente. Para sumar una, se escribe la función
  y se agrega a la lista `FUENTES` al final del archivo.
- `recolector/manuales.json` admite fichas agregadas a mano, con el mismo formato.
- `.github/workflows/actualizar.yml` ejecuta el recolector cada día y publica en GitHub Pages
  cuando el proyecto esté en un repositorio de GitHub con Pages activado (origen: GitHub Actions).

Si una fuente falla un día, se conservan sus fichas anteriores que sigan vigentes.

No se usa la agenda de la UC: su servicio de datos exige una clave propia del sitio.

## Antes de subir cambios

GitHub guarda el catálogo nuevo cada día, así que el repositorio remoto casi siempre va un paso adelante.
Antes de editar: `git pull`. Antes de confirmar: `git checkout -- public/datos/catalogo.json`, para no
subir el catálogo generado en local (el de GitHub manda).
