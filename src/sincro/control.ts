// =============================================================================
// SINCRONIZACIÓN POR INTERNET: QUIÉN, CUÁNDO Y EN QUÉ ESTADO
// -----------------------------------------------------------------------------
// Los datos se guardan SIEMPRE primero en el dispositivo (almacen.ts). Si se ha
// entrado en una cuenta, además se sincronizan con internet:
//   al entrar, al cambiar algo (2 s después), al volver a la ventana, al
//   recuperar la conexión, cada 30 s y cuando otro equipo sube cambios.
// Después de cada pasada correcta de los datos se sincronizan también los
// ARCHIVOS de los documentos adjuntos (archivos.ts), sin hacer esperar a los datos.
// =============================================================================

// Almacenamiento del dispositivo.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SupabaseClient } from '@supabase/supabase-js';
// Eventos de la app.
import { AppState, Platform } from 'react-native';
// Estado observable.
import { create } from 'zustand';

// Datos del dispositivo.
import { NOMBRE_ALMACEN, useAlmacen } from '@/datos/almacen';
import { almacenBlobs, fijarTraerDeInternet, idsDocumentos } from '@/datos/documentos';
import type { Datos } from '@/datos/tipos';
// Piezas de la sincronización.
import { CLAVE_SINCRO, SERVICIO } from './ajustes';
import { sincronizarArchivos } from './archivos';
import { datosDeCopiaPrevia, hacerCopiaPrevia, type CopiaPrevia } from './copia-previa';
import { esSinConexion, textoError } from './errores';
import { mismosDatos } from './mezcla';
import { sincronizarUna, type Decision, type Marca } from './motor';
import { crearCliente, escucharCambios, remotoDe } from './nube';
import { nubeArchivosDe } from './nubeArchivos';

// En qué situación está.
export type Fase = 'fuera' | 'sincronizando' | 'sincronizado' | 'pendiente' | 'preguntar' | 'error';

interface EstadoSincro {
  fase: Fase;
  detalle: string; // Mensaje de error o de aviso.
  hora: Date | null; // Última sincronización correcta.
  correo: string; // Cuenta con la que se ha entrado ('' = ninguna).
  archivos: EstadoArchivos; // Cómo van los archivos de los documentos.
}

export interface EstadoArchivos {
  pendientesSubir: number;
  pendientesBajar: number;
  errores: number;
  faltan: number; // Documentos que no están ni en este equipo ni en internet.
  enCurso: boolean;
}

const SIN_ARCHIVOS: EstadoArchivos = { pendientesSubir: 0, pendientesBajar: 0, errores: 0, faltan: 0, enCurso: false };

export const useEstadoSincro = create<EstadoSincro>(() => ({ fase: 'fuera', detalle: '', hora: null, correo: '', archivos: SIN_ARCHIVOS }));
const poner = (cambios: Partial<EstadoSincro>) => useEstadoSincro.setState(cambios);

// Línea sobre los archivos de los documentos ('' = nada que contar).
export function textoArchivos({ pendientesSubir, pendientesBajar, errores, faltan, enCurso }: EstadoArchivos): string {
  const cuantos = (n: number) => `${n} ${n === 1 ? 'documento' : 'documentos'}`;
  if (enCurso) {
    if (pendientesSubir) return `Subiendo documentos: ${pendientesSubir} ${pendientesSubir === 1 ? 'pendiente' : 'pendientes'}`;
    if (pendientesBajar) return `Bajando documentos: ${pendientesBajar} ${pendientesBajar === 1 ? 'pendiente' : 'pendientes'}`;
  }
  if (errores) {
    if (pendientesSubir) return `${cuantos(pendientesSubir)} no se ${pendientesSubir === 1 ? 'ha' : 'han'} podido subir; se reintentará.`;
    if (pendientesBajar) return `${cuantos(pendientesBajar)} no se ${pendientesBajar === 1 ? 'ha' : 'han'} podido bajar; se reintentará.`;
    return 'No se han podido sincronizar los documentos; se reintentará.';
  }
  if (faltan) return `${cuantos(faltan)} no ${faltan === 1 ? 'está' : 'están'} ni en este equipo ni en internet: abre la app donde se ${faltan === 1 ? 'adjuntó' : 'adjuntaron'}.`;
  return '';
}

