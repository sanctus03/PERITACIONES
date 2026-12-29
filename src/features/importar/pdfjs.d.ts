// Declaración para TypeScript del "trabajador" de pdf.js, que no trae tipos propios.
// Solo lo cargamos para que pdf.js lo use en la misma página (ver leerPdf.web.ts).
declare module 'pdfjs-dist/legacy/build/pdf.worker.mjs';

// El paquete ya empaquetado de pdf-lib (ver recortarPdf.web.ts) tiene los mismos tipos que el normal.
declare module 'pdf-lib/dist/pdf-lib.esm.min.js' {
  export * from 'pdf-lib';
}
