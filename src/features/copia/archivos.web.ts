// =============================================================================
// COPIA DE SEGURIDAD · GUARDAR Y ABRIR ARCHIVOS (VERSIÓN WEB)
// -----------------------------------------------------------------------------
// Expo elige este archivo (.web.ts) cuando la app funciona en el navegador,
// por ejemplo como web app en la pantalla de inicio del iPhone.
//   - Guardar: abre el menú "Compartir" del iPhone (para guardarlo en Archivos,
//     iCloud Drive, enviarlo por correo...). Si el navegador no lo permite,
//     descarga el archivo.
//   - Abrir: muestra el selector de archivos del sistema.
// La versión para iOS y Android nativos está en archivos.ts.
// =============================================================================

// Tamaño máximo de una copia (para no leer archivos enormes).
import { TAMANO_MAXIMO_COPIA } from '@/datos/copia';

// En la web sí se puede elegir un archivo para recuperar una copia.
export const PUEDE_RECUPERAR = true;

// Resultado de intentar guardar la copia.
export type ResultadoGuardar = 'compartido' | 'descargado' | 'cancelado';

// Guarda un texto como archivo. Debe llamarse justo al tocar un botón (el navegador
// solo permite abrir el menú "Compartir" como respuesta directa a un toque).
export async function guardarArchivo(nombre: string, texto: string, tipo = 'application/json'): Promise<ResultadoGuardar> {
  // Creamos el archivo en memoria con su nombre y tipo.
  const archivo = new File([texto], nombre, { type: tipo });
  // Si el navegador puede compartir archivos (Safari en iPhone sí)...
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [archivo] })) {
    // ...intentamos abrir el menú "Compartir".
    try {
      // Abrimos el menú con el archivo.
      await navigator.share({ files: [archivo] });
      // El usuario eligió dónde guardarlo.
      return 'compartido';
    } catch (error) {
      // Si el usuario cerró el menú sin elegir nada, no hacemos nada más.
      if (error instanceof Error && error.name === 'AbortError') return 'cancelado';
      // Con cualquier otro error, probamos a descargarlo (lo hacemos a continuación).
    }
  }
  // Si no, se descarga.
  descargar(archivo);
  // Indicamos que se ha descargado.
  return 'descargado';
}

// Descarga un archivo ya creado, con su nombre.
function descargar(archivo: File): void {
  // Creamos una dirección temporal que apunta al archivo en memoria.
  const direccion = URL.createObjectURL(archivo);
  // Creamos un enlace invisible de descarga.
  const enlace = document.createElement('a');
  // El enlace apunta al archivo.
  enlace.href = direccion;
  // "download" indica que se descargue con este nombre en lugar de abrirse.
  enlace.download = archivo.name;
  // Lo añadimos a la página (algunos navegadores lo necesitan para que funcione).
  document.body.appendChild(enlace);
  // Simulamos un toque en el enlace para iniciar la descarga.
  enlace.click();
  // Quitamos el enlace de la página.
  enlace.remove();
  // Pasado un rato liberamos la memoria de la dirección temporal.
  setTimeout(() => URL.revokeObjectURL(direccion), 10000);
}

// Descarga un texto como archivo, sin menú «Compartir»: para las copias automáticas, que no
// responden a un toque (en el programa de Windows se abre «Guardar como»).
export async function descargarArchivo(nombre: string, texto: string, tipo = 'application/json'): Promise<void> {
  descargar(new File([texto], nombre, { type: tipo }));
}

// Muestra el selector de archivos y devuelve el texto del archivo elegido
// (o null si el usuario no elige ninguno).
export function elegirArchivo(): Promise<string | null> {
  // Devolvemos una promesa que se resuelve cuando el usuario elige (o cancela).
  return new Promise((resolver, rechazar) => {
    // Creamos un campo de tipo "archivo" invisible.
    const entrada = document.createElement('input');
    // Tipo archivo.
    entrada.type = 'file';
    // Solo archivos JSON (o de texto, por si el sistema no reconoce .json).
    entrada.accept = 'application/json,.json,text/plain';
    // Cuando el usuario elige un archivo...
    entrada.addEventListener('change', () => {
      // ...tomamos el primero.
      const archivo = entrada.files?.[0];
      // Si no hay ninguno, devolvemos null.
      if (!archivo) return resolver(null);
      // Un archivo más grande que la copia más grande posible no es una copia: no lo leemos (no llenar la memoria).
      if (archivo.size > TAMANO_MAXIMO_COPIA) return rechazar(new Error('El archivo elegido no es una copia de PERITAR.'));
      // Leemos su contenido como texto y lo devolvemos.
      archivo.text().then(resolver, rechazar);
    });
    // Si el usuario cierra el selector sin elegir, devolvemos null.
    entrada.addEventListener('cancel', () => resolver(null));
    // Abrimos el selector de archivos.
    entrada.click();
  });
}

// Archivo elegido: su nombre y su contenido en bytes.
export interface ArchivoBinario {
  nombre: string; // Nombre del archivo.
  bytes: Uint8Array; // Contenido.
  modificado?: string; // Día en que se modificó por última vez (AAAA-MM-DD), si se sabe.
}

// Tamaño máximo de un archivo para importar (20 MB).
const TAMANO_MAXIMO_IMPORTAR = 20 * 1024 * 1024;

// Muestra el selector de archivos (con las extensiones indicadas, por ejemplo ".xlsx,.ods") y devuelve
// el archivo elegido en bytes (o null si el usuario no elige ninguno).
export function elegirArchivoBinario(accept: string): Promise<ArchivoBinario | null> {
  // Promesa que se resuelve cuando el usuario elige (o cancela).
  return new Promise((resolver, rechazar) => {
    // Campo de archivo invisible.
    const entrada = document.createElement('input');
    entrada.type = 'file';
    // Tipos permitidos.
    entrada.accept = accept;
    // Al elegir...
    entrada.addEventListener('change', () => {
      // ...tomamos el primero.
      const archivo = entrada.files?.[0];
      if (!archivo) return resolver(null);
      // Demasiado grande: no lo leemos.
      if (archivo.size > TAMANO_MAXIMO_IMPORTAR) return rechazar(new Error('El archivo es demasiado grande (máximo 20 MB).'));
      // Leemos sus bytes.
      archivo.arrayBuffer().then((buffer) => resolver({ nombre: archivo.name, bytes: new Uint8Array(buffer), modificado: archivo.lastModified ? new Date(archivo.lastModified).toISOString().slice(0, 10) : undefined }), rechazar);
    });
    // Si cierra el selector sin elegir, null.
    entrada.addEventListener('cancel', () => resolver(null));
    // Abrimos el selector.
    entrada.click();
  });
}
