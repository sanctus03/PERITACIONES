// =============================================================================
// SERVICE WORKER (PLANTILLA)
// -----------------------------------------------------------------------------
// Un "service worker" es un pequeño programa que el navegador instala junto a
// la web app y que se coloca entre la app y internet. Lo usamos para guardar
// una copia de todos los archivos de la app en el iPhone, de modo que:
//   - La app abre al instante, aunque la conexión sea lenta.
//   - La app funciona SIN CONEXIÓN una vez que se ha abierto una vez.
//
// Este archivo es una PLANTILLA: al publicar, el script preparar-web-app.mjs
// sustituye __VERSION__ y la lista vacía marcada con __ARCHIVOS__ por los
// valores reales y lo guarda como sw.js junto al resto de la app.
//
// Nota: el service worker solo guarda los ARCHIVOS de la app (código, iconos,
// fuentes). Tus datos (talleres y coches) se guardan aparte, en el
// almacenamiento del navegador, y este archivo no los toca.
// =============================================================================

// Versión de la app publicada (cambia cada vez que cambia algún archivo).
const VERSION = '__VERSION__';
// Prefijo común de los nombres de las copias (cachés) de esta app.
const PREFIJO = 'coches-para-cerrar-';
// Nombre de la copia de esta versión.
const CACHE_ACTUAL = PREFIJO + VERSION;
// Lista de archivos de la app que se guardan nada más instalar (rutas relativas a este archivo).
const ARCHIVOS = /* __ARCHIVOS__ */ [];
// Segundos que esperamos a internet al abrir la app antes de usar la copia guardada.
const ESPERA_RED_SEGUNDOS = 3;

// Dirección de la página principal de la app (la carpeta donde está este archivo).
const URL_INICIO = new URL('./', self.location.href).href;
// Dirección del archivo index.html (la "carcasa" de la app que carga todo lo demás).
const URL_INDEX = new URL('index.html', self.location.href).href;

// -----------------------------------------------------------------------------
// 1. INSTALACIÓN: se ejecuta la primera vez y cada vez que hay una versión nueva.
// -----------------------------------------------------------------------------
self.addEventListener('install', (evento) => {
  // waitUntil hace que el navegador espere a que terminemos antes de dar la instalación por buena.
  evento.waitUntil(
    // Abrimos (o creamos) la copia de esta versión.
    caches
      .open(CACHE_ACTUAL)
      // Descargamos y guardamos todos los archivos de la lista.
      .then((cache) => cache.addAll(ARCHIVOS))
      // Activamos la versión nueva sin esperar a que se cierre la app.
      .then(() => self.skipWaiting()),
  );
});

// -----------------------------------------------------------------------------
// 2. ACTIVACIÓN: limpiamos copias antiguas que ya no hacen falta.
// -----------------------------------------------------------------------------
self.addEventListener('activate', (evento) => {
  // Esperamos a terminar la limpieza.
  evento.waitUntil(
    (async () => {
      // Nombres de todas las copias guardadas por esta app.
      const nombres = (await caches.keys()).filter((nombre) => nombre.startsWith(PREFIJO));
      // Copias de otras versiones (todas menos la actual).
      const antiguas = nombres.filter((nombre) => nombre !== CACHE_ACTUAL);
      // Conservamos la última versión anterior: si la app sigue abierta con el código viejo,
      // aún puede necesitar alguno de sus archivos. Borramos el resto.
      await Promise.all(antiguas.slice(0, -1).map((nombre) => caches.delete(nombre)));
      // Tomamos el control de las pantallas abiertas sin necesidad de recargar.
      await self.clients.claim();
    })(),
  );
});

// -----------------------------------------------------------------------------
// 3. PETICIONES: decidimos si cada archivo sale de internet o de la copia guardada.
// -----------------------------------------------------------------------------
self.addEventListener('fetch', (evento) => {
  // La petición que hace la app.
  const peticion = evento.request;
  // Solo nos ocupamos de las lecturas (GET); el resto pasa directamente a internet.
  if (peticion.method !== 'GET') return;
  // Dirección pedida.
  const url = new URL(peticion.url);
  // Solo gestionamos archivos de nuestra propia web y dentro de la carpeta de la app.
  if (url.origin !== self.location.origin || !url.href.startsWith(URL_INICIO)) return;

  // Si se está abriendo una pantalla de la app (navegación)...
  if (peticion.mode === 'navigate') {
    // ...respondemos siempre con index.html: la propia app decide qué pantalla mostrar.
    evento.respondWith(abrirApp());
    // Terminamos aquí.
    return;
  }
  // Para el resto de archivos (código, iconos, fuentes): primero la copia guardada.
  evento.respondWith(primeroCopia(peticion));
});

// Abre la app: intenta traer index.html de internet (por si hay versión nueva) y,
// si no hay conexión o tarda demasiado, usa la copia guardada.
async function abrirApp() {
  // Pedimos index.html a internet (sin usar la caché HTTP del navegador).
  const desdeRed = fetch(URL_INDEX, { cache: 'no-store' })
    // Si llega bien, guardamos una copia para la próxima vez y la devolvemos.
    .then(async (respuesta) => {
      // Solo guardamos respuestas correctas.
      if (respuesta.ok) {
        // Abrimos la copia de esta versión.
        const cache = await caches.open(CACHE_ACTUAL);
        // Guardamos un duplicado (una respuesta solo se puede leer una vez).
        await cache.put(URL_INDEX, respuesta.clone());
      }
      // Devolvemos la respuesta de internet.
      return respuesta;
    });
  // Temporizador: pasado el tiempo de espera, respondemos con la copia guardada si existe.
  const desdeCopia = new Promise((resolver) => {
    // Esperamos los segundos indicados.
    setTimeout(async () => resolver(await caches.match(URL_INDEX)), ESPERA_RED_SEGUNDOS * 1000);
  });
  // Intentamos primero con internet, con un tiempo límite.
  try {
    // Gana el primero que responda: internet o el temporizador con la copia.
    const respuesta = await Promise.race([desdeRed, desdeCopia]);
    // Si hay respuesta, la usamos.
    if (respuesta) return respuesta;
    // Si el temporizador no encontró copia, seguimos esperando a internet.
    return await desdeRed;
  } catch {
    // Sin conexión: usamos la copia guardada de index.html.
    const copia = await caches.match(URL_INDEX);
    // Si existe, la devolvemos; si no, un mensaje de error sencillo.
    return copia ?? new Response('Sin conexión. Abre la app con internet al menos una vez.', { status: 503 });
  }
}

// Devuelve un archivo desde la copia guardada; si no está, lo descarga y lo guarda.
async function primeroCopia(peticion) {
  // Buscamos el archivo en todas las copias de la app.
  const copia = await caches.match(peticion);
  // Si lo tenemos guardado, lo devolvemos al instante.
  if (copia) return copia;
  // Si no, lo pedimos a internet.
  const respuesta = await fetch(peticion);
  // Si ha llegado bien, guardamos un duplicado para la próxima vez.
  if (respuesta.ok) {
    // Abrimos la copia de esta versión.
    const cache = await caches.open(CACHE_ACTUAL);
    // Guardamos el duplicado.
    await cache.put(peticion, respuesta.clone());
  }
  // Devolvemos la respuesta de internet.
  return respuesta;
}
