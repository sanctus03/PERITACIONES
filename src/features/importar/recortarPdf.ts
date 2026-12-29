// =============================================================================
// IMPORTAR · RECORTAR PÁGINAS DE UN PDF (VERSIÓN iOS Y ANDROID)
// -----------------------------------------------------------------------------
// Solo se usa en la web (ver recortarPdf.web.ts): en la app nativa ni se leen
// PDFs ni se adjuntan documentos.
// =============================================================================

// Siempre falla con un mensaje claro.
export async function recortarPdf(_bytes: Uint8Array, _paginas: number[]): Promise<Uint8Array> {
  throw new Error('Recortar PDFs solo está disponible en la web app.');
}
