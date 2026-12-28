// =============================================================================
// ATAJOS DE UNA SOLA TECLA: CUÁNDO SE HACE CASO
// -----------------------------------------------------------------------------
// «n» (coche nuevo), «t» (taller nuevo) y «/» (buscar) no deben saltar si se
// estaba escribiendo: cuando un campo pierde el foco sin querer, las teclas
// siguientes caen en la app. Regla sencilla: solo valen tras un rato de calma,
// sin teclear nada y sin acabar de salir de un campo. Cada tecla reinicia la
// cuenta, así que seguir escribiendo «al aire» nunca abre nada.
// =============================================================================

// Milisegundos de calma que hacen falta.
export const MS_CALMA = 1500;

export function crearGuardaAtajos(ms = MS_CALMA) {
  let ultima = -Infinity; // Última tecla escrita o salida de un campo.
  return {
    // Se acaba de salir de un campo de texto.
    salioDeCampo(ahora: number): void {
      ultima = ahora;
    },
    // Tecla pulsada fuera de un campo: ¿puede actuar como atajo?
    tecla(ahora: number): boolean {
      const vale = ahora - ultima >= ms;
      ultima = ahora;
      return vale;
    },
  };
}
