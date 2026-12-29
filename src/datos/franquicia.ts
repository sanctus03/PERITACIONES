// =============================================================================
// FRANQUICIA: LEERLA DEL TEXTO DE UNA CARÁTULA Y APLICARLA A UN COCHE
// -----------------------------------------------------------------------------
// Funciones puras (no leen archivos ni guardan nada). En las carátulas:
//   - «Cobertura: Todo riesgo con franquicia (300 EUR)» (a veces partida en dos
//     líneas) o «Todo riesgo sin franquicia»; y «Franquicias: Daños materiales: 300€».
//   - La aceptación va en las observaciones: «FQ ACEPTADA», «ACEPTA FRANQUICIA»...
//   - «No aplicar franquicia» = no hay que cobrarla.
//   - «Pendiente de aceptar...» NO es aceptada.
//   - LUNAS (santiago, 29-12): si TODOS los daños declarados son de lunas, la franquicia queda
//     aceptada «por cobertura lunas». Salvo la luna del techo y salvo que sea un robo.
// Regla de oro: un PDF puede MARCAR cosas, nunca desmarcarlas.
// =============================================================================

import type { Coche } from './tipos';

// Lo que se entiende de un texto.
export interface LecturaFranquicia {
  franquicia?: number | 'sin'; // Importe en €, 'sin', o ausente si no lo dice.
  aceptada: boolean;
  noAplica: boolean;
  coberturaLunas: boolean; // Solo daños de lunas cubiertos: no se cobra franquicia.
}

// Los cuatro campos de un coche.
export type CamposFranquicia = Pick<Coche, 'franquicia' | 'franquiciaAceptada' | 'franquiciaNoAplica' | 'franquiciaCoberturaLunas'>;

// Sin acentos y en mayúsculas.
function plano(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}

