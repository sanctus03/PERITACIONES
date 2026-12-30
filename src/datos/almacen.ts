// =============================================================================
// ALMACÉN DE DATOS (ESTADO GLOBAL DE LA APP)
// -----------------------------------------------------------------------------
// Aquí viven TODOS los datos: talleres y coches. Cualquier pantalla puede
// leerlos y cambiarlos con las "acciones" de abajo.
//
// Usamos "zustand" para el estado y su complemento "persist" para que los
// datos se guarden solos en el propio dispositivo (AsyncStorage; en el
// navegador, su almacenamiento local). El dispositivo es siempre lo primero;
// solo si se entra en una cuenta se copian además a internet (src/sincro/). Sin
// cuenta, no salen de aquí.
//
// IMPORTANTE: nunca cambies el nombre del almacenamiento (NOMBRE_ALMACEN): los
// datos guardados dejarían de abrirse.
// =============================================================================

// AsyncStorage guarda texto en el dispositivo.
import AsyncStorage from '@react-native-async-storage/async-storage';
// useSyncExternalStore permite escuchar un valor que vive fuera de React.
import { useSyncExternalStore } from 'react';
// create crea el almacén.
import { create } from 'zustand';
// persist lo guarda en el dispositivo; createJSONStorage lo convierte en texto.
import { createJSONStorage, persist } from 'zustand/middleware';

// Utilidades.
import { conFechaCierre, emparejarTaller, crearId, extraerSiniestrosDeObservaciones, fechaIso, hoy, leerFechaIso, limpiarMatricula, normalizar, unirSiniestros } from './calculos';
// Tipos.
import type { Coche, Datos, Documento, MotivoCierre, Taller } from './tipos';
// Archivos de los documentos adjuntos (IndexedDB).
import { almacenBlobs, idsDocumentos } from './documentos';
// Franquicia.
import { aplicarLectura, type CamposFranquicia, type LecturaFranquicia } from './franquicia';
// Piezas del peritaje.
import { anadirPiezas, limpiarPeritaje, type PiezaLeida } from './peritaje';
// Recuperar cerrados de una copia antigua.
import { planificarRecuperacion } from './recuperar';

// Nombre con el que se guardan los datos. NO CAMBIAR.
export const NOMBRE_ALMACEN = 'coches-para-cerrar-datos';

// Datos de un coche nuevo o editado (sin id ni fecha de alta: los pone el almacén).
export type DatosCoche = Omit<Coche, 'id' | 'creado'>;

// Qué ha pasado al importar datos.
export interface ResultadoImportacion {
  talleresNuevos: number; // Talleres que no estaban y se han creado.
  talleresUnidos: number; // Talleres del archivo que se han unido a uno que ya había (por el mismo nombre o las mismas palabras significativas).
  telefonosRellenados: number; // Talleres que ya estaban y a los que se ha puesto o completado el teléfono con el del archivo.
  cochesAnadidos: number; // Coches apuntados.
  cochesOmitidos: number; // Coches cuya matrícula ya estaba (en cualquier taller) y no se repiten.
  franquiciasActualizadas?: number; // Coches que ya estaban y cuya franquicia ha cambiado con el archivo.
  idsPorMatricula?: Record<string, string>; // Matrícula importada → id del coche de la lista (nuevo o que ya estaba).
}

