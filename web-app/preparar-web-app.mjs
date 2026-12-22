// =============================================================================
// PREPARAR LA WEB APP PARA PUBLICARLA
// -----------------------------------------------------------------------------
// Se ejecuta DESPUÉS de "expo export -p web", que deja la app web en la carpeta
// dist/. Este script añade lo que hace falta para que la web se comporte como
// una app al añadirla a la pantalla de inicio del iPhone (o de Android):
//
//   1. Copia los iconos de la app (los que se ven en la pantalla de inicio).
//   2. Crea el "manifiesto": nombre, colores e iconos de la web app.
//   3. Añade a index.html las etiquetas que el iPhone necesita para abrir la
//      app a pantalla completa, con su icono y su nombre, y la POLÍTICA DE
//      SEGURIDAD DE CONTENIDOS (CSP): una lista de lo único que la página puede
//      cargar y ejecutar. Cualquier otra cosa (código inyectado, scripts de
//      otras webs, envíos de datos a otros servidores) la bloquea el navegador.
//   4. Crea el "service worker" (sw.js) que guarda una copia de la app en el
//      móvil para que abra rápido y funcione sin conexión.
//   5. Crea 404.html, una copia de index.html que GitHub Pages muestra cuando
//      se abre directamente una dirección interna (por ejemplo /resumen).
//   6. Crea .nojekyll para que GitHub Pages publique los archivos tal cual.
//   7. Crea version-web.json: la lista de archivos publicados con sus huellas,
//      que el programa de Windows (escritorio/) usa para actualizarse solo.
//
// Uso:   node web-app/preparar-web-app.mjs [carpeta]   (por defecto: dist)
// =============================================================================

// createHash calcula una "huella" (hash) del contenido para saber si ha cambiado.
import { createHash } from 'node:crypto';
// Funciones para leer, escribir y copiar archivos.
import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
// Funciones para trabajar con rutas de carpetas.
import { dirname, join, relative, sep } from 'node:path';
// Convierte la dirección de este script en una ruta de carpeta normal.
import { fileURLToPath } from 'node:url';

// Carpeta donde está este script (web-app/).
const CARPETA_SCRIPT = dirname(fileURLToPath(import.meta.url));
// Carpeta raíz del proyecto (la que contiene app.json).
const RAIZ = join(CARPETA_SCRIPT, '..');
// Carpeta con la app web exportada (la que se pasa al script o dist/ por defecto).
const DIST = join(RAIZ, process.argv[2] ?? 'dist');

// Si no existe la app exportada, avisamos y paramos.
if (!existsSync(join(DIST, 'index.html'))) {
  // Mensaje de error.
  console.error(`No encuentro ${join(DIST, 'index.html')}. Ejecuta antes: npx expo export -p web`);
  // Salimos con código de error.
  process.exit(1);
}

// -----------------------------------------------------------------------------
// Configuración leída de app.json (así no se repite en dos sitios)
// -----------------------------------------------------------------------------
// Leemos la configuración de Expo.
const { expo } = JSON.parse(readFileSync(join(RAIZ, 'app.json'), 'utf8'));
// Configuración web (nombre, colores...).
const web = expo.web ?? {};
// Carpeta de la web donde se publica la app, sin barra final (por ejemplo "/PERITACIONES"): la que pasa
// el flujo de GitHub en CARPETA_WEB (el nombre del repositorio) o, si no, la de app.json (igual que app.config.js).
const BASE = (process.env.CARPETA_WEB || expo.experiments?.baseUrl || '').replace(/\/$/, '');

// -----------------------------------------------------------------------------
// Política de seguridad de contenidos (CSP)
// -----------------------------------------------------------------------------
// Cada línea dice de dónde puede venir cada tipo de cosa. 'self' = solo de esta
// misma web. GitHub Pages no deja enviar cabeceras propias, así que la política
// va en una etiqueta <meta> (por eso "frame-ancestors" se sustituye por el
// código anti-marcos de iniciar-web-app.js).
export const CSP = [
  "default-src 'self'", // Por defecto, solo cosas de esta web.
  "script-src 'self'", // Código: solo archivos de esta web (nada escrito dentro de la página ni de otras webs).
  "style-src 'self' 'unsafe-inline'", // Estilos: React Native Web los crea al vuelo (los estilos no ejecutan código).
  "img-src 'self' data: blob:", // Imágenes: de esta web o creadas en el propio móvil.
  "font-src 'self' data:", // Tipos de letra e iconos.
  // Conexiones: con esta web y con Supabase (sincronización por internet, solo si se entra en una cuenta).
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  "worker-src 'self'", // Service worker: solo el nuestro.
  "manifest-src 'self'", // Manifiesto de la web app.
  "frame-src 'none'", // Marcos: ninguno.
  "object-src 'none'", // Nada de plugins antiguos (Flash, etc.).
  "base-uri 'self'", // Nadie puede cambiar la dirección base de la página.
  "form-action 'none'", // Ningún formulario puede enviar datos a otra web.
  'upgrade-insecure-requests', // Todo por https.
  // Tipos de confianza (1.7.5): nada de HTML ni código escrito como texto (innerHTML, document.write, eval...);
  // solo se carga código de esta web, a través de la política "default" de iniciar-web-app.js.
  "require-trusted-types-for 'script'",
  'trusted-types default', // Solo puede existir esa política (nadie puede crear otra más permisiva).
].join('; ');
// Nombre completo de la app.
const NOMBRE = web.name ?? expo.name;
// Nombre corto (el que aparece bajo el icono en la pantalla de inicio).
const NOMBRE_CORTO = web.shortName ?? NOMBRE;
// Color principal (barra del navegador en Android).
const COLOR_TEMA = web.themeColor ?? '#0E7C66';
// Color de fondo de la app mientras carga.
const COLOR_FONDO = web.backgroundColor ?? '#FFFFFF';

