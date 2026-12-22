// =============================================================================
// ACTUALIZACIÓN DE LA APP DEL PROGRAMA DE ESCRITORIO
// -----------------------------------------------------------------------------
// El .exe lleva una copia de la web (carpeta web/). Al publicar la web, esta
// publica también "version-web.json": su versión y la lista de archivos con el
// tamaño y la huella (sha256) de cada uno. Aquí se descarga esa versión nueva en
//
//     %APPDATA%\PERITAR\web-actualizada\<version>\
//
// y "activa.json" apunta cuál se usa. Reglas:
//   - Nunca se usa una carpeta a medias: se descarga en una temporal, se
//     comprueba todo y solo entonces se le pone su nombre definitivo.
//   - Si se instala un .exe con otra web dentro, manda la del .exe.
//   - Aquí SOLO se escribe y se borra dentro de "web-actualizada". Los datos
//     del usuario (localStorage e IndexedDB) no se tocan.
// =============================================================================

// Calcular huellas y manejar archivos y rutas.
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

// Nombres de la lista de archivos y del apunte de la versión en uso.
const LISTA = 'version-web.json';
const ACTIVA = 'activa.json';
// Límite de lo que puede ocupar una versión (la app ocupa unos pocos MB).
const MAXIMO_BYTES = 200 * 1024 * 1024;

// Huella sha256 de un contenido.
const huella = (contenido) => createHash('sha256').update(contenido).digest('hex');

// Lee un archivo JSON; si no existe o está mal, null.
function leerJson(ruta) {
  try {
    return JSON.parse(fs.readFileSync(ruta, 'utf8'));
  } catch {
    return null;
  }
}

// ¿Es una ruta relativa normal? Se rechazan "..", rutas absolutas, "\" y unidades ("C:").
function rutaSegura(ruta) {
  return typeof ruta === 'string' && !/[\\:\0]/.test(ruta) && ruta.split('/').every((parte) => parte !== '' && parte !== '.' && parte !== '..');
}

// Comprueba que una lista version-web.json tiene la forma esperada; si no, lanza un error.
function validarLista(lista) {
  // La versión es el nombre de una carpeta: solo letras de una huella.
  if (!/^[0-9a-f]{8,64}$/.test(lista?.version)) throw new Error('version-web.json: versión no válida');
  if (!/^\d+\.\d+\.\d+$/.test(lista.versionApp)) throw new Error('version-web.json: versionApp no válida');
  if (!Array.isArray(lista.archivos)) throw new Error('version-web.json: falta la lista de archivos');
  let total = 0;
  for (const archivo of lista.archivos) {
    if (!rutaSegura(archivo?.ruta)) throw new Error(`Ruta no permitida: ${archivo?.ruta}`);
    if (!/^[0-9a-f]{64}$/.test(archivo.sha256) || !Number.isInteger(archivo.bytes) || archivo.bytes < 0) throw new Error(`Datos no válidos de ${archivo.ruta}`);
    total += archivo.bytes;
  }
  if (total > MAXIMO_BYTES) throw new Error('La versión publicada es demasiado grande');
  if (!lista.archivos.some((archivo) => archivo.ruta === 'index.html')) throw new Error('La versión publicada no tiene index.html');
  return lista;
}

// ¿Está la carpeta entera y sin daños? Devuelve su lista, o null.
function carpetaCompleta(carpeta) {
  try {
    const lista = validarLista(leerJson(path.join(carpeta, LISTA)));
    const bien = lista.archivos.every((archivo) => huella(fs.readFileSync(path.join(carpeta, archivo.ruta))) === archivo.sha256);
    return bien ? lista : null;
  } catch {
    return null;
  }
}

// Datos de la web incluida en el programa (versión null si no trae la lista: entonces no se actualiza).
function webIncluida(incluida) {
  const lista = leerJson(path.join(incluida, LISTA));
  return { carpeta: incluida, version: lista?.version ?? null, versionApp: lista?.versionApp ?? null };
}

// Escribe activa.json de una vez: primero en un .tmp y luego se le cambia el nombre.
function apuntarActiva(datos, contenido) {
  fs.mkdirSync(datos, { recursive: true });
  const temporal = path.join(datos, `${ACTIVA}.tmp`);
  fs.writeFileSync(temporal, JSON.stringify(contenido, null, 2));
  fs.renameSync(temporal, path.join(datos, ACTIVA));
}

// Borra algo de la carpeta de actualizaciones; si Windows no deja (antivirus...), ya se borrará otro día.
function borrar(ruta) {
  try {
    fs.rmSync(ruta, { recursive: true, force: true });
  } catch {
    // Sin importancia.
  }
}

