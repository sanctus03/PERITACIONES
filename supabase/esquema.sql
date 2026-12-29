-- =============================================================================
-- PERITAR: TABLA PARA LA SINCRONIZACIÓN POR INTERNET
-- -----------------------------------------------------------------------------
-- La tabla ya está creada en el proyecto. Este archivo la deja apuntada: si
-- hubiera que rehacerla, se pega TODO en Supabase -> SQL Editor y se pulsa
-- "Run". Se puede ejecutar varias veces sin estropear nada (no borra datos).
-- =============================================================================

-- Una fila por usuario con todos sus datos.
create table if not exists public.peritar_real (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  contenido jsonb not null,           -- Talleres, coches y cerrados.
  version bigint not null,            -- Sube de uno en uno: evita pisarse entre equipos.
  actualizado timestamptz default now()
);

-- Seguridad por filas (RLS): sin una política que lo permita, nadie ve ni cambia nada.
-- Es lo que protege los datos (la clave que va en la app es pública).
alter table public.peritar_real enable row level security;

-- Cada usuario que ha entrado solo puede ver, crear y cambiar SU fila. No se puede borrar.
drop policy if exists "ver mi fila" on public.peritar_real;
create policy "ver mi fila" on public.peritar_real
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "crear mi fila" on public.peritar_real;
create policy "crear mi fila" on public.peritar_real
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "cambiar mi fila" on public.peritar_real;
create policy "cambiar mi fila" on public.peritar_real
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Permisos sobre la tabla: sin sesión, ninguno; con sesión, leer, crear y cambiar.
revoke all on public.peritar_real from anon;
grant select, insert, update on public.peritar_real to authenticated;

-- Avisar en tiempo real a los demás equipos cuando cambia la fila.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'peritar_real') then
    alter publication supabase_realtime add table public.peritar_real;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- ARCHIVOS DE LOS DOCUMENTOS (Supabase Storage)
-- Almacén PRIVADO, con una carpeta por usuario (25 MB por archivo como mucho).
-- No hay política para cambiar: un archivo subido no se sustituye.
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('peritar-real-documentos', 'peritar-real-documentos', false, 26214400)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

drop policy if exists "real documentos: ver los mios" on storage.objects;
create policy "real documentos: ver los mios" on storage.objects
  for select to authenticated using (bucket_id = 'peritar-real-documentos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "real documentos: subir los mios" on storage.objects;
create policy "real documentos: subir los mios" on storage.objects
  for insert to authenticated with check (bucket_id = 'peritar-real-documentos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "real documentos: borrar los mios" on storage.objects;
create policy "real documentos: borrar los mios" on storage.objects
  for delete to authenticated using (bucket_id = 'peritar-real-documentos' and (storage.foldername(name))[1] = (select auth.uid())::text);