// Texto de la línea de estado.
export function textoEstado({ fase, detalle, hora }: Pick<EstadoSincro, 'fase' | 'detalle' | 'hora'>): string {
  const reloj = hora ? `${hora.getHours()}:${String(hora.getMinutes()).padStart(2, '0')}` : '';
  switch (fase) {
    case 'fuera':
      return detalle || 'No has entrado: los datos solo están en este equipo.';
    case 'sincronizando':
      return 'Sincronizando…';
    case 'sincronizado':
      return `Sincronizado a las ${reloj}`;
    case 'pendiente':
      return detalle || 'Cambios pendientes de subir';
    case 'preguntar':
      return 'Hay datos aquí y en internet: elige qué hacer.';
    case 'error':
      return `Error: ${detalle}`;
  }
}

const MS_TRAS_CAMBIO = 2000;
const MS_PERIODO = 30000;

let cliente: SupabaseClient | null = null;
// Cambia al salir o cambiar de servicio: lo que estuviera a medias se abandona.
let generacion = 0;
let dejarDeEscuchar: (() => void) | null = null;
let escuchando = '';
let enCurso: Promise<void> | null = null;
let repetir = false;
let decisionPendiente: Decision | undefined;
let aplicando = false;
let esperaCambio: ReturnType<typeof setTimeout> | undefined;
let marcaEnMemoria: (Marca & { cuenta: string }) | null = null;

let archivosEnCurso: Promise<void> | null = null;
let repetirArchivos = false;

// Datos actuales del dispositivo.
function leerLocal(): Datos {
  const { talleres, coches, cerrados } = useAlmacen.getState();
  return { talleres, coches, cerrados };
}

// Pone en el dispositivo lo que viene de internet (sin que cuente como un cambio nuevo).
function aplicarLocal(datos: Datos) {
  aplicando = true;
  try {
    useAlmacen.getState().reemplazarTodo(datos);
  } finally {
    aplicando = false;
  }
}

// La base guardada, solo si es de esta misma cuenta y proyecto.
async function leerMarca(cuenta: string): Promise<(Marca & { cuenta: string }) | null> {
  try {
    const guardada = JSON.parse((await AsyncStorage.getItem(CLAVE_SINCRO)) ?? 'null');
    return guardada?.cuenta === cuenta && guardada.base ? guardada : null;
  } catch {
    return null;
  }
}

function dejarCanal() {
  dejarDeEscuchar?.();
  dejarDeEscuchar = null;
  escuchando = '';
  // Sin sesión tampoco se traen archivos.
  fijarTraerDeInternet(null);
}

// Una pasada de los archivos de los documentos con la cuenta que esté abierta ahora.
async function unaPasadaArchivos() {
  const actual = cliente;
  const mia = generacion;
  const vigente = () => mia === generacion;
  const local = almacenBlobs();
  const marca = marcaEnMemoria;
  if (Platform.OS !== 'web' || !local || !actual || !marca) return;
  const ponerArchivos = (archivos: EstadoArchivos) => {
    if (vigente()) poner({ archivos });
  };
  try {
    const { data } = await actual.auth.getSession();
    const usuario = data.session?.user.id;
    // La marca dice de qué cuenta son los datos: tiene que ser la de la sesión.
    if (!usuario || !vigente() || marca.cuenta !== `${SERVICIO.url}|${usuario}`) return;
    const { coches, cerrados = [] } = leerLocal();
    const antes = useEstadoSincro.getState().archivos;
    let progreso = { pendientesSubir: antes.pendientesSubir, pendientesBajar: antes.pendientesBajar, errores: antes.errores };
    ponerArchivos({ ...antes, enCurso: true });
    const resumen = await sincronizarArchivos({
      local,
      nube: nubeArchivosDe(actual, usuario),
      documentos: [...coches, ...cerrados].flatMap((c) => c.documentos ?? []),
      // Lo que internet aún referencia (un cambio de aquí sin subir) tampoco se borra.
      conservar: idsDocumentos([...marca.base.coches, ...(marca.base.cerrados ?? [])]),
      vigente,
      ahora: new Date(),
      alProgresar: (p) => {
        progreso = p;
        ponerArchivos({ ...p, faltan: antes.faltan, enCurso: true });
      },
    });
    ponerArchivos({ ...progreso, errores: resumen.errores, faltan: resumen.faltan, enCurso: false });
  } catch {
    // No se ha podido ni mirar lo que hay en internet: la siguiente pasada lo intenta otra vez.
    ponerArchivos({ ...SIN_ARCHIVOS, errores: 1 });
  }
}

