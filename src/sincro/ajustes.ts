// =============================================================================
// AJUSTES DE LA SINCRONIZACIÓN POR INTERNET
// -----------------------------------------------------------------------------
// El servicio (Supabase) va escrito aquí: así no hay que pegar nada en la app.
//
// ¿Es seguro que la dirección y la clave estén en el código? Sí: la clave
// «publishable» es PÚBLICA por diseño (cualquiera puede verla en la web). No da
// acceso a ningún dato: la protección es la RLS de la base de datos (ver
// supabase/esquema.sql), que solo deja a cada cuenta ver y cambiar SU fila.
// La clave que NUNCA debe aparecer aquí es la secreta («sb_secret_…» o
// «service_role»), que se salta esa protección.
//
// Las claves de localStorage de la sincronización empiezan TODAS por
// «peritar-sincro-». NO CAMBIARLAS: se perderían la sesión, la base de la
// mezcla y la copia de antes de sincronizar.
// =============================================================================

// Dirección del proyecto y clave pública.
export const SERVICIO = {
  url: 'https://sgzaafkaioiamjqotmjk.supabase.co',
  clave: 'sb_publishable_8fBOZQyQBv9YMvC_hq3ZYQ_QdK1pfcI',
};

// Sesión de Supabase (la guarda su librería).
export const CLAVE_SESION = 'peritar-sincro-sesion';
// Última «base» sincronizada y su versión.
export const CLAVE_SINCRO = 'peritar-sincro-base';
// Copia de los datos del equipo hecha antes de la primera sincronización.
export const CLAVE_COPIA_PREVIA = 'peritar-sincro-copia-previa';
// Almacén privado de Supabase Storage con los archivos de los documentos
// (el de la sandbox es otro: «peritar-sandbox-documentos»). NO CAMBIARLO.
export const BUCKET_DOCUMENTOS = 'peritar-real-documentos';
