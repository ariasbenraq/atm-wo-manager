-- Tabla `legajo`: equivalencia nombre del CE (técnico) -> legajo.
-- El Excel de rutas de PMs trae el nombre del CE pero no el legajo; la importación
-- de Wo's lo resuelve contra esta tabla (src/lib/legajos.js).
--
-- Se llena al aplicar la migración comparando los datos del proyecto:
--   1) profiles  (nombre + apellido, y full_name) con legajo asignado
--   2) workorders (ce -> legajo ya registrados; si un CE tiene varios, el más frecuente)
-- Lo que no se pueda deducir lo agrega un administrador (insert en esta tabla).

create or replace function public.normalizar_nombre(t text)
returns text
language sql immutable
as $$
  select trim(regexp_replace(
    lower(translate(coalesce(t, ''),
      'ÁÀÄÂáàäâÉÈËÊéèëêÍÌÏÎíìïîÓÒÖÔóòöôÚÙÜÛúùüûÑñ',
      'AAAAaaaaEEEEeeeeIIIIiiiiOOOOooooUUUUuuuuNn')),
    '[^a-z0-9]+', ' ', 'g'));
$$;

create table if not exists public.legajo (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,                -- nombre tal como aparece (CE / perfil)
  nombre_clave text not null,          -- nombre normalizado (sin tildes, minúsculas)
  legajo text not null,                -- legajo normalizado (mayúsculas, sin espacios)
  fuente text not null default 'manual' check (fuente in ('perfil', 'workorders', 'manual')),
  created_at timestamptz not null default now(),
  constraint legajo_nombre_clave_key unique (nombre_clave),
  constraint legajo_no_vacio check (nombre_clave <> '' and legajo <> '')
);

create index if not exists legajo_legajo_idx on public.legajo (legajo);

alter table public.legajo enable row level security;

drop policy if exists "Legajo: lectura autenticados" on public.legajo;
create policy "Legajo: lectura autenticados"
  on public.legajo for select to authenticated using (true);

drop policy if exists "Legajo: solo admin escribe" on public.legajo;
create policy "Legajo: solo admin escribe"
  on public.legajo for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 1) Perfiles con legajo (nombre + apellido y nombre completo)
insert into public.legajo (nombre, nombre_clave, legajo, fuente)
select distinct on (clave) nombre, clave, leg, 'perfil'
from (
  select trim(p.nombre || ' ' || p.apellido) as nombre,
         public.normalizar_nombre(p.nombre || ' ' || p.apellido) as clave,
         upper(regexp_replace(p.legajo, '\s', '', 'g')) as leg
  from public.profiles p
  where p.legajo <> '' and trim(p.nombre || ' ' || p.apellido) <> ''
  union all
  select trim(p.full_name), public.normalizar_nombre(p.full_name),
         upper(regexp_replace(p.legajo, '\s', '', 'g'))
  from public.profiles p
  where p.legajo <> '' and trim(p.full_name) <> ''
) x
where clave <> ''
order by clave
on conflict (nombre_clave) do nothing;

-- 2) CE de workorders ya cargadas que tienen legajo (el legajo más frecuente por CE)
insert into public.legajo (nombre, nombre_clave, legajo, fuente)
select distinct on (clave) nombre, clave, leg, 'workorders'
from (
  select trim(w.ce) as nombre,
         public.normalizar_nombre(w.ce) as clave,
         upper(regexp_replace(w.legajo, '\s', '', 'g')) as leg,
         count(*) as n
  from public.workorders w
  where trim(w.ce) <> '' and trim(w.legajo) <> ''
  group by 1, 2, 3
) x
where clave <> ''
order by clave, n desc
on conflict (nombre_clave) do nothing;
