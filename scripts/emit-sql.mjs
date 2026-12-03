import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const people = JSON.parse(readFileSync(join(root, "src/data/orgSeed.json"), "utf8"));
const sqlPath = join(root, "supabase/migrations/20261203180000_rrhh_init.sql");

const quote = (value) => (value === null || value === undefined ? "null" : `'${String(value).replaceAll("'", "''")}'`);

const inserts = people
  .map(
    (person) => `insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values (${quote(person.id)}, ${quote(person.sede)}, ${quote(person.nombre)}, ${quote(person.cargo)}, ${quote(person.area)}, ${quote(person.email)}, ${quote(person.managerId)}, null, 'organigrama', ${person.orden})
on conflict (id) do nothing;`,
  )
  .join("\n\n");

const sql = `-- Robot entrevistador de RRHH (RED Intelfon).
-- Crea solo objetos con prefijo rrhh_. No altera, borra ni lee tablas de otras apps.
-- Reejecutar es seguro: no borra filas y la semilla no pisa nombres ya capturados.
--
-- RLS de este MVP interno: el rol anon puede leer y escribir SOLO estas tablas.
-- La anon key queda en el front. No es una puerta real. No publiques el sitio
-- en internet abierto sin cambiar estas políticas.

create table if not exists public.rrhh_personas (
  id uuid primary key,
  sede text not null check (sede in ('sv', 'gt')),
  nombre text,
  cargo text not null,
  area text not null,
  email text,
  manager_id uuid references public.rrhh_personas (id) on delete set null,
  reporta_a_texto text,
  origen text not null default 'organigrama' check (origen in ('organigrama', 'entrevista')),
  orden integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists rrhh_personas_sede_idx on public.rrhh_personas (sede);
create index if not exists rrhh_personas_manager_idx on public.rrhh_personas (manager_id);

create table if not exists public.rrhh_sesiones (
  id uuid primary key default gen_random_uuid(),
  sede text not null check (sede in ('sv', 'gt')),
  persona_id uuid not null references public.rrhh_personas (id) on delete cascade,
  estado text not null default 'en_curso' check (estado in ('en_curso', 'completada')),
  iniciada_en timestamptz not null default now(),
  cerrada_en timestamptz
);

create index if not exists rrhh_sesiones_persona_idx on public.rrhh_sesiones (persona_id);
create index if not exists rrhh_sesiones_sede_idx on public.rrhh_sesiones (sede);

create table if not exists public.rrhh_mensajes (
  id uuid primary key default gen_random_uuid(),
  sesion_id uuid not null references public.rrhh_sesiones (id) on delete cascade,
  sede text not null check (sede in ('sv', 'gt')),
  persona_id uuid not null references public.rrhh_personas (id) on delete cascade,
  rol text not null check (rol in ('robot', 'persona')),
  texto text not null,
  creado_en timestamptz not null default now()
);

create index if not exists rrhh_mensajes_sesion_idx on public.rrhh_mensajes (sesion_id, creado_en);
create index if not exists rrhh_mensajes_persona_idx on public.rrhh_mensajes (persona_id);

create table if not exists public.rrhh_tareas (
  id uuid primary key default gen_random_uuid(),
  sesion_id uuid not null references public.rrhh_sesiones (id) on delete cascade,
  sede text not null check (sede in ('sv', 'gt')),
  persona_id uuid not null references public.rrhh_personas (id) on delete cascade,
  nombre text not null,
  pasos jsonb not null default '[]'::jsonb,
  duracion text,
  periodicidad text,
  sentimiento text,
  alcance text not null default 'propia' check (alcance in ('propia', 'equipo')),
  orden integer not null default 0,
  creado_en timestamptz not null default now()
);

create index if not exists rrhh_tareas_persona_idx on public.rrhh_tareas (persona_id);

create or replace function public.rrhh_same_sede()
returns trigger
language plpgsql
as $$
declare
  jefe_sede text;
begin
  if new.manager_id is null then
    return new;
  end if;
  select sede into jefe_sede from public.rrhh_personas where id = new.manager_id;
  if jefe_sede is not null and jefe_sede <> new.sede then
    raise exception 'La jefatura debe ser de la misma sede';
  end if;
  return new;
end;
$$;

drop trigger if exists rrhh_personas_same_sede on public.rrhh_personas;
create trigger rrhh_personas_same_sede
before insert or update on public.rrhh_personas
for each row execute function public.rrhh_same_sede();

alter table public.rrhh_personas enable row level security;
alter table public.rrhh_sesiones enable row level security;
alter table public.rrhh_mensajes enable row level security;
alter table public.rrhh_tareas enable row level security;

drop policy if exists rrhh_personas_anon_select on public.rrhh_personas;
drop policy if exists rrhh_personas_anon_insert on public.rrhh_personas;
drop policy if exists rrhh_personas_anon_update on public.rrhh_personas;
create policy rrhh_personas_anon_select on public.rrhh_personas for select to anon using (true);
create policy rrhh_personas_anon_insert on public.rrhh_personas for insert to anon with check (true);
create policy rrhh_personas_anon_update on public.rrhh_personas for update to anon using (true) with check (true);

drop policy if exists rrhh_sesiones_anon_select on public.rrhh_sesiones;
drop policy if exists rrhh_sesiones_anon_insert on public.rrhh_sesiones;
drop policy if exists rrhh_sesiones_anon_update on public.rrhh_sesiones;
create policy rrhh_sesiones_anon_select on public.rrhh_sesiones for select to anon using (true);
create policy rrhh_sesiones_anon_insert on public.rrhh_sesiones for insert to anon with check (true);
create policy rrhh_sesiones_anon_update on public.rrhh_sesiones for update to anon using (true) with check (true);

drop policy if exists rrhh_mensajes_anon_select on public.rrhh_mensajes;
drop policy if exists rrhh_mensajes_anon_insert on public.rrhh_mensajes;
drop policy if exists rrhh_mensajes_anon_update on public.rrhh_mensajes;
create policy rrhh_mensajes_anon_select on public.rrhh_mensajes for select to anon using (true);
create policy rrhh_mensajes_anon_insert on public.rrhh_mensajes for insert to anon with check (true);
create policy rrhh_mensajes_anon_update on public.rrhh_mensajes for update to anon using (true) with check (true);

drop policy if exists rrhh_tareas_anon_select on public.rrhh_tareas;
drop policy if exists rrhh_tareas_anon_insert on public.rrhh_tareas;
drop policy if exists rrhh_tareas_anon_update on public.rrhh_tareas;
create policy rrhh_tareas_anon_select on public.rrhh_tareas for select to anon using (true);
create policy rrhh_tareas_anon_insert on public.rrhh_tareas for insert to anon with check (true);
create policy rrhh_tareas_anon_update on public.rrhh_tareas for update to anon using (true) with check (true);

grant select, insert, update on public.rrhh_personas to anon, authenticated;
grant select, insert, update on public.rrhh_sesiones to anon, authenticated;
grant select, insert, update on public.rrhh_mensajes to anon, authenticated;
grant select, insert, update on public.rrhh_tareas to anon, authenticated;

${inserts}
`;

mkdirSync(dirname(sqlPath), { recursive: true });
writeFileSync(sqlPath, sql);
console.log(`Wrote ${sqlPath} (${people.length} personas)`);
