// =============================================================================
// PERITAR DE ESCRITORIO (ELECTRON)
// -----------------------------------------------------------------------------
// Abre la app en una ventana propia de Windows. La app va DENTRO del programa
// (carpeta web/, copiada de la exportación web) y funciona sin internet. Cuando
// hay internet, se trae la última web publicada y la usa en lugar de la incluida
// (ver actualizaciones.js). Lo que se actualiza es la app, no el .exe.
//
// La app se sirve con una dirección propia y fija, app://peritar/PERITACIONES/.
// Como el origen no cambia nunca, los datos (localStorage e IndexedDB) siguen
// ahí al cerrar, reabrir o instalar una versión nueva (%APPDATA%\PERITAR).
//
// ¡¡NO CAMBIAR NUNCA el esquema "app", el nombre "peritar" (ORIGEN), ni el
// "name", "productName" o "appId" de package.json!! Los datos (coches, talleres,
// cerrados y documentos) van ligados al origen y a la carpeta %APPDATA%\PERITAR:
// cambiar cualquiera de ellos los dejaría sin ver.
// =============================================================================

// Variable propia de Node (para el revisor de estilo).
/* global __dirname */

// Piezas de Electron.
const { app, BrowserWindow, dialog, Menu, net, protocol, shell } = require('electron');
// Leer archivos y trabajar con rutas.
const { readFile } = require('node:fs/promises');
const path = require('node:path');
// Descargar y comprobar las versiones nuevas de la web.
const { buscarActualizacion, elegirWeb } = require('./actualizaciones');

// Origen fijo de la app y carpeta en la que se exportó la web (experiments.baseUrl de app.json).
const ORIGEN = 'app://peritar';
const BASE = '/PERITACIONES';
// Carpeta con los archivos de la app que van dentro del programa.
const WEB = path.join(__dirname, 'web');
// Icono de la ventana (el mismo de la web app).
const ICONO = path.join(WEB, 'iconos', 'icono-512.png');

// Web publicada de la que se actualiza (la variable de entorno es para las pruebas).
const URL_ACTUALIZACION = (process.env.PERITAR_URL_ACTUALIZACION || 'https://sanctus03.github.io/PERITACIONES').replace(/\/+$/, '');
// Cada cuánto se vuelve a mirar mientras el programa está abierto (3 horas).
const CADA_CUANTO = 3 * 60 * 60 * 1000;
// La web que se está sirviendo: { carpeta, version, versionApp }. Se decide al arrancar.
let servida = { carpeta: WEB, version: null, versionApp: null };

// Tipo de cada archivo según su extensión: si no es el correcto, el navegador no lo ejecuta o no lo muestra.
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

// El esquema "app" se declara ANTES de que Electron esté listo: así se comporta como https
// (dirección normal, contexto seguro, fetch y almacenamiento del navegador).
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

