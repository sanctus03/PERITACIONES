// =============================================================================
// COPIA DE SEGURIDAD Y EXPORTAR A CSV
// -----------------------------------------------------------------------------
// - crearCopia / leerCopia: todos los datos en un archivo JSON para guardarlos
//   o pasarlos a otro dispositivo (los datos solo viven en este dispositivo).
//   leerCopia comprueba el archivo campo a campo antes de aceptarlo.
// - crearCsv: la lista de coches como la hoja (se abre con Excel o LibreOffice).
// - crearCsvTalleres: la lista de talleres con sus recuentos de coches y avisos.
// =============================================================================

// Cálculos de texto y fechas.
import { calcularTotales, compararPorEntrada, compararTexto, conFechaCierre, extraerSiniestrosDeObservaciones, fechaIso, hoy, leerFechaIso, limpiarMatricula, unirSiniestros } from './calculos';
// Tipos de datos.
import { idsDocumentos, textoTiposDocumentos, TIPOS_DOCUMENTO } from './documentos';
import { MOTIVOS_CIERRE, textoMotivoCierre, type Coche, type Datos, type Documento, type Taller } from './tipos';
import { textoFranquicia } from './franquicia';
import { limpiarPeritaje } from './peritaje';

// Marca que identifica las copias de esta app.
export const MARCA_COPIA = 'coches-para-cerrar';
// Tamaño máximo de una copia (100 MB: con los documentos dentro puede pasar de 60 MB): un archivo más grande no es una copia de esta app.
export const TAMANO_MAXIMO_COPIA = 100 * 1024 * 1024;

// Crea el texto de la copia de seguridad.
// «archivos» (opcional): contenido de los documentos en base64, por id de documento (ver reunirArchivos).
export function crearCopia(datos: Datos, momento: Date = new Date(), archivos?: Record<string, string>): string {
  // Objeto con la marca, la versión del formato, la fecha y los datos.
  const hayArchivos = !!archivos && Object.keys(archivos).length > 0;
  return JSON.stringify({ app: MARCA_COPIA, formato: 1, fecha: momento.toISOString(), talleres: datos.talleres, coches: datos.coches, cerrados: datos.cerrados ?? [], ...(hayArchivos ? { archivosDocumentos: archivos } : null) }, null, 2);
}

// Nombre del archivo de la copia: coches-para-cerrar-copia-2026-12-09.json.
export function nombreCopia(fechaIsoHoy: string): string {
  // Marca + fecha.
  return `${MARCA_COPIA}-copia-${fechaIsoHoy}.json`;
}

// Lee un campo de texto (cortado a un tamaño razonable).
function texto(valor: unknown, maximo = 2000): string {
  // Solo aceptamos textos; lo demás queda vacío.
  return typeof valor === 'string' ? valor.slice(0, maximo) : '';
}

// Lee la lista de siniestros de una copia: solo textos, sin vacíos ni repetidos, como mucho 50 de 40 caracteres.
function listaSiniestros(valor: unknown): string[] {
  // Si no es una lista (copias antiguas), vacía.
  if (!Array.isArray(valor)) return [];
  // Textos recortados.
  return unirSiniestros(valor.map((s) => texto(s, 40).trim()).filter(Boolean)).slice(0, 50);
}

// Lee la lista de documentos de un coche: solo los válidos (con id), sin ids repetidos, como mucho 200.
function listaDocumentos(valor: unknown, vistos: Set<string>): Documento[] {
  if (!Array.isArray(valor)) return [];
  const lista: Documento[] = [];
  for (const d of valor as Record<string, unknown>[]) {
    const id = texto(d?.id, 100);
    if (!id || vistos.has(id) || lista.length >= 200) continue;
    vistos.add(id);
    const siniestro = texto(d.siniestro, 40);
    lista.push({
      id,
      tipo: TIPOS_DOCUMENTO.find((t) => t === d.tipo) ?? 'otro',
      nombre: texto(d.nombre, 255) || 'documento',
      mime: texto(d.mime, 100),
      tamano: typeof d.tamano === 'number' && Number.isFinite(d.tamano) && d.tamano > 0 ? Math.floor(d.tamano) : 0,
      fecha: texto(d.fecha, 40),
      ...(siniestro ? { siniestro } : null),
    });
  }
  return lista;
}