// Sincroniza los archivos sin hacer esperar a nadie. Si ya hay una pasada, se repite al acabar.
function sincronizarArchivosAhora() {
  if (archivosEnCurso) {
    repetirArchivos = true;
    return;
  }
  // Con varias pestañas abiertas, solo una a la vez (turno aparte del de los datos).
  const conTurno = () =>
    Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.locks ? navigator.locks.request(`${CLAVE_SINCRO}-archivos`, unaPasadaArchivos) : unaPasadaArchivos();
  archivosEnCurso = (async () => {
    do {
      repetirArchivos = false;
      await conTurno();
    } while (repetirArchivos);
  })().finally(() => {
    archivosEnCurso = null;
  });
}

// Para que se pueda abrir un documento que todavía no se ha bajado.
function registrarTraer(actual: SupabaseClient, usuario: string) {
  const mia = generacion;
  fijarTraerDeInternet(async (id) => {
    if (mia !== generacion) return undefined;
    return nubeArchivosDe(actual, usuario).bajar(id);
  });
}

// Una sincronización completa.
async function unaPasada() {
  const actual = cliente;
  const mia = generacion;
  const vigente = () => mia === generacion;
  // Sin los datos del dispositivo leídos no se hace nada (parecerían borrados).
  if (!actual || !useAlmacen.persist.hasHydrated()) return;
  try {
    const { data, error } = await actual.auth.getSession();
    if (!vigente()) return;
    if (error) throw error;
    const sesion = data.session;
    if (!sesion) {
      dejarCanal();
      marcaEnMemoria = null;
      poner({ archivos: SIN_ARCHIVOS });
      // Si había una cuenta abierta y ya no hay sesión, se avisa (con «Salir» no se llega aquí con correo).
      if (useEstadoSincro.getState().correo) poner({ fase: 'error', detalle: 'Se ha cerrado la sesión: vuelve a entrar.', correo: '' });
      return;
    }
    const usuario = sesion.user.id;
    const cuenta = `${SERVICIO.url}|${usuario}`;
    poner({ correo: sesion.user.email ?? '' });
    if (escuchando !== cuenta) {
      dejarCanal();
      escuchando = cuenta;
      dejarDeEscuchar = escucharCambios(actual, usuario, () => void sincronizarAhora());
      registrarTraer(actual, usuario);
    }
    const marca = await leerMarca(cuenta);
    marcaEnMemoria = marca;
    const decision = decisionPendiente;
    // Mientras se espera la respuesta a la pregunta no se sincroniza.
    if (useEstadoSincro.getState().fase === 'preguntar' && !decision) return;
    poner({ fase: 'sincronizando', detalle: '' });
    const resultado = await sincronizarUna({
      remoto: remotoDe(actual, usuario),
      marca,
      decision,
      leerLocal,
      aplicarLocal,
      vigente,
      copiaPrevia: (datos) => hacerCopiaPrevia(cuenta, datos),
    });
    if (!vigente() || resultado.tipo === 'cancelado') return;
    if (resultado.tipo === 'preguntar') return poner({ fase: 'preguntar' });
    decisionPendiente = undefined;
    marcaEnMemoria = { ...resultado.marca, cuenta };
    await AsyncStorage.setItem(CLAVE_SINCRO, JSON.stringify(marcaEnMemoria));
    // Si se ha cambiado algo mientras tanto, queda pendiente (la siguiente pasada lo sube).
    const alDia = mismosDatos(leerLocal(), resultado.marca.base);
    poner({ fase: alDia ? 'sincronizado' : 'pendiente', detalle: '', hora: new Date() });
    // Los datos ya están: ahora los archivos, por su cuenta.
    sincronizarArchivosAhora();
  } catch (error) {
    if (!vigente()) return;
    if (esSinConexion(error)) poner({ fase: 'pendiente', detalle: 'Sin conexión: pendiente de subir' });
    else poner({ fase: 'error', detalle: textoError(error) });
  }
}

// Sincroniza ya. Si hay una en marcha, se hace otra al terminar.
export function sincronizarAhora(): Promise<void> {
  if (enCurso) {
    repetir = true;
    return enCurso;
  }
  // Con varias pestañas abiertas, solo sincroniza una a la vez.
  const conTurno = () =>
    Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.locks ? navigator.locks.request(CLAVE_SINCRO, unaPasada) : unaPasada();
  enCurso = (async () => {
    do {
      repetir = false;
      await conTurno();
    } while (repetir);
  })().finally(() => {
    enCurso = null;
  });
  return enCurso;
}

// Respuesta a la pregunta de la primera vez.
export function decidir(decision: Decision): Promise<void> {
  decisionPendiente = decision;
  return sincronizarAhora();
}

function clienteListo(): SupabaseClient {
  if (!cliente) throw new Error('La app todavía se está abriendo: prueba otra vez.');
  return cliente;
}