// «1.200», «300,50» → número.
export function leerImporte(texto: string): number | null {
  const limpio = texto.trim().replace(/\s*(€|EUR)$/i, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  return /^\d+(\.\d+)?$/.test(limpio) ? Number(limpio) : null;
}

// Primera columna de una línea (las columnas van separadas por 3 o más espacios).
const primeraColumna = (linea: string) => linea.trim().split(/\s{3,}/)[0] ?? '';

// Importe o «sin» según la «Cobertura:» y, si no, la línea «Franquicias:».
function leerCobertura(lineas: string[]): number | 'sin' | undefined {
  for (let i = 0; i < lineas.length; i++) {
    const resto = /COBERTURA\s*:\s*(.*)$/.exec(lineas[i])?.[1];
    if (resto === undefined) continue;
    let cobertura = primeraColumna(resto);
    // Partida en dos líneas: «Todo riesgo con» / «franquicia (300 EUR)».
    if (/\b(CON|SIN|RIESGO)$/.test(cobertura)) cobertura += ` ${primeraColumna(lineas[i + 1] ?? '')}`;
    if (/SIN\s+FRANQUICIA/.test(cobertura)) return 'sin';
    const importe = leerImporte(/FRANQUICIA\s*\(?\s*([\d.,]+)\s*(?:EUR|€)/.exec(cobertura)?.[1] ?? '');
    if (importe !== null) return importe;
  }
  // «Franquicias: Daños materiales: 300€».
  for (const linea of lineas) {
    const importe = leerImporte(/FRANQUICIAS\s*:.*?(\d[\d.,]*)\s*(?:€|EUR)/.exec(linea)?.[1] ?? '');
    if (importe !== null) return importe;
  }
  return undefined;
}

// «No aplicar franquicia», «no se aplica la franquicia»...
const RE_NO_APLICA = /\bNO\s+(?:SE\s+|HAY\s+QUE\s+)?APLI(?:CA|CAR|CARA|QUE|CAMOS)\s+(?:LA\s+)?(?:FRANQUICIA|FQ)\b/;
// Formas de decir que está aceptada. «ACEPTAR» (pedirlo) no cuenta.
// santiago (23-12): «reclamación aceptada» (p. ej. «reclamación aceptada. peritar con compromiso») también es
// franquicia aceptada, la diga quien la diga (el usuario que firma el comentario cambia).
const RE_ACEPTADA = /\b(?:FRANQUICIA|FQ)\s+ACEPTADA\b|\bACEPTA(?:DA|N)?\s+(?:LA\s+)?(?:FRANQUICIA|FQ)\b|\bRECLAMACION\s+ACEPTADA\b|\bACEPTAMOS\s+(?:LA\s+)?RECLAMACION\b/;
// Si antes, en la misma frase, pone esto, no está aceptada.
const RE_DUDA = /\b(?:PENDIENTE|NO|SIN|HASTA|CONFIRMAR|CONFIRME|PREGUNTAR|SABER)\b|¿/;

// ---------------------------------------------------------------------------
// COBERTURA DE LUNAS
// ---------------------------------------------------------------------------

// Palabras de una pieza que es un cristal del coche (palabras enteras: «ELEVALUNAS» no es una luna).
const RE_PIEZA_LUNA = /\b(?:LUNAS?|LUNETAS?|PARABRISAS|CRISTAL(?:ES)?|VENTANILLAS?|VIDRIOS?)\b/;
// Cristales que no son lunas (salvo que la carátula los ponga en la zona «Lunas»).
const RE_OTRO_CRISTAL = /\b(?:FAROS?|PILOTOS?|RETROVISOR(?:ES)?|ESPEJOS?)\b/;
// Zona «(Lunas)» al final del daño.
const RE_ZONA_LUNAS = /\(\s*LUNAS?\s*\)\s*$/;
// Cualquier daño en el techo (techo solar, panorámico, luna de techo...) queda fuera de la cobertura.
const RE_TECHO = /\bTECHO\b/;
// Palabras de robo («ROBO», «HURTO», «SUSTRACCIÓN» y sus verbos: «le han robado»...).
const RE_ROBO = /\b(?:ROB(?:O|OS|AD\w*|AR\w*)|HURT(?:O|OS|AD\w*|AR\w*)|SUSTRACCION(?:ES)?|SUSTRAID\w*|SUSTRAJ\w*)\b/;

// Los daños declarados: desde «Daños declarados:» hasta «Vehículo:» (recibe las líneas ya en «plano»).
function danosDeclarados(lineas: string[]): string[] {
  const inicio = lineas.findIndex((l) => /DANOS\s+DECLARADOS\s*:/.test(l));
  if (inicio < 0) return [];
  const danos: string[] = [];
  for (let i = inicio; i < lineas.length; i++) {
    const linea = i === inicio ? lineas[i].replace(/^.*DANOS\s+DECLARADOS\s*:/, '') : lineas[i];
    if (i > inicio && /^\s*VEHICULO\s*:/.test(linea)) break;
    // Puede haber dos daños en la misma línea, en columnas.
    danos.push(...linea.split(/(?<=\))\s{3,}/).map((d) => d.trim()).filter(Boolean));
  }
  return danos;
}

// Las líneas de un apartado: desde cada línea que case con «inicio» hasta la que case con «fin».
function apartado(lineas: string[], inicio: RegExp, fin: RegExp): string[] {
  const salida: string[] = [];
  let dentro = false;
  for (const linea of lineas) {
    if (dentro && fin.test(linea)) dentro = false;
    if (inicio.test(linea)) dentro = true;
    if (dentro) salida.push(linea);
  }
  return salida;
}

// ¿Habla de robo? SOLO se mira la versión del accidente, las observaciones y los daños declarados:
// «Garantías:» siempre pone ROBO y la tabla «Frecuencia» son siniestros anteriores.
function esRobo(lineas: string[], danos: string[]): boolean {
  const version = apartado(lineas, /VERSION DEL ACCIDENTE/, /VERSION AMISTOSA|LESIONADOS|FRECUENCIA|GARANTIAS\s*:|DANOS VEHICULO|DANOS DECLARADOS/);
  const observaciones = apartado(lineas, /OBSERVACIONES\s*:/, /AVISO SOBRE EL TALLER|POLIZA\s*:|FRANQUICIAS\s*:|GARANTIAS\s*:|VERSION DEL ACCIDENTE|FRECUENCIA/);
  // Se juntan con espacios porque una frase puede partirse en varias líneas.
  return [version, observaciones, danos].some((trozo) => RE_ROBO.test(trozo.join(' ')));
}

// ¿Es un siniestro de lunas cubierto? (no se cobra franquicia).
function esLunaCubierta(lineas: string[]): boolean {
  const danos = danosDeclarados(lineas);
  if (!danos.length) return false;
  // Todos de lunas (con otro daño de carrocería mezclado, funcionamiento normal) y ninguno del techo.
  const todosLunas = danos.every((d) => RE_ZONA_LUNAS.test(d) || (RE_PIEZA_LUNA.test(d) && !RE_OTRO_CRISTAL.test(d)));
  return todosLunas && !danos.some((d) => RE_TECHO.test(d)) && !esRobo(lineas, danos);
}

// Lee la franquicia de un texto (las líneas separadas por saltos de línea).
export function leerFranquicia(texto: string): LecturaFranquicia {
  const lineas = plano(texto).split(/\r?\n/);
  // Las frases pueden partirse en varias líneas: se juntan y se separan por puntos.
  const frases = lineas
    .join(' ')
    .replace(/\s+/g, ' ')
    .replace(/\bPEND\./g, 'PENDIENTE ')
    .replace(/\bDICE\s*:/g, '.')
    .split(/[.;!?]/);
  const aceptada = frases.some((frase) => {
    const hallazgo = RE_ACEPTADA.exec(frase);
    return !!hallazgo && !RE_DUDA.test(frase.slice(0, hallazgo.index));
  });
  const noAplica = frases.some((frase) => RE_NO_APLICA.test(frase));
  const franquicia = leerCobertura(lineas);
  return { ...(franquicia !== undefined ? { franquicia } : null), aceptada, noAplica, coberturaLunas: esLunaCubierta(lineas) };
}

// Junta dos lecturas del mismo coche (varios siniestros): un importe gana a «sin», el mayor; las marcas se suman.
// Menos la de lunas: solo queda si TODAS las carátulas son de lunas cubiertas. («aceptada» es lo que dice
// el texto, así que la cobertura de una luna no da por aceptada la franquicia de otro siniestro).
export function juntarLecturas(a: LecturaFranquicia, b: LecturaFranquicia): LecturaFranquicia {
  const importes = [a.franquicia, b.franquicia].filter((f): f is number => typeof f === 'number');
  const franquicia = importes.length ? Math.max(...importes) : (a.franquicia ?? b.franquicia);
  return { ...(franquicia !== undefined ? { franquicia } : null), aceptada: a.aceptada || b.aceptada, noAplica: a.noAplica || b.noAplica, coberturaLunas: a.coberturaLunas && b.coberturaLunas };
}

// Lectura → campos de un coche (solo lo que hay).
export function camposDeLectura(l: LecturaFranquicia): CamposFranquicia {
  return {
    ...(l.franquicia !== undefined ? { franquicia: l.franquicia } : null),
    ...(l.aceptada || l.coberturaLunas ? { franquiciaAceptada: true } : null),
    ...(l.coberturaLunas ? { franquiciaCoberturaLunas: true } : null),
    ...(l.noAplica ? { franquiciaNoAplica: true } : null),
  };
}

// Aplica una lectura a un coche sin desmarcar nada. «cambiado» dice si ha cambiado algo.
export function aplicarLectura<T extends CamposFranquicia>(coche: T, lectura: LecturaFranquicia): { coche: T; cambiado: boolean } {
  const nuevo = { ...coche, ...camposDeLectura(lectura) };
  const cambiado =
    nuevo.franquicia !== coche.franquicia ||
    !!nuevo.franquiciaAceptada !== !!coche.franquiciaAceptada ||
    !!nuevo.franquiciaNoAplica !== !!coche.franquiciaNoAplica ||
    !!nuevo.franquiciaCoberturaLunas !== !!coche.franquiciaCoberturaLunas;
  return { coche: cambiado ? nuevo : coche, cambiado };
}

// «300 €», «300,5 €».
export const textoImporte = (importe: number) => `${String(importe).replace('.', ',')} €`;

// Texto corto del estado (botón de la fila, mensajes y CSV). '' = no se sabe nada.
export function textoFranquicia(c: CamposFranquicia): string {
  const importe = typeof c.franquicia === 'number' ? textoImporte(c.franquicia) : '';
  if (c.franquiciaAceptada) return `${importe} aceptada${c.franquiciaCoberturaLunas ? ' por cobertura lunas' : ''}`.trim();
  if (c.franquiciaNoAplica) return `${importe} no se aplica`.trim();
  return c.franquicia === 'sin' ? 'sin franquicia' : importe;
}