// -----------------------------------------------------------------------------
// 1. Iconos
// -----------------------------------------------------------------------------
// Copiamos la carpeta web-app/iconos a dist/iconos.
cpSync(join(CARPETA_SCRIPT, 'iconos'), join(DIST, 'iconos'), { recursive: true });

// -----------------------------------------------------------------------------
// 2. Manifiesto de la web app
// -----------------------------------------------------------------------------
// Las rutas son relativas al propio manifiesto, así funcionan en cualquier carpeta.
const manifiesto = {
  id: './', // Identificador de la app (su carpeta).
  name: NOMBRE, // Nombre completo.
  short_name: NOMBRE_CORTO, // Nombre corto bajo el icono.
  description: web.description ?? '', // Descripción.
  lang: web.lang ?? 'es', // Idioma.
  start_url: './', // Pantalla con la que se abre la app.
  scope: './', // Direcciones que forman parte de la app.
  display: 'standalone', // A pantalla completa, sin barras del navegador.
  orientation: 'portrait', // En vertical.
  background_color: COLOR_FONDO, // Fondo mientras carga.
  theme_color: COLOR_TEMA, // Color del tema.
  icons: [
    { src: 'iconos/icono-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }, // Icono pequeño.
    { src: 'iconos/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }, // Icono grande.
    { src: 'iconos/icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }, // Icono recortable (Android).
  ],
};
// Guardamos el manifiesto en dist/manifest.webmanifest.
writeFileSync(join(DIST, 'manifest.webmanifest'), JSON.stringify(manifiesto, null, 2));

// -----------------------------------------------------------------------------
// 3. Etiquetas para el iPhone en index.html
// -----------------------------------------------------------------------------
// Leemos el index.html que generó Expo.
let html = readFileSync(join(DIST, 'index.html'), 'utf8');
// Sustituimos la etiqueta "viewport":
//   - Sin "maximum-scale": se puede ampliar la página con dos dedos (quien ve poco lo necesita; WCAG 1.4.4).
//     El iPhone ampliaba solo al tocar un campo con letra de menos de 16 px; desde la 1.7.5 los campos tienen 16.
//   - viewport-fit=cover usa toda la pantalla (incluida la zona de la barra inferior del iPhone).
html = html.replace(
  /<meta name="viewport"[^>]*>/, // Etiqueta original.
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />', // Nueva.
);
// La política de seguridad debe ir lo primero (antes de cargar nada), justo después de <meta charset>.
html = html.replace(
  /<meta charset="utf-8"\s*\/?>/i, // Etiqueta del juego de caracteres.
  (charset) =>
    `${charset}\n<meta http-equiv="Content-Security-Policy" content="${CSP}" />\n<meta name="referrer" content="no-referrer" />`, // + CSP y sin "referer".
);
// Si no se ha podido añadir la política (por ejemplo, porque Expo cambió index.html), paramos la publicación:
// es mejor no publicar que publicar sin protección.
if (!html.includes('Content-Security-Policy')) throw new Error('No se ha podido añadir la política de seguridad (CSP) a index.html');
// Etiquetas que se añaden al final de <head>.
const etiquetas = [
  `<link rel="manifest" href="${BASE}/manifest.webmanifest" />`, // Enlace al manifiesto.
  `<link rel="apple-touch-icon" href="${BASE}/iconos/apple-touch-icon.png" />`, // Icono para el iPhone.
  '<meta name="apple-mobile-web-app-capable" content="yes" />', // Abrir a pantalla completa en iPhone.
  '<meta name="mobile-web-app-capable" content="yes" />', // Lo mismo para otros navegadores.
  '<meta name="apple-mobile-web-app-status-bar-style" content="default" />', // Barra de estado blanca con letras oscuras.
  `<meta name="apple-mobile-web-app-title" content="${NOMBRE_CORTO}" />`, // Nombre bajo el icono.
  // Fondo de la app y sin "rebote" al deslizar más allá del borde.
  `<style id="web-app">html, body { background-color: ${COLOR_FONDO}; overscroll-behavior: none; -webkit-tap-highlight-color: transparent; }</style>`,
  // Pequeño programa (en un archivo aparte, por la CSP) que impide meter la app en un marco,
  // instala el service worker y pide al navegador que no borre los datos.
  `<script src="${BASE}/iniciar-web-app.js"></script>`,
].join('\n');
// Copiamos ese programa a la web publicada.
cpSync(join(CARPETA_SCRIPT, 'iniciar-web-app.js'), join(DIST, 'iniciar-web-app.js'));
// Insertamos las etiquetas justo antes de cerrar <head>.
html = html.replace('</head>', `${etiquetas}\n</head>`);
// Guardamos el index.html modificado.
writeFileSync(join(DIST, 'index.html'), html);

// -----------------------------------------------------------------------------
// 5 y 6. 404.html y .nojekyll (antes del service worker, que no los necesita)
// -----------------------------------------------------------------------------
// 404.html: GitHub Pages lo muestra para direcciones que no existen como archivo;
// al ser una copia de index.html, la app arranca y muestra la pantalla correcta.
writeFileSync(join(DIST, '404.html'), html);
// .nojekyll: evita que GitHub Pages ignore las carpetas que empiezan por "_" (como _expo).
writeFileSync(join(DIST, '.nojekyll'), '');

// -----------------------------------------------------------------------------
// 4. Service worker
// -----------------------------------------------------------------------------
// Devuelve todos los archivos de una carpeta (y sus subcarpetas) como rutas relativas con "/".
function listarArchivos(carpeta) {
  // Recorremos los elementos de la carpeta.
  return readdirSync(carpeta).flatMap((nombre) => {
    // Ruta completa del elemento.
    const ruta = join(carpeta, nombre);
    // Si es una carpeta, entramos en ella; si es un archivo, devolvemos su ruta relativa.
    return statSync(ruta).isDirectory() ? listarArchivos(ruta) : [relative(DIST, ruta).split(sep).join('/')];
  });
}
// Archivos que NO se guardan en el móvil: el propio service worker y archivos auxiliares.
const EXCLUIDOS = new Set(['sw.js', '404.html', 'metadata.json', '.nojekyll', 'version-web.json']);
// Lista ordenada de archivos de la app que sí se guardan.
const archivos = listarArchivos(DIST)
  .filter((ruta) => !EXCLUIDOS.has(ruta)) // Quitamos los excluidos.
  .sort(); // Orden alfabético para que el resultado sea siempre igual.
// Calculamos una huella de todos los archivos: si cambia cualquier cosa, cambia la versión.
const huella = createHash('sha256');
// Añadimos a la huella el nombre y el contenido de cada archivo.
for (const ruta of archivos) {
  huella.update(ruta); // Nombre.
  huella.update(readFileSync(join(DIST, ruta))); // Contenido.
}
// Versión: los 12 primeros caracteres de la huella.
const version = huella.digest('hex').slice(0, 12);
// Leemos la plantilla del service worker.
const plantilla = readFileSync(join(CARPETA_SCRIPT, 'sw-plantilla.js'), 'utf8');
// Protege los pocos caracteres que romperían una dirección web (#, ? y %); el resto,
// como los corchetes de "[id]", se dejan tal cual porque así los pide el navegador.
const protegerRuta = (ruta) => ruta.replace(/[#?%]/g, (caracter) => encodeURIComponent(caracter));
// Rellenamos la versión y la lista de archivos.
const sw = plantilla
  .replace("'__VERSION__'", `'${version}'`) // Versión (con comillas, para no tocar los comentarios).
  .replace('/* __ARCHIVOS__ */ []', JSON.stringify(archivos.map(protegerRuta), null, 2)); // Archivos.
// Guardamos el service worker en dist/sw.js.
writeFileSync(join(DIST, 'sw.js'), sw);

// -----------------------------------------------------------------------------
// 7. version-web.json (actualización del programa de Windows)
// -----------------------------------------------------------------------------
// Lo lee escritorio/actualizaciones.js: si "version" cambia, descarga estos archivos y comprueba que cada
// uno tiene el tamaño y la huella indicados. No está en la lista del service worker (arriba se excluye),
// así que la web nunca guarda una copia vieja de él.
const publicados = archivos.map((ruta) => {
  // Contenido del archivo tal y como se publica.
  const contenido = readFileSync(join(DIST, ruta));
  // Su ruta, su huella completa y su tamaño.
  return { ruta, sha256: createHash('sha256').update(contenido).digest('hex'), bytes: contenido.length };
});
// "version" combina la huella del service worker y la versión de app.json: así cambia también cuando solo
// se sube el número de versión (que no aparece dentro de ningún archivo de la web).
const versionWeb = createHash('sha256').update(`${version} ${expo.version}`).digest('hex').slice(0, 12);
writeFileSync(join(DIST, 'version-web.json'), JSON.stringify({ version: versionWeb, versionApp: expo.version, archivos: publicados }, null, 2));

// Resumen de lo hecho.
console.log(`Web app preparada en ${DIST} (versión ${version}, ${archivos.length} archivos para usar sin conexión).`);
