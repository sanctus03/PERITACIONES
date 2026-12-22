// =============================================================================
// UNA PASADA DE SINCRONIZACIÓN
// -----------------------------------------------------------------------------
// La lógica de "leer internet, mezclar, subir y aplicar", separada de Supabase
// y del almacén para poder probarla. Reglas importantes:
//   - El equipo solo se cambia DESPUÉS de que internet haya aceptado la subida;
//     lo que se escriba mientras tanto se conserva.
//   - La subida es con "bloqueo optimista": solo vale si nadie ha subido otra
//     versión entre medias; si no, se vuelve a empezar (máximo 3 veces).
//   - La primera vez (sin base), antes de subir o cambiar nada se hace una
//     copia de lo que hay en el equipo.
// =============================================================================

// Mezcla pura.
import { mezclar, mismosDatos, sinDatos, unirPrimeraVez } from './mezcla';
// Tipos.
import type { Datos } from '@/datos/tipos';

// Intentos antes de rendirse.
export const MAXIMO_INTENTOS = 3;

// La fila de internet.
export interface Fila {
  contenido: Datos;
  version: number;
}

// Lo que hace falta saber hacer con internet (lo implementa nube.ts).
export interface Remoto {
  leer: () => Promise<Fila | null>; // null = este usuario aún no tiene fila.
  insertar: (contenido: Datos) => Promise<boolean>; // Crea la versión 1. false = ya había fila.
  actualizar: (contenido: Datos, versionEsperada: number) => Promise<boolean>; // false = otro subió antes.
}

// Lo último sincronizado.
export interface Marca {
  version: number;
  base: Datos;
}

// Qué hacer la primera vez si hay datos en los dos lados.
export type Decision = 'internet' | 'juntar';

export type Resultado =
  | { tipo: 'ok'; marca: Marca }
  | { tipo: 'preguntar' } // Primera vez con datos distintos en los dos lados.
  | { tipo: 'cancelado' }; // Se ha salido de la cuenta a mitad.

interface Opciones {
  remoto: Remoto;
  marca: Marca | null;
  decision?: Decision;
  leerLocal: () => Datos;
  aplicarLocal: (datos: Datos) => void;
  vigente: () => boolean; // ¿Sigue siendo la misma cuenta?
  copiaPrevia?: (datos: Datos) => Promise<void>; // Copia de seguridad de la primera vez. Si falla, no se sigue.
}

// Sincroniza una vez. Los errores de internet salen como excepción.
export async function sincronizarUna({ remoto, marca, decision, leerLocal, aplicarLocal, vigente, copiaPrevia }: Opciones): Promise<Resultado> {
  for (let intento = 0; intento < MAXIMO_INTENTOS; intento++) {
    const fila = await remoto.leer();
    if (!vigente()) return { tipo: 'cancelado' };
    // Foto de lo que hay ahora en el equipo.
    let foto = leerLocal();
    // ¿Primera vez con esta cuenta y hay datos? Copia antes de tocar nada (salvo si toca preguntar).
    const base = fila && marca && fila.version >= marca.version ? marca.base : null;
    const preguntar = !!fila && !base && !decision && !sinDatos(foto) && !sinDatos(fila.contenido) && !mismosDatos(foto, fila.contenido);
    if (!marca && !preguntar && !sinDatos(foto)) {
      await copiaPrevia?.(foto);
      if (!vigente()) return { tipo: 'cancelado' };
      foto = leerLocal();
    }
    // Sin fila en internet: se sube lo del equipo. (Nunca se interpreta como «se ha borrado todo».)
    if (!fila) {
      if (await remoto.insertar(foto)) return { tipo: 'ok', marca: { version: 1, base: foto } };
      continue;
    }
    // Primera vez con datos distintos en los dos lados: se pregunta.
    // (Si la versión de internet es menor que la conocida, la fila se ha vuelto a crear: «base» es null.)
    if (preguntar) return { tipo: 'preguntar' };
    const resultado =
      !base && decision === 'internet' ? fila.contenido : !base && decision === 'juntar' ? unirPrimeraVez(foto, fila.contenido) : mezclar(base, foto, fila.contenido);
    let version = fila.version;
    // Solo se sube si hay algo distinto de lo que ya está en internet.
    if (!mismosDatos(resultado, fila.contenido)) {
      if (!(await remoto.actualizar(resultado, version))) continue;
      version++;
    }
    if (!vigente()) return { tipo: 'cancelado' };
    // Lo que se haya cambiado en el equipo mientras se subía se respeta (se subirá en la siguiente pasada).
    const actual = leerLocal();
    const final = mezclar(foto, actual, resultado);
    if (!mismosDatos(final, actual)) aplicarLocal(final);
    return { tipo: 'ok', marca: { version, base: resultado } };
  }
  throw new Error('Otro equipo está guardando a la vez. Se volverá a intentar.');
}
