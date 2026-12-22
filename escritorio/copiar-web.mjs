// =============================================================================
// COPIAR LA WEB EXPORTADA AL PROGRAMA DE ESCRITORIO
// -----------------------------------------------------------------------------
// Se ejecuta DESPUÉS de "npm run web:exportar". Hace dos cosas:
//   1. Copia dist/ a escritorio/web/ (lo que irá DENTRO del .exe).
//   2. Pone en escritorio/package.json la misma versión que hay en app.json,
//      que es la que llevan los nombres de los instaladores.
// =============================================================================

// Leer, escribir, copiar y borrar archivos.
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
// Rutas de carpetas.
import { dirname, join } from 'node:path';
// Dirección de este script → ruta normal.
import { fileURLToPath } from 'node:url';

// Carpeta escritorio/.
const ESCRITORIO = dirname(fileURLToPath(import.meta.url));
// Raíz del proyecto.
const RAIZ = join(ESCRITORIO, '..');
// Web exportada (origen) y copia para el programa (destino).
const ORIGEN = join(RAIZ, 'dist');
const DESTINO = join(ESCRITORIO, 'web');

// Sin web exportada no hay nada que copiar.
if (!existsSync(join(ORIGEN, 'index.html'))) throw new Error('No encuentro dist/index.html. Ejecuta antes: npm run web:exportar');
// El programa (main.js) sirve la app en la carpeta /PERITACIONES: si se ha exportado para otra, saldría en blanco.
if (!readFileSync(join(ORIGEN, 'index.html'), 'utf8').includes('"/PERITACIONES/_expo/')) {
  throw new Error('La web de dist/ no está exportada para /PERITACIONES (¿está definida la variable CARPETA_WEB?)');
}

// Sin la lista de archivos (version-web.json) el programa no podría actualizarse solo.
if (!existsSync(join(ORIGEN, 'version-web.json'))) throw new Error('No encuentro dist/version-web.json. Ejecuta antes: npm run web:exportar');

// Borramos la copia anterior (para no arrastrar archivos viejos) y copiamos la nueva.
rmSync(DESTINO, { recursive: true, force: true });
cpSync(ORIGEN, DESTINO, { recursive: true });
// El service worker es solo para la web publicada: en el escritorio los archivos ya están dentro.
rmSync(join(DESTINO, 'sw.js'), { force: true });

// Versión de la app.
const { version } = JSON.parse(readFileSync(join(RAIZ, 'app.json'), 'utf8')).expo;
// La apuntamos en package.json y package-lock.json del escritorio.
for (const nombre of ['package.json', 'package-lock.json']) {
  const ruta = join(ESCRITORIO, nombre);
  if (!existsSync(ruta)) continue;
  const datos = JSON.parse(readFileSync(ruta, 'utf8'));
  if (datos.version === version) continue; // Ya está al día.
  datos.version = version;
  if (datos.packages?.['']) datos.packages[''].version = version; // Segunda copia dentro del "lock".
  writeFileSync(ruta, `${JSON.stringify(datos, null, 2)}\n`);
}

console.log(`Web copiada en escritorio/web (versión ${version}).`);
