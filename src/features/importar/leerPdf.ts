// =============================================================================
// IMPORTAR · LEER UN PDF (VERSIÓN iOS Y ANDROID)
// -----------------------------------------------------------------------------
// Leer PDFs usa la librería pdf.js, que solo se incluye en la web app. La
// versión del navegador está en leerPdf.web.ts.
// =============================================================================

// Tipos de la página.
import type { PaginaPdf } from './interpretarPdf';

// En la app nativa no se pueden leer PDFs.
export const PUEDE_LEER_PDF = false;

// Siempre falla con un mensaje claro.
export async function leerPdfBytes(_bytes: Uint8Array): Promise<PaginaPdf[]> {
  // Mensaje para el usuario.
  throw new Error('Leer PDFs solo está disponible en la web app. Importa el archivo en .xlsx, .ods o .csv.');
}
