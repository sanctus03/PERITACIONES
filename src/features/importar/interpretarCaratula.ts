// =============================================================================
// IMPORTAR · CARÁTULAS DE PERITACIÓN (PDF DE LA ASEGURADORA)
// -----------------------------------------------------------------------------
// Una carátula es la ficha de un siniestro: un formulario (no una tabla) con
// «etiqueta: valor» repartidos en varias columnas de la misma línea. Un PDF
// puede traer varias carátulas seguidas (cada una empieza en «EXPEDIENTE:»).
// De cada una solo se leen los datos del coche y del taller:
//   - EXPEDIENTE → número de siniestro.
//   - Vehículo a Peritar → matrícula (sin el «(VA)» final). Si falta, la
//     «Matrícula:» de la sección Póliza.
//   - Fecha para peritar → fecha de entrada (si falta, «F. recepción»).
//   - Taller → nombre (sin paréntesis ni S.L.) y su teléfono (el «Teléfono:» de
//     la línea de «Dirección:»; el del asegurado NO se lee).
//   - «Vehículo:» de la Póliza → modelo (hasta la primera palabra con cifras).
//   - «Uso:» de la Póliza → taxi (TAXI, AUTOTAXI, SERVICIO PÚBLICO): el modelo lleva «TAXI »
//     delante. El día libre NO se calcula: se pone a mano.
//   - Franquicia: «Cobertura:», «Franquicias:» y las observaciones (ver datos/franquicia.ts).
//   - «Daños declarados:» → piezas del peritaje (solo pieza y zona; ver datos/peritaje.ts).
// Nunca se guardan nombres de personas, datos de la póliza ni direcciones, ni
// nada de la sección «Vehículo Contrario» (el coche de la otra parte).
// Todo son funciones puras (sin pdf.js): se prueban con texto inventado.
// =============================================================================

// Fechas, matrículas y siniestros.
import { crearId, leerFechaEscrita, limpiarMatricula, normalizar, unirSiniestros } from '@/datos/calculos';
import type { Coche, Taller } from '@/datos/tipos';
// Franquicia (cobertura y aceptación).
import { aplicarLectura, juntarLecturas, leerFranquicia, type LecturaFranquicia } from '@/datos/franquicia';
// Piezas dañadas para el peritaje.
import { anadirPiezas, piezasDeCaratula } from '@/datos/peritaje';
// Tipos de página y resultado.
import type { PaginaPdf } from './interpretarPdf';
import { quitarFormaLegal, type ResultadoImportar } from './leerTabla';