// Lee una lista de coches de una copia: solo los válidos (con id y taller existente), sin ids repetidos.
// «cerrados»: son los de la carpeta «Cerrados» (llevan su fecha de cierre).
function leerCoches(lista: Record<string, unknown>[], idsTaller: Set<string>, idsCoche: Set<string>, idsDocumento: Set<string>, cerrados: boolean): Coche[] {
  const coches: Coche[] = [];
  for (const c of lista) {
    // Leemos sus campos.
    const id = texto(c?.id, 100);
    const tallerId = texto(c?.tallerId, 100);
    // Sin id, repetido o con un taller que no está en la copia, no vale.
    // (Los recuperados de una copia antigua pueden no tener taller: tallerId vacío en «Cerrados».)
    if (!id || idsCoche.has(id) || (!idsTaller.has(tallerId) && !(cerrados && tallerId === ''))) continue;
    // Fecha de entrada: solo si es una fecha real.
    const fechaEntrada = leerFechaIso(texto(c.fechaEntrada, 10)) ? texto(c.fechaEntrada, 10) : '';
    // Observaciones y siniestros. Las copias antiguas no tenían el campo: sus siniestros venían
    // dentro de las observaciones («Siniestros: 1, 2») y se sacan de ahí.
    let observaciones = texto(c.observaciones);
    let siniestros = listaSiniestros(c.siniestros);
    if (!Array.isArray(c.siniestros)) {
      const extraido = extraerSiniestrosDeObservaciones(observaciones);
      observaciones = extraido.observaciones;
      siniestros = listaSiniestros(extraido.siniestros);
    }
    // Documentos adjuntos (las copias antiguas no los traen).
    const documentos = listaDocumentos(c.documentos, idsDocumento);
    // Motivo del cierre: solo uno de los dos que existen (las copias antiguas no lo traen).
    const motivoCierre = MOTIVOS_CIERRE.find((m) => m === c.motivoCierre);
    // Piezas del peritaje: solo las bien formadas (las copias antiguas no las traen).
    const peritaje = limpiarPeritaje(c.peritaje);
    // Lo guardamos.
    idsCoche.add(id);
    coches.push({
      id,
      tallerId,
      siniestros,
      modelo: texto(c.modelo, 200),
      matricula: limpiarMatricula(texto(c.matricula, 30)),
      taxiDiaLibre: texto(c.taxiDiaLibre, 20),
      fechaEntrada,
      fechaCita: texto(c.fechaCita, 200),
      estado: texto(c.estado, 500),
      observaciones,
      creado: texto(c.creado, 40),
      // Franquicia: importe en € o 'sin', y sus marcas (las copias antiguas no la traen).
      ...(c.franquicia === 'sin' || (typeof c.franquicia === 'number' && Number.isFinite(c.franquicia) && c.franquicia >= 0) ? { franquicia: c.franquicia as number | 'sin' } : null),
      ...(c.franquiciaAceptada === true ? { franquiciaAceptada: true } : null),
      ...(c.franquiciaNoAplica === true ? { franquiciaNoAplica: true } : null),
      ...(c.franquiciaAceptada === true && c.franquiciaCoberturaLunas === true ? { franquiciaCoberturaLunas: true as const } : null),
      // Marca «conf. cierre»: las copias antiguas no la traen (queda sin marcar).
      ...(c.pendienteTaller === true ? { pendienteTaller: true } : null),
      // Fecha de cierre (solo en «Cerrados»): la suya o, en copias de 1.9.1, el antiguo «cierreAproximado». Si no hay, queda '' y leerCopiaCompleta le pone la fecha de la copia.
      ...(cerrados ? { fechaCierre: leerFechaIso(texto(c.fechaCierre, 10)) ? texto(c.fechaCierre, 10) : leerFechaIso(texto(c.cierreAproximado, 10)) ? texto(c.cierreAproximado, 10) : '' } : null),
      // Motivo del cierre (solo en «Cerrados»).
      ...(cerrados && motivoCierre ? { motivoCierre } : null),
      ...(documentos.length ? { documentos } : null),
      ...(peritaje.length ? { peritaje } : null),
      // Cerrados recuperados: nombre del taller que ya no existe.
      ...(cerrados && texto(c.nombreTaller, 200) ? { nombreTaller: texto(c.nombreTaller, 200) } : null),
    });
  }
  return coches;
}

// Lee y comprueba una copia. Lanza un error con un mensaje claro si no es válida.
export function leerCopia(contenido: string): Datos {
  return leerCopiaCompleta(contenido).datos;
}