// Todo lo que ofrece el almacén.
interface Almacen extends Omit<Datos, 'cerrados'> {
  // Coches cerrados (carpeta «Cerrados»), por si hay que recuperarlos.
  cerrados: Coche[];
  // Crea o cambia un taller. Devuelve su id. Lanza un error si ya hay otro con el mismo nombre.
  guardarTaller: (datos: Omit<Taller, 'id'>, id?: string) => string;
  // Borra un taller sin coches. Lanza un error si aún tiene coches.
  borrarTaller: (id: string) => Taller;
  // Vuelve a poner un taller borrado (deshacer).
  restaurarTaller: (taller: Taller) => void;
  // Crea o cambia un coche. Devuelve su id.
  guardarCoche: (datos: DatosCoche, id?: string) => string;
  // Marca o desmarca un coche como «se puede cerrar, espera confirmación del taller». Devuelve la marca nueva (o undefined si el coche no existe).
  alternarPendienteTaller: (id: string) => boolean | undefined;
  // Botón «FQ» de la fila: marca la franquicia como aceptada o quita la marca. Devuelve cómo estaba, para deshacer.
  alternarFranquicia: (id: string) => CamposFranquicia | undefined;
  // Deja las marcas de franquicia como estaban (deshacer).
  ponerFranquicia: (id: string, campos: CamposFranquicia) => void;
  // Aplica lo leído de un PDF (nunca desmarca). Devuelve true si ha cambiado algo.
  aplicarFranquicia: (id: string, lectura: LecturaFranquicia) => boolean;
  // Añade al peritaje de un coche las piezas que aún no estén (no toca las que hay). Devuelve cuántas ha añadido.
  anadirPiezasPeritaje: (id: string, piezas: PiezaLeida[]) => number;
  // Cambia la fecha de cierre (AAAA-MM-DD) de un coche de «Cerrados». Devuelve la anterior para poder deshacer (undefined si no existe o la fecha no es válida).
  cambiarFechaCierre: (id: string, fecha: string) => string | undefined;
  // Cambia solo las observaciones de un coche (sin abrir el formulario). Devuelve las anteriores para poder deshacer (undefined si no existe).
  guardarObservaciones: (id: string, texto: string) => string | undefined;
  // Apunta un documento en el expediente de un coche (el archivo ya debe estar guardado con documentos.ts). Devuelve false si el coche no existe.
  anadirDocumento: (cocheId: string, documento: Documento) => boolean;
  // Quita el documento del coche y devuelve sus datos para poder deshacer (el archivo se borra pasado un rato, si nadie lo restaura).
  borrarDocumento: (cocheId: string, documentoId: string) => Documento | undefined;
  // Vuelve a poner un documento quitado (deshacer).
  restaurarDocumento: (cocheId: string, documento: Documento) => void;
  // Cierra un coche: sale de la lista y pasa a «Cerrados» con su fecha de cierre. Devuelve el coche (tal como estaba) para poder deshacer.
  // «motivo» (opcional): 'devuelto' o 'infructuosa', y queda apuntado; sin él es un cierre normal.
  cerrarCoche: (id: string, motivo?: MotivoCierre) => Coche | undefined;
  // Vuelve a poner un coche en la lista (deshacer de cerrar, o de borrar un taller con coches). Lo saca de «Cerrados» si estaba allí.
  restaurarCoche: (coche: Coche) => void;
  // Saca un coche de «Cerrados» y lo vuelve a poner en la lista. Devuelve el coche cerrado (con su fecha) para poder deshacer.
  reabrirCoche: (id: string) => Coche | undefined;
  // Borra definitivamente un coche cerrado (sus archivos se borran pasado un rato). Devuelve el coche para poder deshacer.
  borrarCerrado: (id: string) => Coche | undefined;
  // Vacía «Cerrados». Devuelve los coches borrados para poder deshacer.
  vaciarCerrados: () => Coche[];
  // Vuelve a poner coches en «Cerrados» (deshacer de borrarCerrado, vaciarCerrados y reabrirCoche).
  restaurarCerrados: (coches: Coche[]) => void;
  // Pasa a «Cerrados» los coches de una copia o Excel antiguo que no están en la lista ni en «Cerrados» (ver planificarRecuperacion).
  // No toca nada más ni crea talleres. Devuelve cuántos añadió y sus ids (para poder deshacer con quitarCerrados).
  recuperarCerradosDe: (datos: Datos, fechaOrigen?: string) => { anadidos: number; ids: string[] };
  // Quita de «Cerrados» los coches con esos ids (deshacer de recuperarCerradosDe).
  quitarCerrados: (ids: string[]) => void;
  // Borra el taller y todos sus coches. Devuelve ambos para poder deshacer.
  borrarTallerConCoches: (id: string) => { taller: Taller; coches: Coche[] };
  // Borra todos los talleres y coches. Devuelve lo que había (foto) para poder deshacer.
  borrarTodo: () => Datos;
  // Borra todos los coches y deja los talleres. Devuelve los coches borrados para poder deshacer.
  borrarCoches: () => Coche[];
  // Vuelve a poner exactamente una foto de los datos (deshacer de borrarTodo).
  restaurarDatos: (datos: Datos) => void;
  // Sustituye todos los datos (al recuperar una copia).
  reemplazarTodo: (datos: Datos) => void;
  // Importa datos de un archivo: 'añadir' los suma a los actuales; 'sustituir' reemplaza todo. Devuelve los totales.
  importar: (datos: Datos, modo: 'añadir' | 'sustituir') => ResultadoImportacion;
}

// Segundos que se espera antes de borrar el archivo de un documento quitado (más que el aviso «Deshacer»).
const MS_BORRAR_ARCHIVO = 30000;
// Borrados de archivo pendientes: id del documento → temporizador.
const borradosPendientes = new Map<string, ReturnType<typeof setTimeout>>();

// Programa el borrado del archivo de un documento (pasado un rato, y solo si ningún coche, abierto o cerrado, lo usa).
function programarBorradoArchivo(documentoId: string, enUso: () => Set<string>) {
  const anterior = borradosPendientes.get(documentoId);
  if (anterior) clearTimeout(anterior);
  const temporizador = setTimeout(() => {
    borradosPendientes.delete(documentoId);
    if (enUso().has(documentoId)) return;
    almacenBlobs()?.borrar(documentoId).catch(() => {});
  }, MS_BORRAR_ARCHIVO);
  // En pruebas (Node) que el temporizador no impida terminar.
  (temporizador as { unref?: () => void }).unref?.();
  borradosPendientes.set(documentoId, temporizador);
}

