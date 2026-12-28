// =============================================================================
// LA NOTA RÁPIDA QUE SE ESTÁ ESCRIBIENDO
// -----------------------------------------------------------------------------
// La nota que se escribe en la propia fila se guarda AQUÍ y no dentro de la
// fila. Motivo: si la fila se vuelve a crear a mitad de escritura (la
// sincronización mueve el coche de taller o de apartado, cambia el ancho de la
// ventana...), lo escrito se perdía, el campo desaparecía y las teclas
// siguientes caían en la app («n» abría un coche nuevo). Así, la fila nueva
// vuelve a mostrar el campo, con el foco y con lo que se llevaba escrito.
// También sirve para saber que NO hay que abrir el expediente con un clic que
// en realidad era para salir de la nota (o para seleccionar su texto).
// =============================================================================

import { create } from 'zustand';

// Tiempo tras salir de la nota en el que un clic en la fila todavía se ignora.
export const MS_TRAS_NOTA = 600;

interface Edicion {
  cocheId: string | null; // Coche cuya nota se escribe (null = ninguna).
  borrador: string; // Lo que se lleva escrito.
  original: string; // Lo último guardado: si no cambia, no se guarda (así no se pisa lo que llegue de internet).
  salida: number; // Momento en que se salió de la última nota.
}

export const useNotaEnEdicion = create<Edicion>(() => ({ cocheId: null, borrador: '', original: '', salida: 0 }));

// Empieza a escribir la nota de un coche.
export function empezarNota(cocheId: string, valor: string): void {
  useNotaEnEdicion.setState({ cocheId, borrador: valor, original: valor });
}

// Cambia lo escrito.
export function escribirNota(borrador: string): void {
  useNotaEnEdicion.setState({ borrador });
}

// Devuelve el texto que hay que guardar (o null si no ha cambiado), sin dejar de editar.
export function apuntarNota(cocheId: string): string | null {
  const { cocheId: actual, borrador, original } = useNotaEnEdicion.getState();
  if (actual !== cocheId || borrador.trim() === original.trim()) return null;
  useNotaEnEdicion.setState({ original: borrador });
  return borrador;
}

// Termina de escribir. Con guardar=true devuelve el texto que hay que guardar (o null si no ha cambiado).
export function terminarNota(cocheId: string, guardar: boolean, ahora = Date.now()): string | null {
  if (useNotaEnEdicion.getState().cocheId !== cocheId) return null;
  const texto = guardar ? apuntarNota(cocheId) : null;
  useNotaEnEdicion.setState({ cocheId: null, borrador: '', original: '', salida: ahora });
  return texto;
}

// ¿Hay que ignorar ahora un clic en una fila? (se está escribiendo una nota o se acaba de salir de ella).
export function filaBloqueada(ahora = Date.now()): boolean {
  const { cocheId, salida } = useNotaEnEdicion.getState();
  return cocheId !== null || ahora - salida < MS_TRAS_NOTA;
}
