// =============================================================================
// RECUPERAR CERRADOS DE UNA COPIA ANTIGUA
// -----------------------------------------------------------------------------
// Antes de la 1.9.0 los coches cerrados se borraban. Con una copia (o un Excel)
// antiguo se pueden recuperar: los coches de ese archivo que ya no están en la
// lista ni en «Cerrados» pasan a «Cerrados». Nada más cambia en los datos.
// Esta función es pura: solo calcula qué coches se añadirían (el almacén los
// guarda y la ventana los enseña antes de aplicarlos).
// =============================================================================

import { crearId, emparejarTaller, fechaIso, hoy, limpiarMatricula, normalizar } from './calculos';
import type { Coche, Datos, Taller } from './tipos';

// Clave para saber si dos coches son el mismo: la matrícula; si no tiene, modelo + siniestros. Vacía = no se puede identificar.
export function claveCoche(coche: Pick<Coche, 'matricula' | 'modelo' | 'siniestros'>): string {
  const matricula = limpiarMatricula(coche.matricula ?? '');
  if (matricula) return `P:${matricula}`;
  const modelo = normalizar(coche.modelo);
  const siniestros = (coche.siniestros ?? []).map((s) => normalizar(s)).sort().join(',');
  return modelo || siniestros ? `M:${modelo}|${siniestros}` : '';
}

// Taller actual que corresponde a un nombre del archivo (mismo nombre o mismas palabras significativas), o undefined.
function buscarTaller(nombre: string, actuales: Taller[]): Taller | undefined {
  if (!normalizar(nombre)) return undefined;
  const exacto = actuales.find((t) => normalizar(t.nombre) === normalizar(nombre));
  if (exacto) return exacto;
  const id = emparejarTaller(nombre, actuales);
  return actuales.find((t) => t.id === id);
}

// Coches que pasarían a «Cerrados»: los del archivo (lista y cerrados) cuya clave no está en los datos actuales.
// «fechaOrigen» (AAAA-MM-DD, opcional): fecha del archivo; los que no traen fecha de cierre se cierran ese día (o hoy, si el archivo no tiene fecha).
export function planificarRecuperacion(actual: Datos, origen: Datos, fechaOrigen?: string): Coche[] {
  // Claves que ya existen (lista y cerrados): no se repiten.
  const vistas = new Set<string>();
  for (const c of [...actual.coches, ...(actual.cerrados ?? [])]) {
    const clave = claveCoche(c);
    if (clave) vistas.add(clave);
  }
  const nombresOrigen = new Map(origen.talleres.map((t) => [t.id, t.nombre]));
  const resultado: Coche[] = [];
  for (const c of [...origen.coches, ...(origen.cerrados ?? [])]) {
    const clave = claveCoche(c);
    if (!clave || vistas.has(clave)) continue;
    // Se marca como vista para no repetirlo si el archivo lo trae dos veces.
    vistas.add(clave);
    // Taller: el actual con ese nombre; si no lo hay, solo se guarda el nombre (no se crea ningún taller).
    const nombre = nombresOrigen.get(c.tallerId) ?? '';
    const taller = buscarTaller(nombre, actual.talleres);
    const { tallerId: _t, fechaCierre, nombreTaller: _n, id: _i, ...resto } = c;
    resultado.push({
      ...resto,
      id: crearId('c'),
      tallerId: taller?.id ?? '',
      siniestros: [...(c.siniestros ?? [])],
      // Si el archivo ya sabía cuándo se cerró, se respeta; si no, el día del archivo (o hoy). Se puede cambiar en «Cerrados».
      fechaCierre: fechaCierre || fechaOrigen || fechaIso(hoy()),
      ...(!taller && nombre ? { nombreTaller: nombre } : null),
    });
  }
  return resultado;
}