// Matrícula española: «1234-ABC» (con o sin guion o espacio) o antigua «M-1234-AB».
const MATRICULA = String.raw`(\d{4}[- ]?[A-Z]{3}|[A-Z]{1,2}[- ]?\d{4}[- ]?[A-Z]{1,3})`;
// Etiquetas (el «.» cubre las tildes por si el PDF las trae rotas).
const RE_EXPEDIENTE = /EXPEDIENTE:\s*(\d+)/i;
const RE_A_PERITAR = new RegExp(String.raw`Veh.culo a Peritar:\s*${MATRICULA}(?![A-Z0-9])`, 'i');
const RE_MATRICULA = new RegExp(String.raw`Matr.cula:\s*${MATRICULA}(?![A-Z0-9])`, 'i');
const RE_FECHA_PERITAR = /Fecha para peritar:\s*(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i;
const RE_RECEPCION = /F\.?\s*recepci.n:\s*(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i;
const RE_TALLER = /(?:^|\s)Taller:\s*(.+?)(?:\s{3,}|$)/i;
// Etiquetas de teléfono del bloque del taller: «Teléfono:», «Tlf:», «Telf.:», «Tef. VideoPerit:»...
// Tras la etiqueta, uno o varios números separados por «/» o «//» (puede ir vacía).
const RE_ETIQUETA_TEL = /\b(?:Tel[eé.]?fono|Telf?|Tef|Tlf)\.?\s*(?:Video\s*Perit\w*\.?)?\s*:\s*((?:\+?\d(?:[\d ]|\/{1,2}(?=\s*\d))*)?)/gi;
// Línea que solo trae números separados por «/» (el teléfono suelto en su propia línea).
const RE_LINEA_NUMEROS = /^\s*\+?\d[\d ]*(?:\s*\/+\s*\+?\d[\d ]*)*\s*$/;
// Fin del bloque del taller: precio hora, observaciones, descuentos o la sección siguiente.
const RE_FIN_TALLER = /Precio\s*Hora|Observaciones:|Descuentos?\b|^\s*P.liza\b|Veh.culo|Matr.cula:|F\.\s*siniestro|EXPEDIENTE:/i;
const RE_USO = /(?:^|\s)Uso:\s*(.+?)(?:\s{3,}|$)/i;
const RE_MODELO = /(?:^|\s)Veh.culo:\s*(.+?)(?:\s{3,}|$)/i;

// Texto de una línea: une sus trozos; un hueco grande entre trozos (otra columna) se marca con 3 espacios.
export function textoDeLinea(trozos: PaginaPdf[number]['trozos']): string {
  let texto = '';
  let finAnterior: number | null = null;
  for (const t of trozos) {
    if (finAnterior !== null) {
      const hueco = t.x - finAnterior;
      if (hueco > 12) texto += '   ';
      else if (hueco > 1 && !texto.endsWith(' ') && !t.texto.startsWith(' ')) texto += ' ';
    }
    texto += t.texto;
    finAnterior = t.x + t.ancho;
  }
  return texto.trim();
}

// Las líneas de todas las páginas como texto, cada una con el número de su página (empieza en 0).
export function lineasConPagina(paginas: PaginaPdf[]): { texto: string; pagina: number }[] {
  return paginas.flatMap((p, pagina) => p.map((l) => ({ texto: textoDeLinea(l.trozos), pagina }))).filter((l) => l.texto !== '');
}

// Las líneas de todas las páginas como texto.
export function lineasDeTexto(paginas: PaginaPdf[]): string[] {
  return lineasConPagina(paginas).map((l) => l.texto);
}

// Como mucho, estas líneas por encima de «EXPEDIENTE:» en su página se consideran el encabezado
// de esa carátula (y no un resto de la anterior).
const MAX_LINEAS_ENCABEZADO = 3;

// ¿Es un PDF de carátulas? (tiene «EXPEDIENTE: n» y «Vehículo a Peritar» o «Peritación»).
export function esCaratula(lineas: string[]): boolean {
  const texto = lineas.join('\n');
  return RE_EXPEDIENTE.test(texto) && /Veh.culo a Peritar|^\s*Peritaci.n\s*$/im.test(texto);
}

// Lo que se lee de una carátula.
interface Ficha {
  expediente: string; // Número de siniestro.
  matriculaPeritar: string; // Del «Vehículo a Peritar».
  matriculaPoliza: string; // Del «Matrícula:» de la póliza (por si falta la anterior).
  fechaPeritar: string; // «Fecha para peritar» (texto).
  fechaRecepcion: string; // «F. recepción» (texto).
  taller: string; // Nombre del taller, limpio.
  telefono: string; // Teléfono del taller.
  modelo: string; // Marca y modelo.
  taxi: boolean; // «Uso:» de la póliza es taxi.
  lineas: string[]; // Las líneas de esta carátula (de ellas se lee la franquicia).
  paginas: number[]; // Páginas del PDF que ocupa (desde 0). Vacío si no se saben.
}

// Ficha vacía.
function fichaVacia(): Ficha {
  return { expediente: '', matriculaPeritar: '', matriculaPoliza: '', fechaPeritar: '', fechaRecepcion: '', taller: '', telefono: '', modelo: '', taxi: false, lineas: [], paginas: [] };
}

// Nombre de taller: sin paréntesis finales («(Calidad MMT)»), sin S.L./S.A. y en mayúsculas.
function limpiarTallerCaratula(texto: string): string {
  let nombre = texto.trim().replace(/\s+/g, ' ');
  // Paréntesis al final, uno o varios.
  while (/\s*\([^)]*\)$/.test(nombre)) nombre = nombre.replace(/\s*\([^)]*\)$/, '');
  return quitarFormaLegal(nombre).toUpperCase();
}