// Como leerCopia, pero devuelve también el contenido de los documentos (base64 por id), si la copia lo trae.
export function leerCopiaCompleta(contenido: string): { datos: Datos; archivos: Record<string, string>; fecha?: string } {
  // Interpretamos el JSON.
  let bruto: unknown;
  try {
    // Leemos el texto.
    bruto = JSON.parse(contenido);
  } catch {
    // No es JSON.
    throw new Error('El archivo elegido no es una copia de PERITAR.');
  }
  // Comprobamos la marca.
  const objeto = bruto as Record<string, unknown>;
  if (!objeto || objeto.app !== MARCA_COPIA || !Array.isArray(objeto.talleres) || !Array.isArray(objeto.coches)) {
    throw new Error('El archivo elegido no es una copia de PERITAR.');
  }
  // Talleres válidos (con id y nombre), sin ids repetidos.
  const talleres: Taller[] = [];
  const idsTaller = new Set<string>();
  for (const t of objeto.talleres as Record<string, unknown>[]) {
    // Leemos sus campos.
    const id = texto(t?.id, 100);
    const nombre = texto(t?.nombre, 200);
    // Sin id o sin nombre, o repetido, no vale.
    if (!id || !nombre || idsTaller.has(id)) continue;
    // Lo guardamos.
    idsTaller.add(id);
    // Excedencia: las copias antiguas no la traen (queda sin ella).
    talleres.push({ id, nombre, telefono: texto(t.telefono, 100), ...(t.excedencia === true ? { excedencia: true } : null) });
  }
  // Coches válidos y cerrados (las copias antiguas no traen «cerrados»), sin ids repetidos entre ellos.
  const idsCoche = new Set<string>();
  const idsDocumento = new Set<string>();
  const coches = leerCoches(objeto.coches as Record<string, unknown>[], idsTaller, idsCoche, idsDocumento, false);
  // «dia»: día en que se hizo la copia (AAAA-MM-DD), si el archivo la trae.
  const dia = texto(objeto.fecha, 10);
  // Los cerrados sin fecha de cierre (copias antiguas) se cierran el día de la copia o, si no la trae, hoy.
  const cerrados = Array.isArray(objeto.cerrados)
    ? leerCoches(objeto.cerrados as Record<string, unknown>[], idsTaller, idsCoche, idsDocumento, true).map((c) => conFechaCierre(c, leerFechaIso(dia) ? dia : fechaIso(hoy())))
    : [];
  // Contenido de los documentos (opcional): solo textos de documentos que existen.
  const archivos: Record<string, string> = {};
  const brutos = objeto.archivosDocumentos;
  if (brutos && typeof brutos === 'object' && !Array.isArray(brutos)) {
    const usados = idsDocumentos([...coches, ...cerrados]);
    for (const [clave, valor] of Object.entries(brutos as Record<string, unknown>)) {
      if (usados.has(clave) && typeof valor === 'string') archivos[clave] = valor;
    }
  }
  // Datos comprobados.
  // «cerrados» solo va si hay (así una copia antigua se lee igual que antes).
  // «fecha»: día en que se hizo la copia (AAAA-MM-DD), si el archivo la trae.
  return { datos: { talleres, coches, ...(cerrados.length ? { cerrados } : null) }, archivos, ...(leerFechaIso(dia) ? { fecha: dia } : null) };
}

// Pone un valor entre comillas para el CSV (las comillas de dentro se duplican).
function celda(valor: string): string {
  // Comillas dobles.
  return `"${valor.replace(/"/g, '""')}"`;
}

