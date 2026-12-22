// =============================================================================
// COPIA DE SEGURIDAD · GUARDAR Y ABRIR ARCHIVOS (VERSIÓN iOS Y ANDROID)
// -----------------------------------------------------------------------------
// Expo usa este archivo en la app nativa (Expo Go o app instalada). La versión
// del navegador está en archivos.web.ts.
//   - Guardar: abre el menú "Compartir" del móvil con el contenido de la copia.
//   - Recuperar: de momento solo está disponible en la versión web.
// =============================================================================

// Share abre el menú "Compartir" del sistema.
import { Share } from 'react-native';

// En la app nativa todavía no se puede elegir un archivo para recuperar una copia.
export const PUEDE_RECUPERAR = false;

// Resultado de intentar guardar la copia.
export type ResultadoGuardar = 'compartido' | 'descargado' | 'cancelado';

// Comparte el texto de la copia con el menú "Compartir" del móvil.
export async function guardarArchivo(nombre: string, texto: string, _tipo = 'application/json'): Promise<ResultadoGuardar> {
  // Abrimos el menú con el texto de la copia y su nombre como título.
  const resultado = await Share.share({ message: texto, title: nombre });
  // Si el usuario cerró el menú, lo indicamos; si no, se compartió.
  return resultado.action === Share.dismissedAction ? 'cancelado' : 'compartido';
}

// En la app nativa no hay descargas automáticas: no hace nada (la copia de antes de
// sincronizar queda guardada dentro de la app).
export async function descargarArchivo(_nombre: string, _texto: string, _tipo = 'application/json'): Promise<void> {}

// En la app nativa no hay selector de archivos (devuelve siempre null).
export async function elegirArchivo(): Promise<string | null> {
  // No hay archivo elegido.
  return null;
}

// Archivo elegido: su nombre y su contenido en bytes.
export interface ArchivoBinario {
  nombre: string; // Nombre del archivo.
  bytes: Uint8Array; // Contenido.
  modificado?: string; // Día en que se modificó por última vez (AAAA-MM-DD), si se sabe.
}

// En la app nativa no hay selector de archivos (devuelve siempre null).
export async function elegirArchivoBinario(_accept: string): Promise<ArchivoBinario | null> {
  // No hay archivo elegido.
  return null;
}