// Modelo: las palabras hasta la primera que lleva alguna cifra («SEAT LEON STYLE 1.6 TDI...» → «SEAT LEON STYLE»).
function limpiarModelo(texto: string): string {
  const palabras: string[] = [];
  for (const palabra of texto.trim().split(/\s+/)) {
    if (/\d/.test(palabra)) break;
    palabras.push(palabra);
  }
  return palabras.join(' ').toUpperCase();
}

// ¿El «Uso:» es de taxi? (sin acentos; VTC y alquiler no cuentan).
function esUsoTaxi(uso: string): boolean {
  const u = normalizar(uso);
  return /TAXI|SERVICIO PUBLICO/.test(u) && !/VTC|ALQUILER/.test(u);
}

// Números de teléfono (9 cifras, con o sin espacios, quizá con +34) de un texto separado por «/».
function numerosDe(texto: string): string[] {
  const salida: string[] = [];
  for (const trozo of texto.split('/')) {
    const limpio = trozo.trim();
    const digitos = limpio.replace(/\D/g, '').replace(/^(?:00)?34(?=\d{9}$)/, '');
    if (digitos.length === 9) salida.push(limpio);
  }
  return salida;
}

// Teléfonos de una línea del bloque del taller: los de las etiquetas, o la línea entera si solo trae números.
function telefonosDeLinea(linea: string): string[] {
  const salida: string[] = [];
  for (const m of linea.matchAll(RE_ETIQUETA_TEL)) salida.push(...numerosDe(m[1] ?? ''));
  if (!salida.length && RE_LINEA_NUMEROS.test(linea)) salida.push(...numerosDe(linea));
  return salida;
}

// Añade a «actual» (texto «a / b») los números que no estén ya, comparando solo las cifras.
function anadirTelefonos(actual: string, nuevos: string[]): string {
  const lista = actual ? actual.split(' / ') : [];
  const cifras = new Set(lista.map((n) => n.replace(/\D/g, '')));
  for (const n of nuevos) {
    const c = n.replace(/\D/g, '');
    if (cifras.has(c)) continue;
    cifras.add(c);
    lista.push(n);
  }
  return lista.join(' / ');
}

// Páginas de cada ficha a partir de las páginas de sus líneas. Una página con trozos de dos fichas es de
// las dos; salvo que la anterior solo tenga en ella un par de líneas (el encabezado de la siguiente).
function repartirPaginas(fichas: Ficha[], porFicha: number[][]): void {
  fichas.forEach((ficha, i) => {
    const suyas = porFicha[i];
    const paginas = new Set(suyas);
    // Primera página de la ficha siguiente: ¿lo que esta tiene en ella es solo un encabezado?
    const siguiente = porFicha[i + 1]?.[0];
    if (siguiente !== undefined && paginas.size > 1 && suyas.filter((p) => p === siguiente).length <= MAX_LINEAS_ENCABEZADO) paginas.delete(siguiente);
    ficha.paginas = [...paginas];
  });
}