// Cancela los borrados de archivo pendientes de los documentos de estos coches (al deshacer).
function cancelarBorradosArchivo(coches: Coche[]) {
  for (const id of idsDocumentos(coches)) {
    const t = borradosPendientes.get(id);
    if (t) clearTimeout(t);
    borradosPendientes.delete(id);
  }
}

// Día de hoy como AAAA-MM-DD (hora local).
function hoyIso(): string {
  return fechaIso(hoy());
}

// Pone o quita la lista de documentos de un coche (sin dejar «documentos: []»).
function conDocumentos(coche: Coche, lista: Documento[]): Coche {
  const { documentos: _anterior, ...resto } = coche;
  return lista.length ? { ...resto, documentos: lista } : resto;
}

// Limpia los datos de un taller (mayúsculas en el nombre, espacios sobrantes fuera).
function limpiarTaller(datos: Omit<Taller, 'id'>): Omit<Taller, 'id'> {
  // Nombre en mayúsculas y teléfono tal cual (sin espacios a los lados). La excedencia solo se guarda si está activa.
  return { nombre: datos.nombre.trim().replace(/\s+/g, ' ').toUpperCase(), telefono: datos.telefono.trim(), ...(datos.excedencia === true ? { excedencia: true } : null) };
}

// Los campos de franquicia que tengan valor (sin guardar «false» ni «undefined»).
function limpiarFranquicia({ franquicia, franquiciaAceptada, franquiciaNoAplica, franquiciaCoberturaLunas }: CamposFranquicia): CamposFranquicia {
  return {
    ...(franquicia !== undefined ? { franquicia } : null),
    ...(franquiciaAceptada ? { franquiciaAceptada: true } : null),
    ...(franquiciaNoAplica ? { franquiciaNoAplica: true } : null),
    // La cobertura de lunas solo tiene sentido con la franquicia aceptada.
    ...(franquiciaAceptada && franquiciaCoberturaLunas ? { franquiciaCoberturaLunas: true } : null),
  };
}

// Un coche con estas marcas de franquicia (quita las que no estén).
function conFranquicia(coche: Coche, campos: CamposFranquicia): Coche {
  const { franquicia: _f, franquiciaAceptada: _a, franquiciaNoAplica: _n, franquiciaCoberturaLunas: _l, ...resto } = coche;
  return { ...resto, ...limpiarFranquicia(campos) };
}

// La lista de piezas limpia, o nada (sin guardar «peritaje: []»).
function conPeritaje(piezas: unknown): Pick<Coche, 'peritaje'> {
  const peritaje = limpiarPeritaje(piezas);
  return peritaje.length ? { peritaje } : {};
}

// Limpia los datos de un coche.
function limpiarCoche(datos: DatosCoche): DatosCoche {
  // Mayúsculas como en la hoja; las observaciones se dejan como se escriban.
  return {
    tallerId: datos.tallerId,
    // Siniestros tal como se escribieron: sin espacios a los lados, sin vacíos ni repetidos.
    siniestros: unirSiniestros((datos.siniestros ?? []).map((s) => s.trim()).filter(Boolean)),
    modelo: datos.modelo.trim().replace(/\s+/g, ' ').toUpperCase(),
    matricula: limpiarMatricula(datos.matricula),
    taxiDiaLibre: datos.taxiDiaLibre.trim().toUpperCase(),
    fechaEntrada: datos.fechaEntrada,
    fechaCita: datos.fechaCita.trim().toUpperCase(),
    estado: datos.estado.trim().toUpperCase(),
    observaciones: datos.observaciones.trim(),
    ...limpiarFranquicia(datos),
    ...conPeritaje(datos.peritaje),
  };
}