// AL ARRANCAR: ¿qué web se sirve? La descargada si está completa y se descargó para este mismo .exe
// (misma web incluida); si no, la incluida, y se borran las descargadas.
function elegirWeb(incluida, datos) {
  const base = webIncluida(incluida);
  const activa = leerJson(path.join(datos, ACTIVA));
  if (base.version && activa?.versionIncluida === base.version && /^[0-9a-f]{8,64}$/.test(activa.version)) {
    const carpeta = path.join(datos, activa.version);
    const lista = carpetaCompleta(carpeta);
    if (lista && lista.version === activa.version) return { carpeta, version: lista.version, versionApp: lista.versionApp };
  }
  borrar(datos);
  return base;
}

// ¿La versión "a" (2.3.0) es anterior a la "b"?
function esAnterior(a, b) {
  return a.localeCompare(b, 'es', { numeric: true }) < 0;
}

// MIENTRAS ESTÁ ABIERTO: mira la web publicada. Devuelve la web nueva ya descargada y comprobada
// ({ carpeta, version, versionApp }) o null si no hay nada que cambiar. Lanza un error si algo falla.
//   url: dirección publicada. descargar: función como fetch. datos: carpeta de actualizaciones.
//   incluida: carpeta web/ del programa. servida: la web que se está viendo.
async function buscarActualizacion({ url, descargar, datos, incluida, servida }) {
  const base = webIncluida(incluida);
  if (!base.version) return null;

  // Descarga una dirección. El "?v=" evita copias viejas de los servidores intermedios.
  const traer = async (ruta, version) => {
    const direccion = `${url}/${ruta.split('/').map(encodeURIComponent).join('/')}?v=${version}`;
    const respuesta = await descargar(direccion);
    if (!respuesta.ok) throw new Error(`Error ${respuesta.status} al descargar ${ruta}`);
    return Buffer.from(await respuesta.arrayBuffer());
  };

  const lista = validarLista(JSON.parse((await traer(LISTA, Date.now())).toString('utf8')));
  const apunte = { version: lista.version, versionApp: lista.versionApp, versionIncluida: base.version };

  // Ya estamos viendo lo publicado. Si había otra pendiente (la web ha vuelto atrás), se descarta.
  if (lista.version === servida.version) {
    if (servida.version === base.version) borrar(path.join(datos, ACTIVA));
    else apuntarActiva(datos, apunte);
    return null;
  }
  // Nunca bajar por debajo de la versión que trae el .exe (por ejemplo, un .exe más nuevo que la web aún
  // sin publicar): una app antigua podría estropear datos guardados por la nueva.
  if (esAnterior(lista.versionApp, base.versionApp)) return null;
  // Lo publicado es justo lo que trae el .exe: no hace falta descargar nada.
  if (lista.version === base.version) {
    borrar(path.join(datos, ACTIVA));
    return base;
  }

  const final = path.join(datos, lista.version);
  const anterior = leerJson(path.join(datos, ACTIVA))?.version;
  // Si ya se descargó antes y está entera, se aprovecha.
  if (!carpetaCompleta(final)) {
    fs.mkdirSync(datos, { recursive: true });
    const temporal = fs.mkdtempSync(path.join(datos, 'tmp-'));
    try {
      // Archivo por archivo, comprobando tamaño y huella.
      for (const archivo of lista.archivos) {
        const contenido = await traer(archivo.ruta, lista.version);
        if (contenido.length !== archivo.bytes || huella(contenido) !== archivo.sha256) throw new Error(`Descarga dañada: ${archivo.ruta}`);
        const destino = path.join(temporal, archivo.ruta);
        fs.mkdirSync(path.dirname(destino), { recursive: true });
        fs.writeFileSync(destino, contenido);
      }
      // El programa sirve la app en /PERITACIONES: una web exportada para otra carpeta saldría en blanco.
      if (!fs.readFileSync(path.join(temporal, 'index.html'), 'utf8').includes('"/PERITACIONES/_expo/')) {
        throw new Error('La web publicada no está exportada para /PERITACIONES');
      }
      fs.writeFileSync(path.join(temporal, LISTA), JSON.stringify(lista));
      // Todo correcto: la carpeta temporal pasa a ser la definitiva.
      borrar(final);
      fs.renameSync(temporal, final);
    } finally {
      borrar(temporal); // Si ha fallado algo, no queda nada a medias (si ha ido bien, ya no existe).
    }
  }
  apuntarActiva(datos, apunte);

  // Limpieza: quedan la nueva, la anterior y la que se está viendo.
  const conservar = new Set([ACTIVA, lista.version, anterior, servida.version]);
  for (const nombre of fs.readdirSync(datos)) {
    if (!conservar.has(nombre)) borrar(path.join(datos, nombre));
  }
  return { carpeta: final, version: lista.version, versionApp: lista.versionApp };
}

module.exports = { buscarActualizacion, elegirWeb };