// Responde a cada petición app://peritar/... con el archivo correspondiente de web/.
async function servir(peticion) {
  const url = new URL(peticion.url);
  // Solo existe nuestra app.
  if (url.host !== 'peritar') return new Response('No encontrado', { status: 404 });
  // Ruta pedida, sin la carpeta /PERITACIONES.
  let ruta;
  try {
    ruta = decodeURIComponent(url.pathname);
  } catch {
    return new Response('Dirección no válida', { status: 400 });
  }
  if (ruta === BASE || ruta.startsWith(`${BASE}/`)) ruta = ruta.slice(BASE.length);
  // Sin service worker en el escritorio.
  if (ruta === '/sw.js') return new Response('No encontrado', { status: 404 });
  // Archivo en disco (de la web incluida o de la descargada); nunca fuera de su carpeta (protege contra "..").
  const { carpeta } = servida;
  let archivo = path.join(carpeta, ruta);
  if (archivo !== carpeta && !archivo.startsWith(carpeta + path.sep)) return new Response('Prohibido', { status: 403 });
  let contenido;
  try {
    contenido = await readFile(archivo);
  } catch {
    // Las pantallas de la app (sin extensión) se resuelven con index.html; un archivo que falta, 404.
    if (path.extname(archivo)) return new Response('No encontrado', { status: 404 });
    archivo = path.join(carpeta, 'index.html');
    contenido = await readFile(archivo);
  }
  const tipo = TIPOS[path.extname(archivo).toLowerCase()] ?? 'application/octet-stream';
  // "no-store": que nunca se quede guardada la versión anterior.
  return new Response(contenido, { headers: { 'content-type': tipo, 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' } });
}

// ¿Es una dirección de la propia app (incluidos los documentos guardados, "blob:")?
function esPropia(direccion) {
  return direccion === 'about:blank' || direccion.startsWith(`${ORIGEN}/`) || direccion.startsWith(`blob:${ORIGEN}/`);
}

// Abre fuera (navegador, correo o teléfono del sistema) los enlaces que no son de la app.
function abrirFuera(direccion) {
  // Solo estos tipos: nunca "file:" ni programas.
  if (/^(https?|mailto|tel):/i.test(direccion)) shell.openExternal(direccion).catch(() => {});
}

// Opciones de seguridad de las ventanas: la página no tiene acceso al ordenador.
const PREFERENCIAS = {
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  plugins: true, // Visor de PDF para los documentos de los coches.
  // Sin el menú "Compartir" de Windows: la copia de seguridad se descarga (diálogo "Guardar como").
  disableBlinkFeatures: 'WebShare',
};

// Reglas para TODAS las ventanas (la principal y las que se abren para ver documentos).
app.on('web-contents-created', (_evento, contenido) => {
  // Ventanas nuevas: solo las de la app (ver un documento); lo demás, fuera.
  contenido.setWindowOpenHandler(({ url }) => {
    if (!esPropia(url)) {
      abrirFuera(url);
      return { action: 'deny' };
    }
    return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, icon: ICONO, webPreferences: PREFERENCIAS } };
  });
  // Navegar dentro de una ventana: nunca a otra web.
  contenido.on('will-navigate', (evento, url) => {
    if (esPropia(url)) return;
    evento.preventDefault();
    abrirFuera(url);
  });
  // Zoom con Ctrl + / Ctrl - / Ctrl 0 (como en el navegador).
  contenido.on('before-input-event', (evento, tecla) => {
    if (tecla.type !== 'keyDown' || !tecla.control || tecla.alt) return;
    if (tecla.key === '+' || tecla.key === '=') contenido.setZoomLevel(contenido.getZoomLevel() + 0.5);
    else if (tecla.key === '-') contenido.setZoomLevel(contenido.getZoomLevel() - 0.5);
    else if (tecla.key === '0') contenido.setZoomLevel(0);
    else return;
    evento.preventDefault();
  });
  // Botón derecho: cortar, copiar y pegar (Electron no trae este menú).
  contenido.on('context-menu', (_e, datos) => {
    if (!datos.isEditable && !datos.selectionText) return;
    Menu.buildFromTemplate([
      { role: 'cut', label: 'Cortar', enabled: datos.editFlags.canCut },
      { role: 'copy', label: 'Copiar', enabled: datos.editFlags.canCopy },
      { role: 'paste', label: 'Pegar', enabled: datos.editFlags.canPaste },
      { role: 'selectAll', label: 'Seleccionar todo' },
    ]).popup();
  });
});

// La ventana principal.
let ventana = null;

// Título de la ventana: «PERITAR 2.3.0», con la versión de la web que se está viendo.
function titulo() {
  return servida.versionApp ? `PERITAR ${servida.versionApp}` : 'PERITAR';
}

// Carpeta (dentro de %APPDATA%\PERITAR) donde se guardan las versiones descargadas. Los datos NO están aquí.
function carpetaActualizaciones() {
  return path.join(app.getPath('userData'), 'web-actualizada');
}

// Versión ya anunciada en esta sesión (para no preguntar otra vez cada 3 horas) y si hay una búsqueda en marcha.
let avisada = null;
let buscando = false;

// Mira si hay una web nueva; si la hay, la descarga y pregunta si se aplica ya.
async function actualizar() {
  if (buscando) return;
  buscando = true;
  try {
    const nueva = await buscarActualizacion({
      url: URL_ACTUALIZACION,
      descargar: (direccion) => net.fetch(direccion, { cache: 'no-store', signal: AbortSignal.timeout(60000) }),
      datos: carpetaActualizaciones(),
      incluida: WEB,
      servida,
    });
    // Nada nuevo, o ya se preguntó y se contestó «Más tarde» (se aplicará al volver a abrir).
    if (!nueva || nueva.version === avisada) return;
    avisada = nueva.version;
    // Diálogo suelto (sin ventana "padre"): no bloquea la app, se puede seguir trabajando.
    // PERITAR_PRUEBA_ACEPTAR=1 es SOLO PARA PRUEBAS (contesta «Reiniciar ahora»); en el .exe no hace nada.
    const { response } =
      !app.isPackaged && process.env.PERITAR_PRUEBA_ACEPTAR === '1'
        ? { response: 0 }
        : await dialog.showMessageBox({
            type: 'info',
            title: 'PERITAR',
            message: 'Hay una versión nueva de PERITAR. ¿Reiniciar ahora?',
            detail: 'Guarda antes lo que estés escribiendo. Tus coches, talleres y documentos se conservan.',
            buttons: ['Reiniciar ahora', 'Más tarde'],
            defaultId: 1, // Por si se pulsa Intro sin querer mientras se escribe.
            cancelId: 1,
            noLink: true,
          });
    // «Más tarde», o la ventana ya se ha cerrado: se aplicará en la siguiente apertura.
    if (response !== 0 || !ventana) return;
    // Cambiamos la carpeta servida y recargamos: mismo origen, así que los datos siguen ahí.
    servida = nueva;
    ventana.setTitle(titulo());
    ventana.reload();
  } catch (error) {
    // Sin internet o descarga mala: en silencio, se sigue con lo que hay.
    console.log('Actualización no aplicada:', error.message);
  } finally {
    buscando = false;
  }
}

function crearVentana() {
  ventana = new BrowserWindow({
    title: titulo(),
    width: 1280,
    height: 800,
    icon: ICONO,
    backgroundColor: '#F2F2F7', // El fondo de la app, para que no parpadee en blanco.
    autoHideMenuBar: true,
    webPreferences: PREFERENCIAS,
  });
  // La página pone su propio título: mantenemos el nuestro, con la versión.
  ventana.on('page-title-updated', (evento) => evento.preventDefault());
  ventana.on('closed', () => {
    ventana = null;
  });
  ventana.loadURL(`${ORIGEN}${BASE}/`);
}

// Una sola instancia: dos programas abiertos a la vez se pisarían los datos.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // Al intentar abrirlo otra vez, se trae al frente la ventana que ya está.
  app.on('second-instance', () => {
    if (!ventana) return;
    if (ventana.isMinimized()) ventana.restore();
    ventana.focus();
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null); // Sin barra de menú.
    // Antes de abrir: ¿la web incluida o una descargada completa?
    servida = elegirWeb(WEB, carpetaActualizaciones());
    protocol.handle('app', servir);
    crearVentana();
    // Buscar versión nueva cuando la ventana ya está cargada, y luego cada 3 horas.
    ventana.webContents.once('did-finish-load', actualizar);
    setInterval(actualizar, CADA_CUANTO);
  });
  // Al cerrar la ventana se cierra el programa.
  app.on('window-all-closed', () => app.quit());
}