// Migra los datos guardados por una versión anterior (se usa al abrir la app).
// Versión 6 → 7: los cerrados recuperados sin fecha de cierre pasan a tener una (la de su copia, «cierreAproximado», o la de hoy) y desaparece ese campo.
// Versión 5 → 6: aparece la lista «cerrados» (carpeta de coches cerrados). Empieza vacía y no cambia nada más.
// Versión 4 → 5: aparece la marca opcional «excedencia» del taller. Ningún taller anterior la tiene (queda sin ella) y no cambia nada más.
// Versión 3 → 4: aparece la lista opcional «documentos». Ningún coche anterior la tiene (queda sin ella) y no cambia nada más.
// Versión 2 → 3: aparece la marca «pendienteTaller» (espera confirmación del taller). Ningún coche
// existente la tiene (queda en false) y no cambia nada más.
// Versión 1 → 2: aparece el campo «siniestros». Cada coche empieza con la lista vacía y, si en sus
// observaciones estaba el fragmento «Siniestros: a, b, c» que ponía el importador, esos números pasan
// al campo y el fragmento se quita de las observaciones.
export function migrarAlmacen(guardado: unknown, version: number): Datos {
  // Lo guardado, tal cual (puede venir vacío o raro: nunca debe romper la apertura de la app).
  const estado = (guardado ?? {}) as Partial<Datos>;
  const talleres = Array.isArray(estado.talleres) ? estado.talleres : [];
  const lista = Array.isArray(estado.coches) ? estado.coches : [];
  // Coches de versiones anteriores a la 2.
  const coches = lista.map((coche): Coche => {
    // Marca de la versión 3: los coches anteriores no esperan al taller.
    const pendienteTaller = version >= 3 ? coche.pendienteTaller === true : false;
    // Documentos (versión 4): solo se conservan si ya venían guardados con ese formato.
    const { documentos, ...sinDocumentos } = coche;
    coche = version >= 4 && Array.isArray(documentos) && documentos.length ? { ...sinDocumentos, documentos } : sinDocumentos;
    // Ya tiene el campo «siniestros» (datos de la versión 2 o posterior): se deja como está.
    if (version >= 2 && Array.isArray(coche.siniestros)) return { ...coche, pendienteTaller };
    // Sacamos los siniestros de las observaciones.
    const extraido = extraerSiniestrosDeObservaciones(typeof coche.observaciones === 'string' ? coche.observaciones : '');
    return { ...coche, siniestros: extraido.siniestros, observaciones: extraido.observaciones, pendienteTaller };
  });
  // Cerrados (versión 6): solo se conservan si ya venían guardados; antes empiezan vacíos.
  // Versión 7: todo cerrado tiene fecha de cierre; los que no la tenían (recuperados en la 1.9.1) usan el día de su copia («cierreAproximado») o hoy.
  const cerrados = version >= 6 && Array.isArray(estado.cerrados) ? estado.cerrados.map((c) => (version >= 7 ? c : conFechaCierre(c, fechaIso(hoy())))) : [];
  // Datos migrados.
  return { talleres, coches, cerrados };
}

