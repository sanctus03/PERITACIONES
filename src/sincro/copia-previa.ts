// =============================================================================
// COPIA DE SEGURIDAD ANTES DE SINCRONIZAR POR PRIMERA VEZ
// -----------------------------------------------------------------------------
// La primera vez que un equipo sincroniza con una cuenta, antes de subir o
// cambiar nada se guarda lo que había:
//   1. en el propio equipo (sin los archivos adjuntos), para poder recuperarlo
//      con un botón desde Datos → Internet;
//   2. en un archivo de copia normal (con los adjuntos, como «Guardar copia de
//      seguridad»), que se descarga solo.
// =============================================================================

// Almacenamiento del dispositivo.
import AsyncStorage from '@react-native-async-storage/async-storage';

// Copias de la app, fechas y archivos.
import { fechaIso, hoy } from '@/datos/calculos';
import { crearCopia, leerCopiaCompleta, MARCA_COPIA } from '@/datos/copia';
import { reunirArchivos } from '@/datos/documentos';
import type { Datos } from '@/datos/tipos';
import { descargarArchivo } from '@/features/copia/archivos';
// Piezas de la sincronización.
import { CLAVE_COPIA_PREVIA } from './ajustes';
import { mismosDatos } from './mezcla';

export interface CopiaPrevia {
  fecha: string; // Cuándo se hizo (ISO).
  cuenta: string; // Con qué cuenta se iba a sincronizar.
  datos: Datos; // Talleres, coches y cerrados.
}

// Nombre del archivo descargado.
export function nombreCopiaPrevia(fechaIsoHoy: string): string {
  return `${MARCA_COPIA}-copia-antes-de-sincronizar-${fechaIsoHoy}.json`;
}

// La copia guardada en el equipo (null si no hay o está dañada).
export async function leerCopiaPrevia(): Promise<CopiaPrevia | null> {
  try {
    const guardada = JSON.parse((await AsyncStorage.getItem(CLAVE_COPIA_PREVIA)) ?? 'null') as CopiaPrevia | null;
    return guardada?.datos ? guardada : null;
  } catch {
    return null;
  }
}

// Hace la copia. Si algo falla, lanza un error y NO se debe sincronizar.
export async function hacerCopiaPrevia(cuenta: string, datos: Datos): Promise<void> {
  // Ya está hecha (un intento anterior se quedó a medias, por ejemplo sin conexión): no se repite.
  const anterior = await leerCopiaPrevia();
  if (anterior?.cuenta === cuenta && mismosDatos(anterior.datos, datos)) return;
  const momento = new Date();
  const copia: CopiaPrevia = { fecha: momento.toISOString(), cuenta, datos };
  // Primero en el equipo: si no cabe, se para aquí.
  await AsyncStorage.setItem(CLAVE_COPIA_PREVIA, JSON.stringify(copia));
  try {
    // Los archivos adjuntos van en la descarga; si no se pueden leer, la copia sale sin ellos.
    const archivos = await reunirArchivos([...datos.coches, ...(datos.cerrados ?? [])]).then(
      (r) => r.archivos,
      () => undefined,
    );
    await descargarArchivo(nombreCopiaPrevia(fechaIso(hoy())), crearCopia(datos, momento, archivos));
  } catch (error) {
    // Sin archivo descargado se volverá a intentar entera.
    await AsyncStorage.removeItem(CLAVE_COPIA_PREVIA);
    throw error;
  }
}

// Los datos de la copia, comprobados campo a campo como cualquier copia.
export function datosDeCopiaPrevia(copia: CopiaPrevia): Datos {
  return leerCopiaCompleta(crearCopia(copia.datos, new Date(copia.fecha))).datos;
}
