// =============================================================================
// IMPORTAR · LEER UN PDF (VERSIÓN WEB)
// -----------------------------------------------------------------------------
// Abre el PDF con la librería pdf.js (la misma que usa Firefox) y devuelve, de
// cada página, sus líneas de texto con la posición horizontal de cada trozo.
// Todo ocurre en el propio dispositivo: el PDF no se envía a ningún sitio.
// pdf.js se carga solo cuando hace falta, para que la app no tarde más en abrir.
// =============================================================================

// Tipos de la página.
import type { LineaPdf, PaginaPdf, TrozoPdf } from './interpretarPdf';

// En la web sí se pueden leer PDFs.
export const PUEDE_LEER_PDF = true;

// Trozo de texto con su posición en la página (en PDF, y más alta = más arriba).
interface TrozoConAltura extends TrozoPdf {
  y: number; // Altura.
}

// Junta los trozos de una página en líneas (a la misma altura, con 3 puntos de margen), de arriba abajo.
export function trozosALineas(trozos: TrozoConAltura[]): LineaPdf[] {
  // Ordenamos de arriba abajo y, a la misma altura, de izquierda a derecha.
  const ordenados = [...trozos].filter((t) => t.texto.trim() !== '').sort((a, b) => b.y - a.y || a.x - b.x);
  // Líneas formadas.
  const lineas: LineaPdf[] = [];
  for (const trozo of ordenados) {
    // Última línea creada.
    const ultima = lineas[lineas.length - 1];
    // Mismo nivel: se une a la línea; si no, empieza otra.
    if (ultima && Math.abs(ultima.y - trozo.y) <= 3) ultima.trozos.push({ texto: trozo.texto, x: trozo.x, ancho: trozo.ancho });
    else lineas.push({ y: trozo.y, trozos: [{ texto: trozo.texto, x: trozo.x, ancho: trozo.ancho }] });
  }
  // Cada línea de izquierda a derecha.
  for (const linea of lineas) linea.trozos.sort((a, b) => a.x - b.x);
  // Líneas.
  return lineas;
}

// Lee un PDF: devuelve las líneas de cada página.
export async function leerPdfBytes(bytes: Uint8Array): Promise<PaginaPdf[]> {
  // Cargamos pdf.js y su "trabajador" solo ahora (son grandes).
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  // El trabajador se ejecuta en la misma página: pdf.js lo busca en globalThis.pdfjsWorker.
  (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
  // Tarea de carga del PDF (sin fuentes externas: solo queremos el texto).
  // Esta versión de pdf.js ya no genera código al vuelo (eval), así que funciona con la CSP de la web app.
  const carga = pdfjs.getDocument({ data: bytes.slice(), useSystemFonts: true });
  // Documento abierto.
  let documento;
  try {
    // Esperamos a que se abra.
    documento = await carga.promise;
  } catch (error) {
    // Si pide contraseña, lo decimos.
    if ((error as { name?: string }).name === 'PasswordException') throw new Error('El PDF está protegido con contraseña.');
    // Cualquier otro fallo: no es un PDF válido.
    throw new Error('No se pudo leer el PDF.');
  }
  // Páginas del documento.
  const paginas: PaginaPdf[] = [];
  // Recorremos las páginas (empiezan en 1).
  for (let numero = 1; numero <= documento.numPages; numero++) {
    // Página y su texto con posiciones.
    const pagina = await documento.getPage(numero);
    const contenido = await pagina.getTextContent();
    // Cada elemento de texto pasa a ser un trozo con su posición.
    const trozos: TrozoConAltura[] = contenido.items
      .filter((item): item is typeof item & { str: string; transform: number[]; width: number } => 'str' in item)
      .map((item) => ({ texto: item.str, x: item.transform[4], y: item.transform[5], ancho: item.width }));
    // Líneas de la página.
    paginas.push(trozosALineas(trozos));
  }
  // Cerramos el documento para liberar memoria.
  await carga.destroy();
  // Si no hay texto, probablemente es un PDF escaneado (una foto).
  if (paginas.every((p) => p.length === 0)) throw new Error('El PDF no tiene texto (parece una foto o un escaneo).');
  // Páginas.
  return paginas;
}
