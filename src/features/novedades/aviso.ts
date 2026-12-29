// =============================================================================
// LÓGICA DEL AVISO DE NOVEDADES (funciones puras, con pruebas)
// -----------------------------------------------------------------------------
// La ventana cuenta las novedades de todas las versiones posteriores a la última
// que se cerró (ver notas.ts). Se abre sola en la web y en el programa de Windows
// (que se actualiza solo) cuando hay alguna pendiente. En el móvil no sale sola:
// allí se abre con el botón «Novedades».
// =============================================================================

// Lo que cuenta cada versión, de la más nueva a la más antigua.
import { NOTAS, type Nota } from './notas';

// Versión más nueva de la que habla la ventana: es la que se apunta al cerrarla.
export const VERSION_NOVEDADES = NOTAS[0].version;
// Clave donde se apunta la última versión cuyo aviso se ha cerrado.
export const CLAVE_NOVEDADES = 'peritar-novedades-vistas';
// Página de descargas del programa de Windows (siempre la última versión).
export const URL_DESCARGA = 'https://github.com/sanctus03/PERITACIONES/releases/latest';

// ¿Es el programa de Windows? Sirve la app con su propia dirección, «app://» (ver escritorio/main.js).
export function esProgramaWindows(protocolo: string): boolean {
  return protocolo === 'app:';
}

// Compara dos versiones «X.Y.Z» número a número (2.10.0 es mayor que 2.9.0).
// Devuelve negativo si a es anterior a b, positivo si es posterior y 0 si son iguales.
export function compararVersiones(a: string, b: string): number {
  const partesA = a.split('.').map(Number);
  const partesB = b.split('.').map(Number);
  for (let i = 0; i < Math.max(partesA.length, partesB.length); i++) {
    // Una parte que falta cuenta como 0.
    const diferencia = (partesA[i] ?? 0) - (partesB[i] ?? 0);
    if (diferencia !== 0) return diferencia;
  }
  return 0;
}

// Novedades que todavía no se han visto, de la más nueva a la más antigua.
// «vista» es lo guardado en CLAVE_NOVEDADES: si nunca se ha cerrado (null) o no
// se entiende, están pendientes todas.
export function novedadesPendientes(vista: string | null): Nota[] {
  if (vista === null || !/^\d+(\.\d+)*$/.test(vista)) return NOTAS;
  return NOTAS.filter((nota) => compararVersiones(nota.version, vista) > 0);
}

// ¿Hay que abrir el aviso solo?
export function debeMostrarAviso({ plataforma, vista }: {
  plataforma: string; // Platform.OS: 'web' (también el programa de Windows), 'ios' o 'android'.
  vista: string | null; // Lo guardado en CLAVE_NOVEDADES (null si nunca se ha cerrado).
}): boolean {
  return plataforma === 'web' && novedadesPendientes(vista).length > 0;
}