// Crea el almacén (exportado para las pruebas, que crean uno limpio cada vez).
export const useAlmacen = create<Almacen>()(
  persist(
    (set, get) => ({
      // Sin datos al empezar.
      talleres: [],
      coches: [],
      cerrados: [],

      guardarTaller: (datos, id) => {
        // Datos limpios.
        const limpio = limpiarTaller(datos);
        // Sin nombre no se puede.
        if (!limpio.nombre) throw new Error('Escribe el nombre del taller.');
        // Otro taller con el mismo nombre (sin contar acentos).
        if (get().talleres.some((t) => t.id !== id && normalizar(t.nombre) === normalizar(limpio.nombre))) {
          throw new Error('Ya hay un taller con ese nombre.');
        }
        // Id: el que tenía o uno nuevo.
        const idFinal = id ?? crearId('t');
        // Sustituimos o añadimos.
        set((estado) => ({
          talleres: id ? estado.talleres.map((t) => (t.id === id ? { id, ...limpio } : t)) : [...estado.talleres, { id: idFinal, ...limpio }],
        }));
        // Devolvemos el id.
        return idFinal;
      },

      borrarTaller: (id) => {
        // Coches del taller.
        const coches = get().coches.filter((c) => c.tallerId === id).length;
        // Con coches no se borra (se perderían).
        if (coches > 0) throw new Error(`Este taller tiene ${coches} ${coches === 1 ? 'coche' : 'coches'}. Ciérralos o cámbialos de taller antes.`);
        // El taller.
        const taller = get().talleres.find((t) => t.id === id);
        if (!taller) throw new Error('El taller ya no existe.');
        // Lo quitamos.
        set((estado) => ({ talleres: estado.talleres.filter((t) => t.id !== id) }));
        // Lo devolvemos para poder deshacer.
        return taller;
      },

      borrarTallerConCoches: (id) => {
        // El taller.
        const taller = get().talleres.find((t) => t.id === id);
        if (!taller) throw new Error('El taller ya no existe.');
        // Sus coches.
        const coches = get().coches.filter((c) => c.tallerId === id);
        // Quitamos ambos.
        set((estado) => ({ talleres: estado.talleres.filter((t) => t.id !== id), coches: estado.coches.filter((c) => c.tallerId !== id) }));
        // Los devolvemos para poder deshacer.
        return { taller, coches };
      },

      borrarTodo: () => {
        // Foto de lo que había.
        const foto: Datos = { talleres: get().talleres, coches: get().coches, cerrados: get().cerrados };
        // Vaciamos (también «Cerrados»).
        set({ talleres: [], coches: [], cerrados: [] });
        return foto;
      },

      borrarCoches: () => {
        // Coches que había.
        const borrados = get().coches;
        // Quitamos solo los coches de la lista (talleres, teléfonos y «Cerrados» se quedan).
        set({ coches: [] });
        return borrados;
      },

      restaurarDatos: (datos) => set({ talleres: datos.talleres, coches: datos.coches, cerrados: datos.cerrados ?? [] }),

      restaurarTaller: (taller) => set((estado) => ({ talleres: [...estado.talleres.filter((t) => t.id !== taller.id), taller] })),

      guardarCoche: (datos, id) => {
        // Datos limpios.
        const limpio = limpiarCoche(datos);
        // Comprobaciones mínimas.
        if (!get().talleres.some((t) => t.id === limpio.tallerId)) throw new Error('Elige el taller.');
        if (!limpio.modelo && !limpio.matricula) throw new Error('Escribe al menos el modelo o la matrícula.');
        // Coche anterior (si se edita).
        const anterior = id ? get().coches.find((c) => c.id === id) : undefined;
        // Id y fecha de alta.
        const idFinal = anterior?.id ?? crearId('c');
        // La marca «conf. cierre» no se toca desde el formulario: se conserva la que tenía.
        const marca = datos.pendienteTaller ?? anterior?.pendienteTaller;
        // Igual con los documentos: se gestionan aparte y el formulario no los toca.
        const documentos = anterior?.documentos?.length ? anterior.documentos : undefined;
        // Franquicia: si quien guarda no dice nada de ella, se conserva la que tenía.
        const anteriorFranquicia = anterior && !('franquicia' in datos) && !('franquiciaAceptada' in datos) ? limpiarFranquicia(anterior) : null;
        // Peritaje: igual; si quien guarda pasa la lista (aunque vacía), manda la suya.
        const anteriorPeritaje = anterior && !('peritaje' in datos) ? conPeritaje(anterior.peritaje) : null;
        const coche: Coche = { id: idFinal, creado: anterior?.creado ?? new Date().toISOString(), ...limpio, ...anteriorFranquicia, ...anteriorPeritaje, ...(marca ? { pendienteTaller: true } : null), ...(documentos ? { documentos } : null) };
        // Sustituimos o añadimos.
        set((estado) => ({ coches: anterior ? estado.coches.map((c) => (c.id === idFinal ? coche : c)) : [...estado.coches, coche] }));
        // Devolvemos el id.
        return idFinal;
      },

      alternarPendienteTaller: (id) => {
        // El coche.
        const coche = get().coches.find((c) => c.id === id);
        if (!coche) return undefined;
        // Marca nueva: la contraria a la actual.
        const nueva = !coche.pendienteTaller;
        set((estado) => ({ coches: estado.coches.map((c) => (c.id === id ? { ...c, pendienteTaller: nueva } : c)) }));
        return nueva;
      },

      alternarFranquicia: (id) => {
        const coche = get().coches.find((c) => c.id === id);
        if (!coche) return undefined;
        // Con alguna marca (aceptada o no se aplica) se quita; sin marca, se pone aceptada.
        const marcada = coche.franquiciaAceptada || coche.franquiciaNoAplica;
        get().ponerFranquicia(id, { franquicia: coche.franquicia, ...(marcada ? null : { franquiciaAceptada: true }) });
        return limpiarFranquicia(coche);
      },

      ponerFranquicia: (id, campos) => set((estado) => ({ coches: estado.coches.map((c) => (c.id === id ? conFranquicia(c, campos) : c)) })),

      aplicarFranquicia: (id, lectura) => {
        const coche = get().coches.find((c) => c.id === id);
        if (!coche) return false;
        const resultado = aplicarLectura(coche, lectura);
        if (resultado.cambiado) set((estado) => ({ coches: estado.coches.map((c) => (c.id === id ? resultado.coche : c)) }));
        return resultado.cambiado;
      },

      guardarObservaciones: (id, texto) => {
        // El coche.
        const coche = get().coches.find((c) => c.id === id);
        if (!coche) return undefined;
        // Solo cambian las observaciones (sin espacios a los lados, como en el formulario).
        set((estado) => ({ coches: estado.coches.map((c) => (c.id === id ? { ...c, observaciones: texto.trim() } : c)) }));
        // Devolvemos las anteriores para poder deshacer.
        return coche.observaciones;
      },

      anadirPiezasPeritaje: (id, piezas) => {
        const coche = get().coches.find((c) => c.id === id);
        if (!coche) return 0;
        const antes = coche.peritaje ?? [];
        const peritaje = anadirPiezas(antes, piezas);
        if (peritaje === antes) return 0;
        set((estado) => ({ coches: estado.coches.map((c) => (c.id === id ? { ...c, peritaje } : c)) }));
        return peritaje.length - antes.length;
      },

      cambiarFechaCierre: (id, fecha) => {
        const coche = get().cerrados.find((c) => c.id === id);
        if (!coche || !leerFechaIso(fecha)) return undefined;
        set((estado) => ({ cerrados: estado.cerrados.map((c) => (c.id === id ? { ...c, fechaCierre: fecha } : c)) }));
        return coche.fechaCierre ?? '';
      },

      anadirDocumento: (cocheId, documento) => {
        const coche = get().coches.find((c) => c.id === cocheId);
        if (!coche) return false;
        set((estado) => ({ coches: estado.coches.map((c) => (c.id === cocheId ? conDocumentos(c, [...(c.documentos ?? []).filter((d) => d.id !== documento.id), documento]) : c)) }));
        return true;
      },

      borrarDocumento: (cocheId, documentoId) => {
        const coche = get().coches.find((c) => c.id === cocheId);
        const documento = coche?.documentos?.find((d) => d.id === documentoId);
        if (!coche || !documento) return undefined;
        set((estado) => ({ coches: estado.coches.map((c) => (c.id === cocheId ? conDocumentos(c, (c.documentos ?? []).filter((d) => d.id !== documentoId)) : c)) }));
        // El archivo se borra pasado un rato, para poder deshacer. Si se cierra la app antes, lo recoge la limpieza del arranque.
        programarBorradoArchivo(documentoId, () => idsDocumentos([...get().coches, ...get().cerrados]));
        return documento;
      },

      restaurarDocumento: (cocheId, documento) => {
        // Cancela el borrado del archivo.
        const temporizador = borradosPendientes.get(documento.id);
        if (temporizador) clearTimeout(temporizador);
        borradosPendientes.delete(documento.id);
        get().anadirDocumento(cocheId, documento);
      },

      cerrarCoche: (id, motivo) => {
        // El coche.
        const coche = get().coches.find((c) => c.id === id);
        // Lo quitamos de la lista y lo guardamos en «Cerrados» con su fecha de cierre (el último cerrado, el primero).
        if (coche) {
          // El motivo se guarda solo si lo hay: un cierre normal no arrastra ninguno anterior.
          const { motivoCierre: _motivo, ...sinMotivo } = coche;
          const cerrado: Coche = { ...sinMotivo, fechaCierre: hoyIso(), ...(motivo ? { motivoCierre: motivo } : null) };
          set((estado) => ({ coches: estado.coches.filter((c) => c.id !== id), cerrados: [cerrado, ...estado.cerrados.filter((c) => c.id !== id)] }));
        }
        // Lo devolvemos (tal como estaba) para poder deshacer.
        return coche;
      },

      restaurarCoche: (coche) => {
        // Sin la fecha ni el motivo de cierre, ni las marcas de recuperado (si venía de «Cerrados»).
        const { fechaCierre: _cierre, motivoCierre: _motivo, nombreTaller, ...abierto } = coche;
        // Un cerrado recuperado puede no tener taller: se usa el actual con ese nombre, o se crea (un coche de la lista siempre tiene taller).
        if (!abierto.tallerId || nombreTaller !== undefined) {
          const talleres = get().talleres;
          if (!talleres.some((t) => t.id === abierto.tallerId)) {
            const nombre = (nombreTaller ?? '').trim().replace(/\s+/g, ' ').toUpperCase() || 'SIN TALLER';
            const existente = talleres.find((t) => normalizar(t.nombre) === normalizar(nombre));
            if (existente) abierto.tallerId = existente.id;
            else {
              abierto.tallerId = crearId('t');
              set((estado) => ({ talleres: [...estado.talleres, { id: abierto.tallerId, nombre, telefono: '' }] }));
            }
          }
        }
        set((estado) => ({ coches: [...estado.coches.filter((c) => c.id !== coche.id), abierto], cerrados: estado.cerrados.filter((c) => c.id !== coche.id) }));
      },

      reabrirCoche: (id) => {
        const cerrado = get().cerrados.find((c) => c.id === id);
        if (!cerrado) return undefined;
        get().restaurarCoche(cerrado);
        return cerrado;
      },

      borrarCerrado: (id) => {
        const cerrado = get().cerrados.find((c) => c.id === id);
        if (!cerrado) return undefined;
        set((estado) => ({ cerrados: estado.cerrados.filter((c) => c.id !== id) }));
        // Sus archivos se borran pasado un rato (para poder deshacer), si nadie más los usa.
        for (const documentoId of idsDocumentos([cerrado])) programarBorradoArchivo(documentoId, () => idsDocumentos([...get().coches, ...get().cerrados]));
        return cerrado;
      },

      vaciarCerrados: () => {
        const borrados = get().cerrados;
        if (borrados.length === 0) return [];
        set({ cerrados: [] });
        for (const documentoId of idsDocumentos(borrados)) programarBorradoArchivo(documentoId, () => idsDocumentos([...get().coches, ...get().cerrados]));
        return borrados;
      },

      restaurarCerrados: (lista) => {
        // Se cancela el borrado de sus archivos.
        cancelarBorradosArchivo(lista);
        const ids = new Set(lista.map((c) => c.id));
        // Cada coche, a «Cerrados» (y fuera de la lista, por si venía de reabrirlo), sin repetir.
        set((estado) => ({
          coches: estado.coches.filter((c) => !ids.has(c.id)),
          cerrados: [...lista, ...estado.cerrados.filter((c) => !ids.has(c.id))],
        }));
      },

      recuperarCerradosDe: (datos, fechaOrigen) => {
        const nuevos = planificarRecuperacion({ talleres: get().talleres, coches: get().coches, cerrados: get().cerrados }, datos, fechaOrigen);
        if (nuevos.length) set((estado) => ({ cerrados: [...estado.cerrados, ...nuevos] }));
        return { anadidos: nuevos.length, ids: nuevos.map((c) => c.id) };
      },

      quitarCerrados: (ids) => {
        const quitar = new Set(ids);
        set((estado) => ({ cerrados: estado.cerrados.filter((c) => !quitar.has(c.id)) }));
      },

      reemplazarTodo: (datos) => set({ talleres: datos.talleres, coches: datos.coches, cerrados: datos.cerrados ?? [] }),

      importar: (datos, modo) => {
        // Sustituir: todo lo importado pasa a ser lo único que hay.
        if (modo === 'sustituir') {
          // «Cerrados» solo se sustituye si el archivo trae los suyos (una hoja de cálculo no los tiene: se conservan).
          set({ talleres: datos.talleres, coches: datos.coches, ...(datos.cerrados ? { cerrados: datos.cerrados } : null) });
          const idsPorMatricula: Record<string, string> = {};
          for (const c of datos.coches) if (limpiarMatricula(c.matricula)) idsPorMatricula[limpiarMatricula(c.matricula)] = c.id;
          return { talleresNuevos: datos.talleres.length, talleresUnidos: 0, telefonosRellenados: 0, cochesAnadidos: datos.coches.length, cochesOmitidos: 0, idsPorMatricula };
        }
        // Añadir: partimos de los datos actuales.
        const talleres = get().talleres.map((t) => ({ ...t }));
        const coches = [...get().coches];
        // Taller actual por nombre normalizado (para casar «Brasinca» con «BRASÍNCA»).
        const porNombre = new Map(talleres.map((t) => [normalizar(t.nombre), t]));
        // Talleres creados por este archivo (para poder quitar luego los que se queden sin coches por ser todos repetidos).
        const idsNuevos = new Set<string>();
        // Id del archivo → id definitivo.
        const idsTaller = new Map<string, string>();
        // Contadores.
        let talleresNuevos = 0;
        let talleresUnidos = 0;
        let telefonosRellenados = 0;
        let cochesAnadidos = 0;
        let cochesOmitidos = 0;
        let franquiciasActualizadas = 0;
        // Qué coche corresponde a cada matrícula del archivo.
        const idsPorMatricula: Record<string, string> = {};
        // Talleres que ya había (solo con ellos se comparan las palabras del nombre, no entre los nuevos).
        const previos = [...talleres];
        // Talleres del archivo.
        for (const importado of datos.talleres) {
          // Datos limpios.
          const limpio = limpiarTaller(importado);
          // Sin nombre no hay taller.
          if (!limpio.nombre) continue;
          // ¿Ya existe? Con el mismo nombre, o con las mismas palabras significativas («Talleres Monte Rally» y «MONTE RALLY»).
          const idEquivalente = emparejarTaller(limpio.nombre, previos);
          const existente = porNombre.get(normalizar(limpio.nombre)) ?? previos.find((t) => t.id === idEquivalente);
          if (existente) {
            talleresUnidos++;
            // El archivo lo marca en excedencia: se activa (en «añadir» nunca se quita).
            if (limpio.excedencia === true) existente.excedencia = true;
            // El archivo trae teléfonos: se añaden los que el taller no tenga ya (comparando solo las cifras).
            if (limpio.telefono) {
              const cifras = (n: string) => n.replace(/\D/g, '');
              const lista = existente.telefono ? existente.telefono.split(' / ') : [];
              const vistos = new Set(lista.map(cifras));
              let anadidos = 0;
              for (const n of limpio.telefono.split(' / ')) {
                if (!cifras(n) || vistos.has(cifras(n))) continue;
                vistos.add(cifras(n));
                lista.push(n.trim());
                anadidos++;
              }
              if (anadidos) {
                existente.telefono = lista.join(' / ');
                telefonosRellenados++;
              }
            }
            idsTaller.set(importado.id, existente.id);
          } else {
            // Nuevo (con id nuevo, por si el del archivo coincidiera con otro).
            const nuevo: Taller = { id: crearId('t'), ...limpio };
            talleres.push(nuevo);
            porNombre.set(normalizar(nuevo.nombre), nuevo);
            idsTaller.set(importado.id, nuevo.id);
            idsNuevos.add(nuevo.id);
            talleresNuevos++;
          }
        }
        // Matrículas ya apuntadas, en cualquier taller (con la posición del coche, para completarlo).
        // La matrícula es única: si el documento nombra distinto el taller (errata, otro nombre), no se duplica.
        const vistas = new Map<string, number>();
        coches.forEach((c, i) => {
          const matricula = limpiarMatricula(c.matricula);
          if (matricula) vistas.set(matricula, i);
        });
        // Por cada taller nuevo: coches que trae el archivo y cuántos de ellos eran repetidos.
        const cochesDeNuevo = new Map<string, number>();
        const repetidosDeNuevo = new Map<string, number>();
        // Coches del archivo.
        for (const importado of datos.coches) {
          // Taller definitivo (sin taller conocido, se omite).
          const tallerId = idsTaller.get(importado.tallerId);
          if (!tallerId) {
            cochesOmitidos++;
            continue;
          }
          // Datos limpios.
          const limpio = limpiarCoche({ ...importado, tallerId });
          // Cuenta de coches del archivo para ese taller si es nuevo.
          if (idsNuevos.has(tallerId)) cochesDeNuevo.set(tallerId, (cochesDeNuevo.get(tallerId) ?? 0) + 1);
          // Sin modelo ni matrícula, no vale.
          if (!limpio.modelo && !limpio.matricula) continue;
          // Misma matrícula en cualquier taller: no se repite (se queda donde ya estaba).
          const clave = limpio.matricula;
          const posicion = limpio.matricula ? vistas.get(clave) : undefined;
          if (posicion !== undefined) {
            if (idsNuevos.has(tallerId)) repetidosDeNuevo.set(tallerId, (repetidosDeNuevo.get(tallerId) ?? 0) + 1);
            // Si el que ya estaba no tiene fecha de entrada u observaciones, se completan con las del archivo.
            const actual = coches[posicion];
            const completado = { ...actual };
            if (!actual.fechaEntrada && limpio.fechaEntrada) completado.fechaEntrada = limpio.fechaEntrada;
            if (!actual.observaciones.trim() && limpio.observaciones) completado.observaciones = limpio.observaciones;
            // Modelo, cita y día libre vacíos también se completan (la carátula trae el modelo que el listado no tiene).
            if (!actual.modelo && limpio.modelo) completado.modelo = limpio.modelo;
            if (!actual.fechaCita && limpio.fechaCita) completado.fechaCita = limpio.fechaCita;
            if (!actual.taxiDiaLibre && limpio.taxiDiaLibre) completado.taxiDiaLibre = limpio.taxiDiaLibre;
            // Piezas de la carátula: solo si el coche no tiene peritaje (nunca se cambian las que haya).
            if (!actual.peritaje?.length && limpio.peritaje) completado.peritaje = limpio.peritaje;
            // Los siniestros se suman a los que ya tenía (sin repetir).
            completado.siniestros = unirSiniestros(actual.siniestros ?? [], limpio.siniestros);
            // Franquicia del archivo (carátula): se aplica sin desmarcar nada.
            const conLectura = aplicarLectura(completado, { franquicia: limpio.franquicia, aceptada: !!limpio.franquiciaAceptada, noAplica: !!limpio.franquiciaNoAplica, coberturaLunas: !!limpio.franquiciaCoberturaLunas });
            if (conLectura.cambiado) franquiciasActualizadas++;
            coches[posicion] = conLectura.coche;
            idsPorMatricula[clave] = actual.id;
            cochesOmitidos++;
            continue;
          }
          // Lo añadimos.
          if (limpio.matricula) vistas.set(clave, coches.length);
          const idNuevo = crearId('c');
          coches.push({ id: idNuevo, creado: importado.creado || new Date().toISOString(), ...limpio });
          if (limpio.matricula) idsPorMatricula[clave] = idNuevo;
          cochesAnadidos++;
        }
        // Un taller nuevo cuyos coches eran todos repetidos (de otros talleres) sería un taller vacío y sobrante: se quita.
        // Los talleres del archivo que no traen coches (hoja propia con talleres vacíos) sí se crean.
        const sobrantes = new Set([...idsNuevos].filter((id) => (cochesDeNuevo.get(id) ?? 0) > 0 && repetidosDeNuevo.get(id) === cochesDeNuevo.get(id)));
        const talleresFinales = sobrantes.size ? talleres.filter((t) => !sobrantes.has(t.id)) : talleres;
        talleresNuevos -= sobrantes.size;
        // Guardamos.
        set({ talleres: talleresFinales, coches });
        // Totales.
        return { talleresNuevos, talleresUnidos, telefonosRellenados, cochesAnadidos, cochesOmitidos, idsPorMatricula, ...(franquiciasActualizadas ? { franquiciasActualizadas } : null) };
      },
    }),
    {
      // Nombre del almacenamiento. NO CAMBIAR.
      name: NOMBRE_ALMACEN,
      // Dónde se guarda.
      storage: createJSONStorage(() => AsyncStorage),
      // Versión del formato de los datos: 2 = con el campo «siniestros», 3 = con la marca «pendienteTaller», 4 = con «documentos», 5 = con «excedencia» del taller, 6 = con la lista «cerrados» (ver migrarAlmacen).
      version: 7,
      // Al abrir datos guardados con una versión anterior, se migran.
      migrate: (guardado, version) => migrarAlmacen(guardado, version),
      // Solo se guardan los datos, no las funciones.
      partialize: (estado) => ({ talleres: estado.talleres, coches: estado.coches, cerrados: estado.cerrados }),
    },
  ),
);

// Hook que dice si los datos guardados ya se han leído (para no mostrar la lista vacía un instante).
export function useDatosCargados(): boolean {
  // Escuchamos el fin de la carga.
  return useSyncExternalStore(
    (avisar) => useAlmacen.persist.onFinishHydration(avisar),
    () => useAlmacen.persist.hasHydrated(),
    () => useAlmacen.persist.hasHydrated(),
  );
}
