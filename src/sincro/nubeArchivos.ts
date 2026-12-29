// =============================================================================
// SUPABASE STORAGE: LOS ARCHIVOS DE LOS DOCUMENTOS DEL USUARIO
// -----------------------------------------------------------------------------
// Un almacén («bucket») PRIVADO con una carpeta por usuario: «id-de-usuario/id-del-documento».
// La seguridad la pone la base de datos (ver supabase/esquema.sql): cada uno solo
// puede ver, subir y borrar lo de su carpeta. No se puede sustituir un archivo.
// =============================================================================

import type { SupabaseClient } from '@supabase/supabase-js';

// Nombre del almacén y lo que se espera de él.
import { BUCKET_DOCUMENTOS } from './ajustes';
import type { NubeArchivos } from './archivos';

// Archivos que se piden o se borran de cada vez.
const POR_PAGINA = 1000;
const POR_BORRADO = 100;

export function nubeArchivosDe(cliente: SupabaseClient, usuario: string): NubeArchivos {
  const almacen = () => cliente.storage.from(BUCKET_DOCUMENTOS);
  const ruta = (id: string) => `${usuario}/${id}`;
  return {
    listar: async () => {
      const archivos: { id: string; creado: Date }[] = [];
      for (let desde = 0; ; desde += POR_PAGINA) {
        const { data, error } = await almacen().list(usuario, { limit: POR_PAGINA, offset: desde, sortBy: { column: 'name', order: 'asc' } });
        if (error) throw error;
        for (const f of data) {
          // Sin id es una carpeta, no un archivo. Sin fecha se toma como recién subido (así no se borra).
          if (f.id) archivos.push({ id: f.name, creado: f.created_at ? new Date(f.created_at) : new Date() });
        }
        if (data.length < POR_PAGINA) return archivos;
      }
    },
    subir: async (id, archivo, mime) => {
      // Con un Blob, la librería toma el tipo del propio Blob.
      const conTipo = mime && archivo.type !== mime ? new Blob([archivo], { type: mime }) : archivo;
      const { error } = await almacen().upload(ruta(id), conTipo, { upsert: false, contentType: mime || undefined });
      if (!error) return 'subido';
      // Ya estaba: el id es siempre el mismo archivo, así que vale.
      if (String((error as { statusCode?: unknown }).statusCode) === '409' || /already exists|duplicate/i.test(error.message)) return 'ya-estaba';
      throw error;
    },
    bajar: async (id) => {
      const { data, error } = await almacen().download(ruta(id));
      if (error) throw error;
      return data;
    },
    borrar: async (ids) => {
      for (let i = 0; i < ids.length; i += POR_BORRADO) {
        const { error } = await almacen().remove(ids.slice(i, i + POR_BORRADO).map(ruta));
        if (error) throw error;
      }
    },
  };
}
