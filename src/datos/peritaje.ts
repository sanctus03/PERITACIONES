// =============================================================================
// PERITAJE: PIEZAS DAÑADAS PARA LA VALORACIÓN DE DAÑOS
// -----------------------------------------------------------------------------
// Funciones puras (no leen archivos ni guardan nada). De cada pieza se apunta
// solo el nombre, la zona, las horas de reparación y la pintura (leve, media o
// fuerte). Sin precios ni horas de pintura.
// Las carátulas traen un apartado «Daños declarados:» (hasta «Vehículo:») con una
// o dos piezas por línea, en columnas y con la forma «PIEZA (Zona)». De él salen
// las piezas; nunca nada de personas.
// Regla: la carátula solo AÑADE piezas, nunca borra ni cambia las que ya hay.
// =============================================================================

import { crearId, normalizar } from './calculos';
import { PINTURAS, type PiezaPeritaje } from './tipos';

// Lo que una carátula sabe de una pieza (sin id todavía).
export type PiezaLeida = Pick<PiezaPeritaje, 'pieza' | 'zona'>;

// Como mucho, estas piezas por coche.
const MAXIMO_PIEZAS = 200;

// Los daños declarados: desde «Daños declarados:» hasta «Vehículo:». Sirve con las líneas tal cual
// salen del PDF o ya en mayúsculas sin acentos (así las usa la franquicia para las lunas).
export function danosDeclarados(lineas: string[]): string[] {
  const inicio = lineas.findIndex((l) => /DA[NÑ]OS\s+DECLARADOS\s*:/i.test(l));
  if (inicio < 0) return [];
  const danos: string[] = [];
  for (let i = inicio; i < lineas.length; i++) {
    const linea = i === inicio ? lineas[i].replace(/^.*DA[NÑ]OS\s+DECLARADOS\s*:/i, '') : lineas[i];
    if (i > inicio && /^\s*VEH[IÍ]CULO\s*:/i.test(linea)) break;
    // Puede haber dos daños en la misma línea, en columnas.
    danos.push(...linea.split(/(?<=\))\s{3,}/).map((d) => d.trim()).filter(Boolean));
  }
  return danos;
}

// ¿Son la misma pieza? Mismo nombre y misma zona (o a una de las dos le falta la zona).
export function mismaPieza(a: PiezaLeida, b: PiezaLeida): boolean {
  if (normalizar(a.pieza) !== normalizar(b.pieza)) return false;
  return !a.zona || !b.zona || normalizar(a.zona) === normalizar(b.zona);
}

// Las piezas de UNA carátula (recibe sus líneas): sin vacíos, sin «DESCONOCIDOS» y sin repetir.
export function piezasDeCaratula(lineas: string[]): PiezaLeida[] {
  // Lo del vehículo contrario no es de este coche.
  const fin = lineas.findIndex((l) => /^\s*Veh.culo Contrario\b/.test(l));
  const propias = (fin < 0 ? lineas : lineas.slice(0, fin)).map((l) => l.normalize('NFC'));
  const piezas: PiezaLeida[] = [];
  // Una columna sin zona (p. ej. «DESCONOCIDOS») puede venir pegada a la siguiente: se separa.
  for (const dano of danosDeclarados(propias).flatMap((d) => d.split(/\s{3,}(?!\()/))) {
    // Solo cuenta la forma «PIEZA (Zona)»: así no se cuelan encabezados ni otros textos.
    const trozos = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(dano.trim());
    if (!trozos) continue;
    const pieza = trozos[1].trim().replace(/\s+/g, ' ').toUpperCase();
    const zona = trozos[2].trim().replace(/\s+/g, ' ');
    if (!pieza || normalizar(pieza).startsWith('DESCONOCID')) continue;
    const leida: PiezaLeida = { pieza, ...(zona && !normalizar(zona).startsWith('DESCONOCID') ? { zona } : null) };
    if (!piezas.some((p) => mismaPieza(p, leida))) piezas.push(leida);
  }
  return piezas;
}

// Añade a «actuales» las piezas que no estén ya (con su id). Si no hay ninguna nueva, devuelve la misma lista.
// Lo que ya había no se toca.
export function anadirPiezas(actuales: PiezaPeritaje[], nuevas: PiezaLeida[]): PiezaPeritaje[] {
  const lista = [...actuales];
  for (const nueva of nuevas) {
    if (lista.length >= MAXIMO_PIEZAS || lista.some((p) => mismaPieza(p, nueva))) continue;
    lista.push({ id: crearId('p'), pieza: nueva.pieza, ...(nueva.zona ? { zona: nueva.zona } : null) });
  }
  return lista.length === actuales.length ? actuales : lista;
}

// Revisa una lista de piezas (de una copia o de quien guarda): descarta lo mal formado (sin id, sin
// nombre o con id repetido) y los campos que no valen.
export function limpiarPeritaje(valor: unknown): PiezaPeritaje[] {
  if (!Array.isArray(valor)) return [];
  const lista: PiezaPeritaje[] = [];
  const ids = new Set<string>();
  const texto = (v: unknown, maximo: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, maximo) : '');
  for (const bruta of valor as Record<string, unknown>[]) {
    const id = texto(bruta?.id, 100);
    const pieza = texto(bruta?.pieza, 200).toUpperCase();
    if (!id || !pieza || ids.has(id) || lista.length >= MAXIMO_PIEZAS) continue;
    ids.add(id);
    const zona = texto(bruta.zona, 100);
    const horas = bruta.horas;
    const pintura = PINTURAS.find((p) => p === bruta.pintura);
    lista.push({
      id,
      pieza,
      ...(zona ? { zona } : null),
      ...(typeof horas === 'number' && Number.isFinite(horas) && horas >= 0 && horas <= 10000 ? { horas } : null),
      ...(pintura ? { pintura } : null),
    });
  }
  return lista;
}

// Horas escritas («1,5», «2») → número. Vacío → undefined (sin horas). Si no se entiende → null.
export function leerHoras(texto: string): number | undefined | null {
  const limpio = texto.trim().replace(',', '.');
  if (!limpio) return undefined;
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(limpio)) return null;
  const horas = Number(limpio);
  return horas <= 10000 ? horas : null;
}

// Horas como se leen: con coma decimal.
export const textoHoras = (horas: number) => String(horas).replace('.', ',');

// Suma de las horas apuntadas (redondeada, para que 0,1 + 0,2 sea 0,3).
export function totalHoras(piezas: { horas?: number }[]): number {
  return Math.round(piezas.reduce((suma, p) => suma + (p.horas ?? 0), 0) * 100) / 100;
}

// Texto de la cabecera plegada: «Peritaje · 3 piezas · 4,5 h».
export function resumenPeritaje(piezas: { horas?: number }[]): string {
  if (!piezas.length) return 'Peritaje';
  const horas = totalHoras(piezas);
  return `Peritaje · ${piezas.length} ${piezas.length === 1 ? 'pieza' : 'piezas'}${horas ? ` · ${textoHoras(horas)} h` : ''}`;
}