// Reparte las líneas en fichas (una por carátula) y lee cada etiqueta.
// «paginaDeLinea» (opcional): la página de cada línea, para saber qué páginas ocupa cada ficha.
export function leerFichas(lineas: string[], paginaDeLinea?: number[]): Ficha[] {
  const fichas: Ficha[] = [];
  let actual: Ficha | null = null;
  // ¿Estamos en la sección «Vehículo Contrario»? (se ignora hasta la carátula siguiente).
  let contrario = false;
  // ¿Estamos en el bloque del taller? (desde «Taller:» hasta «Precio Hora» u otra sección).
  let enTaller = false;
  // Páginas de las líneas de cada ficha (mismo orden que «fichas»).
  const porFicha: number[][] = [];
  for (const [indice, linea] of lineas.entries()) {
    // Una carátula nueva empieza en «EXPEDIENTE:» (o en un segundo «Vehículo a Peritar» sin expediente).
    const expediente = RE_EXPEDIENTE.exec(linea)?.[1];
    if (expediente || !actual || (RE_A_PERITAR.test(linea) && actual.matriculaPeritar)) {
      // Si la ficha actual solo tenía el expediente de otra línea, se sigue con ella.
      if (expediente && actual && !actual.expediente && fichas[fichas.length - 1] === actual) actual.expediente = expediente;
      else {
        actual = fichaVacia();
        actual.expediente = expediente ?? '';
        fichas.push(actual);
        contrario = false;
        enTaller = false;
      }
    }
    actual.lineas.push(linea);
    const pagina = paginaDeLinea?.[indice];
    if (pagina !== undefined) (porFicha[fichas.length - 1] ??= []).push(pagina);
    // Entramos en el vehículo contrario: nada de lo que siga es del coche a peritar.
    // Solo cuenta la cabecera real: línea que EMPIEZA por «Vehículo Contrario» (V y C mayúsculas).
    // Si no, el texto libre del siniestro («el vehículo contrario sale marcha atrás...», «POR PARTE
    // DEL VEHICULO CONTRARIO.») saltaría el «Uso:» y el «Vehículo:» de la Póliza.
    if (/^\s*Veh.culo Contrario\b/.test(linea)) contrario = true;
    if (contrario) continue;
    // Cada etiqueta, la primera vez que aparece.
    actual.matriculaPeritar ||= RE_A_PERITAR.exec(linea)?.[1] ?? '';
    actual.matriculaPoliza ||= RE_MATRICULA.exec(linea)?.[1] ?? '';
    actual.fechaPeritar ||= RE_FECHA_PERITAR.exec(linea)?.[1] ?? '';
    actual.fechaRecepcion ||= RE_RECEPCION.exec(linea)?.[1] ?? '';
    // Taxi: «Uso:» de la póliza.
    if (!actual.taxi && esUsoTaxi(RE_USO.exec(linea)?.[1] ?? '')) actual.taxi = true;
    // El taller, y su teléfono en la línea de «Dirección:» (el del asegurado va en otra línea).
    let esLineaTaller = false;
    if (!actual.taller) {
      const t = RE_TALLER.exec(linea)?.[1];
      if (t) {
        actual.taller = limpiarTallerCaratula(t);
        esLineaTaller = true;
        enTaller = true;
      }
    }
    // Teléfonos del taller («Teléfono:» y «Tef. VideoPerit:»): solo dentro de su bloque, nunca los del asegurado.
    // Fuera del bloque se mantiene lo de antes: el de la línea de «Dirección:».
    if (enTaller && !esLineaTaller) {
      if (RE_FIN_TALLER.test(linea)) enTaller = false;
      else if (!/Asegurado/i.test(linea)) actual.telefono = anadirTelefonos(actual.telefono, telefonosDeLinea(linea));
    } else if (!enTaller && !actual.telefono && /Direcci.n:/i.test(linea) && !/Asegurado/i.test(linea)) {
      actual.telefono = anadirTelefonos('', telefonosDeLinea(linea));
    }
    // El modelo, de «Vehículo:» (no de «Daños Vehículo:»).
    if (!actual.modelo && !/Da.os\s+Veh.culo:/i.test(linea)) {
      const m = RE_MODELO.exec(linea)?.[1];
      if (m) actual.modelo = limpiarModelo(m);
    }
  }
  if (paginaDeLinea) repartirPaginas(fichas, porFicha);
  return fichas;
}

// Modelo de la ficha; un taxi lleva «TAXI » delante (como en la hoja).
function modeloDe(f: Ficha): string {
  return f.taxi && f.modelo && !/^TAXI\b/.test(f.modelo) ? `TAXI ${f.modelo}` : f.modelo;
}

// Suma al peritaje del coche las piezas de una de sus carátulas.
function sumarPiezas(coche: Coche, lineas: string[]): void {
  const peritaje = anadirPiezas(coche.peritaje ?? [], piezasDeCaratula(lineas));
  if (peritaje.length) coche.peritaje = peritaje;
}

