// =============================================================================
// COPIA DE SEGURIDAD Y EXPORTAR A CSV
// -----------------------------------------------------------------------------
// - crearCopia / leerCopia: todos los datos en un archivo JSON para guardarlos
//   o pasarlos a otro dispositivo (los datos solo viven en este dispositivo).
//   leerCopia comprueba el archivo campo a campo antes de aceptarlo.
// - crearCsv: la lista de coches como la hoja (se abre con Excel o LibreOffice).
// =============================================================================

// Cálculos de texto y fechas.
import { compararPorEntrada, compararTexto, extraerSiniestrosDeObservaciones, leerFechaIso, limpiarMatricula, unirSiniestros } from './calculos';
// Tipos de datos.
import type { Coche, Datos, Taller } from './tipos';

// Marca que identifica las copias de esta app.
export const MARCA_COPIA = 'coches-para-cerrar';
// Tamaño máximo de una copia (5 MB): un archivo más grande no es una copia de esta app.
export const TAMANO_MAXIMO_COPIA = 5 * 1024 * 1024;

// Crea el texto de la copia de seguridad.
export function crearCopia(datos: Datos, momento: Date = new Date()): string {
  // Objeto con la marca, la versión del formato, la fecha y los datos.
  return JSON.stringify({ app: MARCA_COPIA, formato: 1, fecha: momento.toISOString(), talleres: datos.talleres, coches: datos.coches }, null, 2);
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

// Lee y comprueba una copia. Lanza un error con un mensaje claro si no es válida.
export function leerCopia(contenido: string): Datos {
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
    talleres.push({ id, nombre, telefono: texto(t.telefono, 100) });
  }
  // Coches válidos (con id y taller existente), sin ids repetidos.
  const coches: Coche[] = [];
  const idsCoche = new Set<string>();
  for (const c of objeto.coches as Record<string, unknown>[]) {
    // Leemos sus campos.
    const id = texto(c?.id, 100);
    const tallerId = texto(c?.tallerId, 100);
    // Sin id, repetido o con un taller que no está en la copia, no vale.
    if (!id || idsCoche.has(id) || !idsTaller.has(tallerId)) continue;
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
      // Marca «espera taller»: las copias antiguas no la traen (queda sin marcar).
      ...(c.pendienteTaller === true ? { pendienteTaller: true } : null),
    });
  }
  // Datos comprobados.
  return { talleres, coches };
}

// Pone un valor entre comillas para el CSV (las comillas de dentro se duplican).
function celda(valor: string): string {
  // Comillas dobles.
  return `"${valor.replace(/"/g, '""')}"`;
}

// Crea el CSV con todos los coches, por taller y fecha de entrada. Separado por ";" para que Excel en español lo abra bien.
export function crearCsv(datos: Datos): string {
  // Talleres por id.
  const porId = new Map(datos.talleres.map((t) => [t.id, t]));
  // Cabecera, con las columnas de la hoja (el número de siniestro va primero).
  const filas = [['Nº SINIESTRO', 'TALLER', 'TELÉFONO TALLER', 'MODELO', 'MATRÍCULA', 'TAXI DÍA LIBRE', 'FECHA ENTRADA', 'FECHA CITA', 'ESTADO TRAS SEMANA', 'OBSERVACIONES', 'ESPERA TALLER']];
  // Coches ordenados por taller y por fecha de entrada.
  const coches = [...datos.coches].sort((a, b) => compararTexto(porId.get(a.tallerId)?.nombre ?? '', porId.get(b.tallerId)?.nombre ?? '') || compararPorEntrada(a, b));
  // Una fila por coche.
  for (const c of coches) {
    // Su taller.
    const taller = porId.get(c.tallerId);
    // Fecha como dd-mm-aaaa.
    const fecha = c.fechaEntrada ? c.fechaEntrada.split('-').reverse().join('-') : '';
    // Fila.
    filas.push([(c.siniestros ?? []).join(' / '), taller?.nombre ?? '', taller?.telefono ?? '', c.modelo, c.matricula, c.taxiDiaLibre, fecha, c.fechaCita, c.estado, c.observaciones, c.pendienteTaller ? 'SÍ' : '']);
  }
  // El "﻿" del principio hace que Excel reconozca los acentos.
  return '﻿' + filas.map((fila) => fila.map(celda).join(';')).join('\r\n');
}
