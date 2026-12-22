// =============================================================================
// LÓGICA DEL AVISO DE NOVEDADES (funciones puras, con pruebas)
// -----------------------------------------------------------------------------
// El aviso se abre solo ÚNICAMENTE en la web, la primera vez que se entra tras
// una versión con novedades. En el programa de Windows y en el móvil no sale
// solo: allí se abre con el botón «Novedades».
// =============================================================================

// Versión de la que habla la ventana. Solo se cambia cuando haya novedades nuevas que contar.
export const VERSION_NOVEDADES = '2.4.0';
// Clave donde se apunta la última versión cuyo aviso se ha cerrado.
export const CLAVE_NOVEDADES = 'peritar-novedades-vistas';
// Página de descargas del programa de Windows (siempre la última versión).
export const URL_DESCARGA = 'https://github.com/sanctus03/PERITACIONES/releases/latest';

// ¿Es el programa de Windows? Sirve la app con su propia dirección, «app://» (ver escritorio/main.js).
export function esProgramaWindows(protocolo: string): boolean {
  return protocolo === 'app:';
}

// ¿Hay que abrir el aviso solo?
export function debeMostrarAviso({ plataforma, protocolo, vista }: {
  plataforma: string; // Platform.OS: 'web', 'ios' o 'android'.
  protocolo: string; // window.location.protocol («» fuera de la web).
  vista: string | null; // Lo guardado en CLAVE_NOVEDADES (null si nunca se ha cerrado).
}): boolean {
  return plataforma === 'web' && !esProgramaWindows(protocolo) && vista !== VERSION_NOVEDADES;
}