// Interpreta las líneas de texto de un PDF de carátulas y crea talleres y coches.
// Un mismo coche en varias carátulas es un solo coche con todos sus siniestros y la fecha más antigua.
// «paginaDeLinea» (opcional, ver lineasConPagina): con ella se devuelve además qué páginas son de cada carátula.
export function interpretarCaratulas(lineas: string[], referencia: Date, paginaDeLinea?: number[]): ResultadoImportar {
  const talleres: Taller[] = [];
  const coches: Coche[] = [];
  const avisos: string[] = [];
  const fichas = leerFichas(lineas, paginaDeLinea);
  // Talleres por nombre y coches por matrícula.
  const porNombre = new Map<string, Taller>();
  const porMatricula = new Map<string, Coche>();
  // Franquicia de cada coche: se juntan todas sus carátulas y se aplica al final (así la cobertura
  // de lunas solo queda si todas lo son).
  const lecturas = new Map<Coche, LecturaFranquicia>();
  const ahora = new Date().toISOString();
  for (const f of fichas) {
    const matricula = limpiarMatricula(f.matriculaPeritar || f.matriculaPoliza);
    // Sin matrícula no hay coche que identificar.
    if (!matricula) {
      avisos.push(`Carátula sin matrícula (expediente ${f.expediente || '?'})`);
      continue;
    }
    // Fecha de entrada: «Fecha para peritar» y, si falta, «F. recepción».
    const bruta = f.fechaPeritar || f.fechaRecepcion;
    const fecha = bruta ? leerFechaEscrita(bruta.replace(/\./g, '/'), referencia) : '';
    if (fecha === null) avisos.push(`Fecha no entendida en ${matricula}: «${bruta}»`);
    const entrada = fecha ?? '';
    const siniestros = f.expediente ? [f.expediente] : [];
    // Franquicia que dice esta carátula.
    const franquicia = leerFranquicia(f.lineas.join('\n'));
    // ¿Ya había una carátula de este coche?
    const previo = porMatricula.get(matricula);
    if (previo) {
      previo.siniestros = unirSiniestros(previo.siniestros, siniestros);
      if (entrada && (!previo.fechaEntrada || entrada < previo.fechaEntrada)) previo.fechaEntrada = entrada;
      if (!previo.modelo) previo.modelo = modeloDe(f);
      // Varios siniestros: ver juntarLecturas (datos/franquicia.ts).
      lecturas.set(previo, juntarLecturas(lecturas.get(previo)!, franquicia));
      sumarPiezas(previo, f.lineas);
      continue;
    }
    // Taller (o «SIN TALLER»), con su teléfono si lo trae.
    const nombre = f.taller || 'SIN TALLER';
    let taller = porNombre.get(nombre);
    if (!taller) {
      taller = { id: crearId('t'), nombre, telefono: f.telefono };
      porNombre.set(nombre, taller);
      talleres.push(taller);
    } else if (f.telefono) taller.telefono = anadirTelefonos(taller.telefono, f.telefono.split(' / '));
    const coche: Coche = {
      id: crearId('c'),
      tallerId: taller.id,
      siniestros,
      modelo: modeloDe(f),
      matricula,
      taxiDiaLibre: '',
      fechaEntrada: entrada,
      fechaCita: '',
      estado: '',
      observaciones: '',
      creado: ahora,
    };
    lecturas.set(coche, franquicia);
    sumarPiezas(coche, f.lineas);
    coches.push(coche);
    porMatricula.set(matricula, coche);
  }
  // Con todas las carátulas leídas, cada coche se queda con su franquicia.
  for (const [coche, lectura] of lecturas) Object.assign(coche, aplicarLectura(coche, lectura).coche);
  // Páginas de cada carátula con matrícula. Una hoja que repite «EXPEDIENTE:» sin matrícula (continuación)
  // se suma a la carátula de ese mismo expediente.
  const paginasCaratula = fichas
    .map((f) => ({ matricula: limpiarMatricula(f.matriculaPeritar || f.matriculaPoliza), siniestro: f.expediente, paginas: f.paginas }))
    .filter((f) => f.matricula && f.paginas.length);
  for (const f of fichas) {
    if (f.matriculaPeritar || f.matriculaPoliza || !f.expediente) continue;
    const suya = paginasCaratula.find((p) => p.siniestro === f.expediente);
    if (suya) suya.paginas = [...new Set([...suya.paginas, ...f.paginas])].sort((a, b) => a - b);
  }
  return { talleres, coches, avisos, caratulas: fichas.length, ...(paginasCaratula.length ? { paginasCaratula } : null) };
}