// Entrar con correo y contraseña.
export async function entrar(correo: string, contrasena: string): Promise<void> {
  const { error } = await clienteListo().auth.signInWithPassword({ email: correo.trim(), password: contrasena });
  if (error) throw new Error(textoError(error));
  await sincronizarAhora();
}

// Crear una cuenta. Devuelve un aviso si hay que confirmar el correo.
export async function crearCuenta(correo: string, contrasena: string): Promise<string> {
  const { data, error } = await clienteListo().auth.signUp({ email: correo.trim(), password: contrasena });
  if (error) throw new Error(textoError(error));
  if (!data.session) {
    // Con la confirmación activada, un correo ya usado llega sin «identidades».
    if (data.user?.identities?.length === 0) throw new Error('Ya hay una cuenta con ese correo: pulsa Entrar.');
    return 'Cuenta creada. Confirma el correo que te ha llegado y pulsa «Entrar».';
  }
  await sincronizarAhora();
  return '';
}

// Salir: los datos se quedan en el equipo. Se olvida la base: así, lo que se borre aquí con la
// sesión cerrada no se borra en internet al volver a entrar (si hay diferencias, se pregunta).
export async function salir(): Promise<void> {
  generacion++;
  dejarCanal();
  decisionPendiente = undefined;
  marcaEnMemoria = null;
  // Primero el correo: así el aviso de «sesión cerrada» no salta al salir a propósito.
  poner({ fase: 'fuera', detalle: '', hora: null, correo: '', archivos: SIN_ARCHIVOS });
  await cliente?.auth.signOut({ scope: 'local' });
  await AsyncStorage.removeItem(CLAVE_SINCRO);
}

// Vuelve a poner en el equipo los datos de antes de sincronizar. Antes se sale de la cuenta, para
// que lo de internet no se toque. Devuelve cómo deshacerlo.
export async function recuperarCopiaPrevia(copia: CopiaPrevia): Promise<() => void> {
  // Se comprueba antes de salir: si la copia está dañada, no se cambia nada.
  const datos = datosDeCopiaPrevia(copia);
  await salir();
  const antes = leerLocal();
  useAlmacen.getState().reemplazarTodo(datos);
  return () => useAlmacen.getState().restaurarDatos(antes);
}

// Al cambiar algo en el dispositivo: pendiente y, 2 segundos después, sincronizar.
function alCambiarDatos() {
  if (aplicando || !useEstadoSincro.getState().correo) return;
  const { fase } = useEstadoSincro.getState();
  if (fase === 'preguntar') return;
  if (!marcaEnMemoria || !mismosDatos(leerLocal(), marcaEnMemoria.base)) poner({ fase: 'pendiente', detalle: '' });
  clearTimeout(esperaCambio);
  esperaCambio = setTimeout(() => void sincronizarAhora(), MS_TRAS_CAMBIO);
}

// Arranca todo (con los datos del dispositivo ya leídos). Devuelve cómo pararlo.
export function iniciarSincro(): () => void {
  const probar = () => void sincronizarAhora();
  const dejarAlmacen = useAlmacen.subscribe(alCambiarDatos);
  const reloj = setInterval(probar, MS_PERIODO);
  const app = AppState.addEventListener('change', (estado) => {
    if (estado === 'active') probar();
  });
  // Otra pestaña ha guardado datos: se releen, para no tomar lo que falta aquí por borrado.
  const otraPestana = (e: StorageEvent) => {
    if (e.key === NOMBRE_ALMACEN) void useAlmacen.persist.rehydrate();
  };
  const web = Platform.OS === 'web' && typeof window !== 'undefined';
  if (web) {
    window.addEventListener('focus', probar);
    window.addEventListener('online', probar);
    window.addEventListener('storage', otraPestana);
  }
  cliente = crearCliente();
  // Supabase avisa de entradas y salidas (también desde otra pestaña). Se actúa fuera del aviso, como pide su librería.
  const { data: avisos } = cliente.auth.onAuthStateChange(() => void setTimeout(probar, 0));
  probar();
  return () => {
    generacion++;
    dejarCanal();
    avisos.subscription.unsubscribe();
    void cliente?.auth.stopAutoRefresh();
    cliente = null;
    clearInterval(reloj);
    clearTimeout(esperaCambio);
    dejarAlmacen();
    app.remove();
    if (web) {
      window.removeEventListener('focus', probar);
      window.removeEventListener('online', probar);
      window.removeEventListener('storage', otraPestana);
    }
  };
}
