-- Fianza · Paso 2: sincronización entre dispositivos, fotos/audios y avisos con la app cerrada.
-- Pegar completo en Supabase → SQL Editor → Run. Se puede correr más de una vez sin romper nada.

-- =====================================================================
-- 1. Datos de la app (una sola tabla para todo)
-- =====================================================================
-- Cada registro es un elemento de una colección de la app (un movimiento, una nota, un ingreso
-- fijo...). "data" guarda el objeto tal cual lo usa la app. Así no hace falta cambiar la base
-- de datos cada vez que la app agrega un campo.
create table if not exists public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  collection text not null check (collection in (
    'transactions', 'debts', 'subscriptions', 'notes', 'incomes', 'fixed_payments', 'saved', 'meta'
  )),
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),        -- cuándo cambió en el dispositivo
  deleted_at timestamptz,                              -- borrado (se conserva para avisar a los demás)
  server_updated_at timestamptz not null default now(), -- cuándo llegó al servidor (para bajar cambios)
  primary key (user_id, collection, id)
);

create index if not exists records_pull_idx on public.records (user_id, server_updated_at);

-- La hora del servidor la pone el servidor: un dispositivo con el reloj mal no puede
-- hacer que otro se salte cambios.
create or replace function public.records_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.server_updated_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists records_touch on public.records;
create trigger records_touch before insert or update on public.records
  for each row execute function public.records_touch();

alter table public.records enable row level security;
drop policy if exists "records: solo el dueño" on public.records;
create policy "records: solo el dueño" on public.records
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Subir cambios: gana el más reciente. Si otro dispositivo ya guardó una versión más nueva,
-- la vieja no la pisa. Devuelve cuántos registros se aplicaron.
create or replace function public.push_records(payload jsonb)
returns integer
language sql security invoker set search_path = '' as $$
  with input as (
    select r->>'collection' as collection,
           r->>'id' as id,
           r->'data' as data,
           coalesce((r->>'updated_at')::timestamptz, now()) as updated_at,
           (r->>'deleted_at')::timestamptz as deleted_at
    from jsonb_array_elements(payload) as r
  ), applied as (
    insert into public.records as t (user_id, collection, id, data, updated_at, deleted_at)
    select auth.uid(), collection, id, data, updated_at, deleted_at from input
    on conflict (user_id, collection, id) do update
      set data = excluded.data, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
      where excluded.updated_at >= t.updated_at
    returning 1
  )
  select count(*)::integer from applied;
$$;

revoke execute on function public.push_records(jsonb) from public, anon;
grant execute on function public.push_records(jsonb) to authenticated;

-- =====================================================================
-- 2. Avisos con la app cerrada (Web Push)
-- =====================================================================
-- Un registro por dispositivo donde activaste los avisos (iPhone, PC...).
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  device text,
  created_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;
drop policy if exists "push: solo el dueño" on public.push_subscriptions;
create policy "push: solo el dueño" on public.push_subscriptions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Qué avisos ya se mandaron, para no repetirlos. Solo la usa la función del servidor:
-- tiene RLS activado y ninguna política, así que desde la app no se puede leer ni escribir.
create table if not exists public.push_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  note_id text not null,
  due_at timestamptz not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, note_id, due_at)
);
alter table public.push_log enable row level security;

-- Recordatorios que ya llegaron a su hora y nadie avisó todavía (de las últimas 2 horas).
-- Se saltan los que la app ya mostró abierta (notified_at después de la hora) y los hechos o borrados.
create or replace function public.due_reminders(window_minutes integer default 120)
returns table (user_id uuid, note_id text, due_at timestamptz, text text)
language sql security definer set search_path = '' as $$
  select r.user_id, r.id, (r.data->>'due_at')::timestamptz, r.data->>'text'
  from public.records r
  where r.collection = 'notes'
    and r.deleted_at is null
    and r.data->>'deleted_at' is null
    and coalesce((r.data->>'done')::boolean, false) = false
    and r.data->>'due_at' is not null
    and (r.data->>'due_at')::timestamptz <= now()
    and (r.data->>'due_at')::timestamptz > now() - make_interval(mins => window_minutes)
    and (r.data->>'notified_at' is null
         or (r.data->>'notified_at')::timestamptz < (r.data->>'due_at')::timestamptz)
    and not exists (
      select 1 from public.push_log l
      where l.user_id = r.user_id and l.note_id = r.id and l.due_at = (r.data->>'due_at')::timestamptz
    );
$$;

revoke execute on function public.due_reminders(integer) from public, anon, authenticated;
grant execute on function public.due_reminders(integer) to service_role;

-- =====================================================================
-- 3. Fotos y audios de "Guardado" (Storage)
-- =====================================================================
-- Carpeta privada por usuario: media/<tu-id>/<id-del-archivo>. Máximo 25 MB por archivo.
insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', false, 26214400)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

drop policy if exists "media: ver lo mío" on storage.objects;
create policy "media: ver lo mío" on storage.objects for select to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "media: subir lo mío" on storage.objects;
create policy "media: subir lo mío" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "media: cambiar lo mío" on storage.objects;
create policy "media: cambiar lo mío" on storage.objects for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "media: borrar lo mío" on storage.objects;
create policy "media: borrar lo mío" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