// Crea el CSV con todos los coches, por taller y fecha de entrada. Separado por ";" para que Excel en español lo abra bien.
// «conFechaCierre»: para «Cerrados»; añade las columnas FECHA CIERRE y MOTIVO CIERRE y los pone del cerrado más reciente al más antiguo.
function crearCsvCoches(datos: Datos, conFechaCierre: boolean): string {
  // Talleres por id.
  const porId = new Map(datos.talleres.map((t) => [t.id, t]));
  // Cabecera, con las columnas de la hoja (el número de siniestro va primero).
  const filas = [['Nº SINIESTRO', 'TALLER', 'TELÉFONO TALLER', 'MODELO', 'MATRÍCULA', 'TAXI DÍA LIBRE', 'FECHA ENTRADA', 'FECHA CITA', 'ESTADO TRAS SEMANA', 'OBSERVACIONES', 'FRANQUICIA', 'CONF. CIERRE', 'DOCUMENTOS', 'EXCEDENCIA TALLER', ...(conFechaCierre ? ['FECHA CIERRE', 'MOTIVO CIERRE'] : [])]];
  // Coches ordenados por taller y por fecha de entrada.
  const coches = [...datos.coches].sort((a, b) =>
    conFechaCierre
      ? (b.fechaCierre ?? '').localeCompare(a.fechaCierre ?? '')
      : compararTexto(porId.get(a.tallerId)?.nombre ?? '', porId.get(b.tallerId)?.nombre ?? '') || compararPorEntrada(a, b),
  );
  // Una fila por coche.
  for (const c of coches) {
    // Su taller.
    const taller = porId.get(c.tallerId);
    // Fecha como dd-mm-aaaa.
    const fecha = c.fechaEntrada ? c.fechaEntrada.split('-').reverse().join('-') : '';
    // Fila.
    filas.push([(c.siniestros ?? []).join(' / '), taller?.nombre ?? c.nombreTaller ?? '', taller?.telefono ?? '', c.modelo, c.matricula, c.taxiDiaLibre, fecha, c.fechaCita, c.estado, c.observaciones, textoFranquicia(c), c.pendienteTaller ? 'SÍ' : '', textoTiposDocumentos(c), taller?.excedencia ? 'SÍ' : '', ...(conFechaCierre ? [(c.fechaCierre ?? '').split('-').reverse().join('-'), textoMotivoCierre(c.motivoCierre)] : [])]);
  }
  // El "﻿" del principio hace que Excel reconozca los acentos.
  return '﻿' + filas.map((fila) => fila.map(celda).join(';')).join('\r\n');
}

// Crea el CSV con todos los coches de la lista (sin los cerrados).
export function crearCsv(datos: Datos): string {
  return crearCsvCoches(datos, false);
}

// Crea el CSV con los coches cerrados (los de «datos.cerrados»), con las columnas FECHA CIERRE y MOTIVO CIERRE, del más reciente al más antiguo.
export function crearCsvCerrados(datos: Datos): string {
  return crearCsvCoches({ talleres: datos.talleres, coches: datos.cerrados ?? [] }, true);
}

// Crea el CSV con el listado de talleres (A–Z, también los que no tienen coches) y, al final, una fila TOTAL.
// Los recuentos son los de las fichas de la pantalla (calcularTotales): un taller en excedencia no da avisos.
// «referencia» (opcional): el día con el que se cuentan los avisos (por defecto, hoy).
export function crearCsvTalleres(datos: Datos, referencia?: Date): string {
  // Talleres en excedencia (sus coches no cuentan el tiempo).
  const enExcedencia = new Set(datos.talleres.filter((t) => t.excedencia).map((t) => t.id));
  // Cabecera.
  const filas = [['TALLER', 'TELÉFONO', 'EXCEDENCIA', 'Nº COCHES', '+1 SEMANA', '+14 DÍAS', '+1 MES', 'CONF. CIERRE']];
  // Sumas para la fila TOTAL.
  let coches = 0;
  let semana = 0;
  let quincena = 0;
  let mes = 0;
  let confCierre = 0;
  // Talleres ordenados A–Z sin fijarse en acentos ni mayúsculas.
  const talleres = [...datos.talleres].sort((a, b) => compararTexto(a.nombre, b.nombre));
  // Una fila por taller.
  for (const t of talleres) {
    // Sus coches y sus recuentos.
    const suyos = datos.coches.filter((c) => c.tallerId === t.id);
    const totales = calcularTotales(suyos, referencia, enExcedencia);
    coches += totales.coches;
    semana += totales.semana;
    quincena += totales.quincena;
    mes += totales.mes;
    confCierre += totales.esperaTaller;
    filas.push([t.nombre, t.telefono, t.excedencia ? 'SÍ' : '', String(totales.coches), String(totales.semana), String(totales.quincena), String(totales.mes), String(totales.esperaTaller)]);
  }
  // Fila de totales.
  filas.push(['TOTAL', '', '', String(coches), String(semana), String(quincena), String(mes), String(confCierre)]);
  // Mismo formato que crearCsv (BOM, ";" y saltos de línea \r\n).
  return '﻿' + filas.map((fila) => fila.map(celda).join(';')).join('\r\n');
}
