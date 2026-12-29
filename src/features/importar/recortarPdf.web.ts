// =============================================================================
// IMPORTAR · RECORTAR PÁGINAS DE UN PDF (VERSIÓN WEB)
// -----------------------------------------------------------------------------
// Con pdf-lib se hace un PDF nuevo que solo tiene las páginas pedidas (las de la
// carátula de un coche). Todo ocurre en el propio dispositivo. Como pdf.js, la
// librería se carga solo cuando hace falta. No usa eval (la CSP no lo permite).
// Un PDF cifrado no se puede recortar: falla, y quien llama adjunta el PDF entero.
// =============================================================================

// Devuelve los bytes de un PDF con solo esas páginas (empiezan en 0), en ese orden.
export async function recortarPdf(bytes: Uint8Array, paginas: number[]): Promise<Uint8Array> {
  // Se usa el paquete ya empaquetado de pdf-lib (un solo archivo, sin dependencias): la versión por
  // módulos importa «tslib» de una forma que el empaquetador de la web no resuelve y falla al cargar.
  const { PDFDocument } = await import('pdf-lib/dist/pdf-lib.esm.min.js');
  const origen = await PDFDocument.load(bytes);
  const nuevo = await PDFDocument.create();
  for (const pagina of await nuevo.copyPages(origen, paginas)) nuevo.addPage(pagina);
  return nuevo.save();
}
