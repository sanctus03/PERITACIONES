// =============================================================================
// IMPORTAR · RECONOCER EL TIPO DE ARCHIVO Y LEERLO
// -----------------------------------------------------------------------------
// Mira el contenido (no solo la extensión) para saber si es un .xlsx, un .xls, un .ods,
// un PDF o un CSV, y devuelve los talleres y coches encontrados.
// =============================================================================

// Interpretación de PDFs.
import { interpretarPaginasPdf } from './interpretarPdf';
// Lectura de PDFs (web o nativo).
import { leerPdfBytes } from './leerPdf';
// Excel antiguo (.xls).
import { leerXls } from './leerXls';
// Lectura de hojas.
import { decodificarTexto, elegirHojaYInterpretar, leerCsv, leerOds, leerXlsx, type ResultadoImportar } from './leerTabla';

// ¿Los bytes empiezan por estos?
function empiezaPor(bytes: Uint8Array, ...inicio: number[]): boolean {
  // Comparamos byte a byte.
  return inicio.every((b, i) => bytes[i] === b);
}

// Lee un archivo importado y devuelve lo que contiene.
export async function leerArchivoImportado(nombre: string, bytes: Uint8Array, referencia: Date): Promise<ResultadoImportar> {
  // Extensión en minúsculas.
  const extension = nombre.toLowerCase().split('.').pop() ?? '';
  // PDF: empieza por "%PDF".
  if (empiezaPor(bytes, 0x25, 0x50, 0x44, 0x46)) return interpretarPaginasPdf(await leerPdfBytes(bytes), referencia);
  // Excel antiguo (.xls): contenedor OLE (D0 CF 11 E0 A1 B1 1A E1).
  if (empiezaPor(bytes, 0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)) return elegirHojaYInterpretar(leerXls(bytes), referencia);
  // ZIP ("PK"): .xlsx u .ods según su extensión (y, si no cuadra, probamos el otro).
  if (empiezaPor(bytes, 0x50, 0x4b)) {
    // Orden de prueba.
    const lectores = extension === 'ods' ? [leerOds, leerXlsx] : [leerXlsx, leerOds];
    // Error del primer intento.
    let primero: unknown;
    for (const lector of lectores) {
      try {
        // Si se lee, interpretamos todas las hojas.
        return elegirHojaYInterpretar(lector(bytes), referencia);
      } catch (error) {
        // Guardamos el primer error para mostrarlo.
        primero ??= error;
      }
    }
    // Ninguno sirvió.
    throw primero instanceof Error ? primero : new Error('No se pudo leer el archivo.');
  }
  // Extensiones de Excel que no son ZIP: no son lo que dicen.
  if (extension === 'xlsx' || extension === 'ods') throw new Error('El archivo no se puede abrir. ¿Está dañado?');
  // Lo demás se lee como texto (CSV).
  return elegirHojaYInterpretar([leerCsv(decodificarTexto(bytes))], referencia);
}
