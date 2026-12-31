-- =====================================================================
--  Cabina (música) — vive en el mismo proyecto de Supabase que Gastos,
--  pero en su propio esquema `musica`. No toca `finanzas` ni `public`,
--  salvo por las funciones `public.musica_*`, que son la puerta de
--  entrada de la app (así no hay que cambiar los "Exposed schemas"
--  que comparten las demás apps).
-- =====================================================================
create schema if not exists musica;
revoke all on schema musica from public;
grant usage on schema musica to authenticated;

create table musica.projects (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id         uuid not null,
  name       text not null check (char_length(name) between 1 and 120),
  genre      text not null default '' check (char_length(genre) <= 40),
  data       jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) < 1000000),
  updated_at bigint not null, -- milisegundos, reloj del teléfono: decide qué versión es más nueva
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);
comment on table musica.projects is 'Cabina: canciones de cada usuario.';

create table musica.settings (
  user_id           uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  spotify_client_id text check (spotify_client_id ~ '^[0-9a-f]{32}$'), -- identificador público, no es un secreto
  updated_at        timestamptz not null default now()
);
comment on table musica.settings is 'Cabina: ajustes de cada usuario.';

alter table musica.projects enable row level security;
alter table musica.settings enable row level security;

create policy "projects own" on musica.projects for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "settings own" on musica.settings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on musica.projects, musica.settings to authenticated;

-- Todas son `security invoker`: corren con los permisos de quien llama y la seguridad por fila aplica igual.
create function public.musica_projects_list() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'updated_at', p.updated_at)), '[]'::jsonb)
  from musica.projects p where p.user_id = (select auth.uid());
$$;

create function public.musica_project_get(p_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select p.data from musica.projects p where p.user_id = (select auth.uid()) and p.id = p_id;
$$;

create function public.musica_project_save(p_id uuid, p_name text, p_genre text, p_data jsonb, p_updated bigint) returns void
language sql security invoker set search_path = '' as $$
  insert into musica.projects as t (id, name, genre, data, updated_at)
  values (p_id, p_name, coalesce(p_genre, ''), p_data, p_updated)
  on conflict (user_id, id) do update
    set name = excluded.name, genre = excluded.genre, data = excluded.data, updated_at = excluded.updated_at
    where excluded.updated_at >= t.updated_at; -- una versión vieja nunca pisa a una nueva
$$;

create function public.musica_project_delete(p_id uuid) returns void
language sql security invoker set search_path = '' as $$
  delete from musica.projects p where p.user_id = (select auth.uid()) and p.id = p_id;
$$;

create function public.musica_settings_get() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('spotify_client_id', s.spotify_client_id) from musica.settings s where s.user_id = (select auth.uid());
$$;

create function public.musica_settings_save(p_spotify_client_id text) returns void
language sql security invoker set search_path = '' as $$
  insert into musica.settings (spotify_client_id) values (p_spotify_client_id)
  on conflict (user_id) do update set spotify_client_id = excluded.spotify_client_id, updated_at = now();
$$;

revoke execute on function public.musica_projects_list(), public.musica_project_get(uuid),
  public.musica_project_save(uuid, text, text, jsonb, bigint), public.musica_project_delete(uuid),
  public.musica_settings_get(), public.musica_settings_save(text) from public, anon;
grant execute on function public.musica_projects_list(), public.musica_project_get(uuid),
  public.musica_project_save(uuid, text, text, jsonb, bigint), public.musica_project_delete(uuid),
  public.musica_settings_get(), public.musica_settings_save(text) to authenticated;
