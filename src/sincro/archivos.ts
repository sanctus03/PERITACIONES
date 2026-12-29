// =============================================================================
// UNA PASADA DE SINCRONIZACIÓN DE LOS ARCHIVOS (LOS DOCUMENTOS ADJUNTOS)
// -----------------------------------------------------------------------------
// La ficha de cada documento viaja con los datos del coche (motor.ts). Aquí van
// los BYTES: lo que está en el equipo y no en internet se sube; lo que está en
// internet y no en el equipo se baja. Como el motor, no sabe nada de Supabase:
// así se puede probar con un «internet» de mentira.
// Reglas importantes:
//   - Un id es siempre el mismo archivo (sustituir un documento crea un id
//     nuevo): basta con comparar ids, nunca hay que volver a subir.
//   - Del equipo NUNCA se borra nada desde aquí.
//   - En internet solo se borra lo que no usa ningún documento Y se subió hace
//     más de 7 días (una ficha que aún no ha llegado no pierde su archivo).
// =============================================================================

// Almacén del equipo y tipos.
import type { AlmacenBlobs } from '@/datos/documentos';
import type { Documento } from '@/datos/tipos';

// Lo que hace falta saber hacer con internet (lo implementa nubeArchivos.ts).
export interface NubeArchivos {
  listar: () => Promise<{ id: string; creado: Date }[]>; // Todos los archivos de esta cuenta.
  subir: (id: string, archivo: Blob, mime: string) => Promise<'subido' | 'ya-estaba'>;
  bajar: (id: string) => Promise<Blob>;
  borrar: (ids: string[]) => Promise<void>;
}

// Margen antes de borrar de internet un archivo que no usa nadie.
export const DIAS_MARGEN_BORRADO = 7;

// Lo que queda por hacer y lo que ha fallado (para enseñarlo mientras dura la pasada).
export interface Progreso {
  pendientesSubir: number;
  pendientesBajar: number;
  errores: number;
}

export interface ResumenArchivos {
  subidos: number;
  bajados: number;
  borrados: number;
  errores: number;
  faltan: number; // Documentos que no están ni en este equipo ni en internet.
}

interface Opciones {
  local: AlmacenBlobs;
  nube: NubeArchivos;
  documentos: Documento[]; // Los de los coches abiertos y los cerrados.
  conservar?: Set<string>; // Otros ids que tampoco se pueden borrar de internet (los de la última base sincronizada).
  vigente: () => boolean; // ¿Sigue siendo la misma cuenta?
  ahora: Date;
  alProgresar?: (progreso: Progreso) => void;
}

// Sincroniza los archivos una vez. Si no se puede ni listar internet, sale como excepción;
// el fallo de un archivo suelto se cuenta y se sigue con los demás.
export async function sincronizarArchivos({ local, nube, documentos, conservar, vigente, ahora, alProgresar }: Opciones): Promise<ResumenArchivos> {
  const resumen: ResumenArchivos = { subidos: 0, bajados: 0, borrados: 0, errores: 0, faltan: 0 };
  if (!vigente()) return resumen;
  const enInternet = await nube.listar();
  if (!vigente()) return resumen;
  const idsInternet = new Set(enInternet.map((a) => a.id));
  const idsLocales = new Set(await local.listar());
  // Cada documento una sola vez.
  const referenciados = new Map(documentos.map((d) => [d.id, d]));
  const porSubir = [...referenciados.values()].filter((d) => idsLocales.has(d.id) && !idsInternet.has(d.id));
  const porBajar = [...referenciados.values()].filter((d) => !idsLocales.has(d.id) && idsInternet.has(d.id));
  resumen.faltan = [...referenciados.keys()].filter((id) => !idsLocales.has(id) && !idsInternet.has(id)).length;

  const progreso: Progreso = { pendientesSubir: porSubir.length, pendientesBajar: porBajar.length, errores: 0 };
  const avisar = () => {
    if (vigente()) alProgresar?.({ ...progreso });
  };
  avisar();

  // Subir, de uno en uno.
  for (const d of porSubir) {
    if (!vigente()) return resumen;
    try {
      const archivo = await local.leer(d.id);
      // Borrado mientras tanto: ya no hay nada que subir.
      if (archivo) {
        // «ya-estaba» también vale: lo ha subido otro equipo o una pestaña.
        await nube.subir(d.id, archivo, d.mime);
        resumen.subidos++;
      }
      progreso.pendientesSubir--;
    } catch {
      progreso.errores = ++resumen.errores;
    }
    avisar();
  }

  // Bajar, de uno en uno.
  for (const d of porBajar) {
    if (!vigente()) return resumen;
    try {
      const archivo = await nube.bajar(d.id);
      if (!vigente()) return resumen;
      await local.guardar(d.id, new Blob([archivo], { type: d.mime || archivo.type }));
      resumen.bajados++;
      progreso.pendientesBajar--;
    } catch {
      progreso.errores = ++resumen.errores;
    }
    avisar();
  }

  // Limpiar internet. Sin ningún documento no se borra nada: puede ser un estado raro
  // (datos a medio cargar, por ejemplo) y sería borrarlo todo.
  if (referenciados.size === 0 || !vigente()) return resumen;
  const limite = ahora.getTime() - DIAS_MARGEN_BORRADO * 24 * 60 * 60 * 1000;
  const sobran = enInternet.filter((a) => !referenciados.has(a.id) && !conservar?.has(a.id) && a.creado.getTime() < limite).map((a) => a.id);
  if (sobran.length) {
    try {
      await nube.borrar(sobran);
      resumen.borrados = sobran.length;
    } catch {
      progreso.errores = ++resumen.errores;
      avisar();
    }
  }
  return resumen;
}
