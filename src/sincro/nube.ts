// =============================================================================
// SUPABASE: CLIENTE Y LA FILA DE DATOS DEL USUARIO
// -----------------------------------------------------------------------------
// Una tabla, «peritar_real», con UNA fila por usuario (ver supabase/esquema.sql).
// La seguridad la pone la base de datos: cada uno solo puede ver y cambiar la suya.
// =============================================================================

// Almacenamiento del dispositivo (en la web, localStorage).
import AsyncStorage from '@react-native-async-storage/async-storage';
// Cliente de Supabase.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Nombres y tipos.
import { CLAVE_SESION, SERVICIO } from './ajustes';
import type { Remoto } from './motor';
import type { Datos } from '@/datos/tipos';

const TABLA = 'peritar_real';
// Segundos que se espera una respuesta (para que una conexión colgada no bloquee la sincronización).
const ESPERA_SEGUNDOS = 20;
// Los archivos (hasta 25 MB) tardan más en subir o bajar con una conexión lenta.
const ESPERA_SEGUNDOS_ARCHIVOS = 180;

// Crea el cliente. La sesión se guarda con su propio nombre.
export function crearCliente(): SupabaseClient {
  return createClient(SERVICIO.url, SERVICIO.clave, {
    auth: { storage: AsyncStorage, storageKey: CLAVE_SESION, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    global: {
      fetch: (direccion, opciones) => {
        const corte = new AbortController();
        const segundos = String(direccion).includes('/storage/v1/object/') ? ESPERA_SEGUNDOS_ARCHIVOS : ESPERA_SEGUNDOS;
        const reloj = setTimeout(() => corte.abort(), segundos * 1000);
        return fetch(direccion, { ...opciones, signal: opciones?.signal ?? corte.signal }).finally(() => clearTimeout(reloj));
      },
    },
  });
}

// Comprueba lo que llega de internet. Si no tiene la forma esperada, error (y no se toca nada).
export function leerContenido(contenido: unknown): Datos {
  const objeto = (contenido ?? {}) as Record<string, unknown>;
  const lista = <T>(valor: unknown): T[] => {
    if (!Array.isArray(valor) || !valor.every((f) => f && typeof f === 'object' && typeof (f as { id?: unknown }).id === 'string')) {
      throw new Error('Los datos de internet no tienen el formato esperado.');
    }
    return valor as T[];
  };
  return { talleres: lista(objeto.talleres), coches: lista(objeto.coches), cerrados: lista(objeto.cerrados ?? []) };
}

// Leer, crear y actualizar la fila de un usuario.
export function remotoDe(cliente: SupabaseClient, usuario: string): Remoto {
  return {
    leer: async () => {
      const { data, error } = await cliente.from(TABLA).select('contenido, version').eq('user_id', usuario).maybeSingle();
      if (error) throw error;
      return data ? { contenido: leerContenido(data.contenido), version: Number(data.version) } : null;
    },
    insertar: async (contenido) => {
      const { error } = await cliente.from(TABLA).insert({ user_id: usuario, contenido, version: 1 });
      // 23505 = ya había fila (otro equipo la creó a la vez).
      if (error?.code === '23505') return false;
      if (error) throw error;
      return true;
    },
    actualizar: async (contenido, versionEsperada) => {
      const { data, error } = await cliente
        .from(TABLA)
        .update({ contenido, version: versionEsperada + 1, actualizado: new Date().toISOString() })
        .eq('user_id', usuario)
        .eq('version', versionEsperada)
        .select('version');
      if (error) throw error;
      // Ninguna fila cambiada = alguien subió otra versión antes.
      return data.length > 0;
    },
  };
}

// Escucha los cambios de la fila del usuario (tiempo real). Devuelve cómo dejar de escuchar.
export function escucharCambios(cliente: SupabaseClient, usuario: string, alCambiar: () => void): () => void {
  const canal = cliente
    .channel(`peritar-sincro-${usuario}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: TABLA, filter: `user_id=eq.${usuario}` }, alCambiar)
    .subscribe();
  return () => void cliente.removeChannel(canal);
}
