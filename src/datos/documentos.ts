// =============================================================================
// DOCUMENTOS ADJUNTOS (LOS ARCHIVOS)
// -----------------------------------------------------------------------------
// Cada coche puede llevar documentos (rehúse de daños, peritación...). Los DATOS
// del documento (nombre, tipo, tamaño...) van en el coche, en el almacén normal.
// Los BYTES del archivo NO: el almacenamiento normal (localStorage en la web) solo
// admite unos 5 MB. Por eso se guardan aparte, en IndexedDB del navegador:
//   base de datos «peritar-documentos», almacén «archivos», clave = id del documento.
//
// Aquí todo es local. Si se ha entrado en una cuenta, la sincronización (src/sincro)
// copia además los archivos a internet, en privado, para los demás equipos.
// Solo funciona en la web; en iOS/Android nativos (sin IndexedDB) la función se
// oculta (puedeAdjuntar() devuelve false).
//
// El almacén de archivos está detrás de una interfaz (AlmacenBlobs) para que las
// pruebas usen uno en memoria sin necesitar IndexedDB.
// =============================================================================

import { Platform } from 'react-native';

// Tipos.
import type { Coche, Datos, Documento, TipoDocumento } from './tipos';

// Nombres de la base de datos y del almacén.
export const NOMBRE_BD_DOCUMENTOS = 'peritar-documentos';
export const NOMBRE_ALMACEN_ARCHIVOS = 'archivos';

// Tamaño máximo de un documento (25 MB) y de todos juntos para ir dentro de la copia de seguridad (50 MB).
export const TAMANO_MAXIMO_DOCUMENTO = 25 * 1024 * 1024;
export const LIMITE_ARCHIVOS_COPIA = 50 * 1024 * 1024;

// Nombre legible de cada tipo.
export const TEXTO_TIPO_DOCUMENTO: Record<TipoDocumento, string> = { caratula: 'Carátula', rehuse: 'Rehúse', peritacion: 'Peritación', otro: 'Otro' };
// Tipos en el orden en que se muestran.
export const TIPOS_DOCUMENTO: TipoDocumento[] = ['caratula', 'rehuse', 'peritacion', 'otro'];

// Dónde se guardan los archivos (interfaz común a IndexedDB y a la versión en memoria de las pruebas).
export interface AlmacenBlobs {
  guardar: (id: string, archivo: Blob) => Promise<void>; // Guarda (o sustituye) un archivo.
  leer: (id: string) => Promise<Blob | undefined>; // Lo devuelve, o undefined si no está.
  borrar: (id: string) => Promise<void>; // Lo borra (si no está, no pasa nada).
  listar: () => Promise<string[]>; // Ids de todos los archivos guardados.
}

// Almacén en memoria (para las pruebas).
export function crearAlmacenMemoria(): AlmacenBlobs {
  const mapa = new Map<string, Blob>();
  return {
    guardar: async (id, archivo) => void mapa.set(id, archivo),
    leer: async (id) => mapa.get(id),
    borrar: async (id) => void mapa.delete(id),
    listar: async () => [...mapa.keys()],
  };
}

// Almacén real, en IndexedDB.
function crearAlmacenIndexedDb(): AlmacenBlobs {
  // La base se abre una sola vez (y se vuelve a abrir si falla).
  let abierta: Promise<IDBDatabase> | null = null;
  const abrir = () => {
    if (!abierta) {
      abierta = new Promise<IDBDatabase>((resolver, rechazar) => {
        const peticion = indexedDB.open(NOMBRE_BD_DOCUMENTOS, 1);
        // Primera vez: se crea el almacén de archivos.
        peticion.onupgradeneeded = () => {
          if (!peticion.result.objectStoreNames.contains(NOMBRE_ALMACEN_ARCHIVOS)) peticion.result.createObjectStore(NOMBRE_ALMACEN_ARCHIVOS);
        };
        peticion.onsuccess = () => resolver(peticion.result);
        peticion.onerror = () => rechazar(peticion.error ?? new Error('No se pudo abrir el almacén de documentos.'));
      });
      abierta.catch(() => (abierta = null));
    }
    return abierta;
  };
  // Ejecuta algo en una transacción y espera a que termine de escribirse.
  const transaccion = async <T,>(modo: IDBTransactionMode, hacer: (almacen: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const bd = await abrir();
    return new Promise<T>((resolver, rechazar) => {
      const t = bd.transaction(NOMBRE_ALMACEN_ARCHIVOS, modo);
      const peticion = hacer(t.objectStore(NOMBRE_ALMACEN_ARCHIVOS));
      t.oncomplete = () => resolver(peticion.result);
      t.onerror = () => rechazar(t.error ?? new Error('Error de IndexedDB.'));
      t.onabort = () => rechazar(t.error ?? new Error('No hay espacio para guardar el documento.'));
    });
  };
  return {
    guardar: async (id, archivo) => void (await transaccion('readwrite', (a) => a.put(archivo, id))),
    leer: async (id) => ((await transaccion('readonly', (a) => a.get(id))) as Blob | undefined) ?? undefined,
    borrar: async (id) => void (await transaccion('readwrite', (a) => a.delete(id))),
    listar: async () => (await transaccion('readonly', (a) => a.getAllKeys())).map(String),
  };
}

// Almacén que se está usando (null = aún sin crear; las pruebas pueden fijar uno).
let actual: AlmacenBlobs | null = null;
let fijado = false;

// Solo para pruebas: usa este almacén (o vuelve al normal con null).
export function fijarAlmacenBlobs(almacen: AlmacenBlobs | null): void {
  actual = almacen;
  fijado = almacen !== null;
}

// El almacén de archivos, o null si aquí no se pueden adjuntar documentos (apps nativas, navegador sin IndexedDB).
export function almacenBlobs(): AlmacenBlobs | null {
  if (fijado) return actual;
  if (Platform.OS !== 'web' || typeof indexedDB === 'undefined') return null;
  if (!actual) actual = crearAlmacenIndexedDb();
  return actual;
}

// ¿Se pueden adjuntar documentos en este dispositivo?
export function puedeAdjuntar(): boolean {
  return almacenBlobs() !== null;
}

// Pide al navegador que no borre los documentos si falta espacio (mejor esfuerzo, sin esperar).
export function pedirAlmacenamientoPersistente(): void {
  try {
    void navigator.storage?.persist?.();
  } catch {
    // No pasa nada si no se puede.
  }
}

// Cómo traer de internet un archivo que no está en este equipo. Lo registra la sincronización
// (control.ts) mientras hay una sesión abierta; sin ella es null.
type TraerDeInternet = (id: string) => Promise<Blob | undefined>;
let traerDeInternet: TraerDeInternet | null = null;

export function fijarTraerDeInternet(traer: TraerDeInternet | null): void {
  traerDeInternet = traer;
}

// El archivo de un documento: el de este equipo o, si no está, el de internet (que se guarda aquí).
// undefined = no está en ninguno de los dos (o no se ha podido traer).
export async function obtenerArchivo(doc: Pick<Documento, 'id' | 'mime'>): Promise<Blob | undefined> {
  const almacen = almacenBlobs();
  if (!almacen) return undefined;
  const local = await almacen.leer(doc.id);
  if (local || !traerDeInternet) return local;
  let traido: Blob | undefined;
  try {
    traido = await traerDeInternet(doc.id);
  } catch {
    return undefined;
  }
  if (!traido) return undefined;
  const archivo = new Blob([traido], { type: doc.mime || traido.type });
  // Si no cabe en el equipo, al menos se puede abrir ahora.
  await almacen.guardar(doc.id, archivo).catch(() => {});
  return archivo;
}

const NO_DISPONIBLE = 'Archivo no disponible: no está en este equipo ni en internet.';

// Nuevo id de documento.
export function crearIdDocumento(): string {
  return `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

// Tamaño legible: «850 KB», «2,3 MB».
export function textoTamano(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

// Nombres de los tipos de documento que tiene un coche, sin repetir y en orden fijo («Rehúse, Peritación»).
export function textoTiposDocumentos(coche: Pick<Coche, 'documentos'>): string {
  const tipos = new Set((coche.documentos ?? []).map((d) => d.tipo));
  return TIPOS_DOCUMENTO.filter((t) => tipos.has(t)).map((t) => TEXTO_TIPO_DOCUMENTO[t]).join(', ');
}

// Borra los archivos que ya no usa ningún coche (se llama al abrir la app, con los ids que sí se usan).
export async function limpiarHuerfanos(idsUsados: Set<string>): Promise<number> {
  const almacen = almacenBlobs();
  if (!almacen) return 0;
  try {
    const sobrantes = (await almacen.listar()).filter((id) => !idsUsados.has(id));
    for (const id of sobrantes) await almacen.borrar(id);
    return sobrantes.length;
  } catch {
    // Limpiar es opcional: si falla, no pasa nada.
    return 0;
  }
}

// Ids de todos los documentos de una lista de coches.
export function idsDocumentos(coches: Coche[]): Set<string> {
  return new Set(coches.flatMap((c) => (c.documentos ?? []).map((d) => d.id)));
}

// ---------------------------------------------------------------------------
// Copia de seguridad: archivos en base64
// ---------------------------------------------------------------------------

// Archivo (bytes) → texto base64.
export async function blobABase64(archivo: Blob): Promise<string> {
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  // Se convierte por trozos para no desbordar la pila.
  let texto = '';
  for (let i = 0; i < bytes.length; i += 0x8000) texto += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(texto);
}

// Texto base64 → archivo.
export function base64ABlob(base64: string, mime: string): Blob {
  const texto = atob(base64);
  const bytes = new Uint8Array(texto.length);
  for (let i = 0; i < texto.length; i++) bytes[i] = texto.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

// Resultado de reunir los archivos para la copia.
export interface ArchivosParaCopia {
  archivos: Record<string, string>; // id del documento → contenido en base64.
  total: number; // Documentos que tienen los coches.
  incluidos: number; // Documentos cuyo contenido va en la copia.
  omitidosPorTamano: boolean; // true = pasan de 50 MB y no se incluye ninguno.
}

// Lee los archivos de todos los documentos para meterlos en la copia (solo si caben en 50 MB).
export async function reunirArchivos(coches: Coche[]): Promise<ArchivosParaCopia> {
  const documentos = coches.flatMap((c) => c.documentos ?? []);
  const vacio = { archivos: {}, total: documentos.length, incluidos: 0 };
  const almacen = almacenBlobs();
  if (documentos.length === 0 || !almacen) return { ...vacio, omitidosPorTamano: false };
  // Demasiado grande: solo irán los datos de los documentos, no su contenido.
  if (documentos.reduce((suma, d) => suma + d.tamano, 0) > LIMITE_ARCHIVOS_COPIA) return { ...vacio, omitidosPorTamano: true };
  const archivos: Record<string, string> = {};
  for (const d of documentos) {
    const blob = await almacen.leer(d.id);
    if (blob) archivos[d.id] = await blobABase64(blob);
  }
  return { archivos, total: documentos.length, incluidos: Object.keys(archivos).length, omitidosPorTamano: false };
}

// Al recuperar una copia: guarda los archivos que trae y quita de los coches los documentos cuyo archivo
// no se tiene (ni en la copia, ni ya en este dispositivo, ni en internet), para no dejar documentos que no se pueden abrir.
export async function aplicarArchivosCopia(datos: Datos, archivos: Record<string, string>): Promise<{ datos: Datos; perdidos: number }> {
  const almacen = almacenBlobs();
  let perdidos = 0;
  // Los coches de la lista y los de «Cerrados» se tratan igual.
  const aplicar = async (lista: Coche[]): Promise<Coche[]> => {
    const resultado: Coche[] = [];
    for (const coche of lista) {
      const conservados: Documento[] = [];
      for (const d of coche.documentos ?? []) {
        let disponible = false;
        try {
          if (almacen && typeof archivos[d.id] === 'string') {
            await almacen.guardar(d.id, base64ABlob(archivos[d.id], d.mime));
            disponible = true;
          } else if (almacen) {
            // Si está en internet se trae: quitar el documento lo acabaría borrando también de allí.
            disponible = (await obtenerArchivo(d)) !== undefined;
          }
        } catch {
          disponible = false;
        }
        if (disponible) conservados.push(d);
        else perdidos++;
      }
      const { documentos: _quitado, ...resto } = coche;
      resultado.push(conservados.length ? { ...resto, documentos: conservados } : resto);
    }
    return resultado;
  };
  const coches = await aplicar(datos.coches);
  const cerrados = datos.cerrados ? await aplicar(datos.cerrados) : undefined;
  return { datos: { ...datos, coches, ...(cerrados ? { cerrados } : null) }, perdidos };
}

// ---------------------------------------------------------------------------
// Selector de archivos y abrir / descargar (solo web)
// ---------------------------------------------------------------------------

// Muestra el selector de archivos del navegador y devuelve los elegidos. Por defecto se pueden elegir
// varios de cualquier tipo; «varios: false» deja uno solo y «acepta» limita los tipos que se ofrecen.
export function elegirArchivos({ varios = true, acepta = 'application/pdf,image/*,*/*' }: { varios?: boolean; acepta?: string } = {}): Promise<File[]> {
  return new Promise((resolver) => {
    const entrada = document.createElement('input');
    entrada.type = 'file';
    entrada.multiple = varios;
    entrada.accept = acepta;
    entrada.addEventListener('change', () => resolver(Array.from(entrada.files ?? [])));
    // Si cierra el selector sin elegir, ninguno.
    entrada.addEventListener('cancel', () => resolver([]));
    entrada.click();
  });
}

// Abre un documento en una pestaña nueva. La pestaña se abre YA (al tocar), porque los navegadores
// bloquean las ventanas que se abren después de esperar; luego se le pone el archivo.
export async function abrirDocumento(doc: Documento): Promise<void> {
  const ventana = window.open('', '_blank');
  try {
    const blob = await obtenerArchivo(doc);
    if (!blob) throw new Error(NO_DISPONIBLE);
    const direccion = URL.createObjectURL(blob);
    if (ventana) ventana.location.href = direccion;
    else descargarDireccion(direccion, doc.nombre, false);
    // Se libera la memoria pasado un rato (la pestaña ya lo ha cargado).
    setTimeout(() => URL.revokeObjectURL(direccion), 120000);
  } catch (e) {
    ventana?.close();
    throw e;
  }
}

// Descarga un documento con su nombre.
export async function descargarDocumento(doc: Documento): Promise<void> {
  const blob = await obtenerArchivo(doc);
  if (!blob) throw new Error(NO_DISPONIBLE);
  const direccion = URL.createObjectURL(blob);
  descargarDireccion(direccion, doc.nombre, true);
  setTimeout(() => URL.revokeObjectURL(direccion), 10000);
}

// Enlace invisible que descarga (o abre) una dirección.
function descargarDireccion(direccion: string, nombre: string, descargar: boolean): void {
  const enlace = document.createElement('a');
  enlace.href = direccion;
  if (descargar) enlace.download = nombre;
  else enlace.target = '_blank';
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
}
