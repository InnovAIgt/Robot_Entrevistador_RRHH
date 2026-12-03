-- Robot entrevistador de RRHH (RED Intelfon).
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

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000001', 'sv', null, 'Director General', 'Dirección General', null, null, null, 'organigrama', 1)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000002', 'sv', null, 'Líder de Operaciones', 'Operaciones', null, '00000000-0000-4000-a100-000000000001', null, 'organigrama', 2)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000003', 'sv', null, 'Jefe de IT', 'IT y Soporte Técnico', null, '00000000-0000-4000-a100-000000000001', null, 'organigrama', 3)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000004', 'sv', null, 'Jefe Legal', 'Legal, Cobros y Servicios', null, '00000000-0000-4000-a100-000000000001', null, 'organigrama', 4)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000005', 'sv', null, 'Jefe de Ventas', 'Comercial y Marketing', null, '00000000-0000-4000-a100-000000000001', null, 'organigrama', 5)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000006', 'sv', null, 'Jefatura de Recursos Humanos Interina', 'Recursos Humanos', null, '00000000-0000-4000-a100-000000000001', null, 'organigrama', 6)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000007', 'sv', null, 'Auxiliar Contable', 'Finanzas', null, '00000000-0000-4000-a100-000000000002', null, 'organigrama', 7)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000008', 'sv', null, 'Auxiliar Contable', 'Finanzas', null, '00000000-0000-4000-a100-000000000002', null, 'organigrama', 8)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000009', 'sv', null, 'Supervisor de Bodega y Producción Refurbished', 'Bodega', null, '00000000-0000-4000-a100-000000000002', null, 'organigrama', 9)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000010', 'sv', null, 'Ayudante de Taller Refurbished (Honorarios)', 'Bodega', null, '00000000-0000-4000-a100-000000000002', null, 'organigrama', 10)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000011', 'sv', null, 'Técnico de Taller Refurbished', 'Bodega', null, '00000000-0000-4000-a100-000000000002', null, 'organigrama', 11)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000012', 'sv', null, 'Técnico de Taller Refurbished', 'Bodega', null, '00000000-0000-4000-a100-000000000002', null, 'organigrama', 12)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000013', 'sv', null, 'Analista de Créditos y Activaciones', 'Bodega', null, '00000000-0000-4000-a100-000000000002', null, 'organigrama', 13)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000014', 'sv', null, 'Analista Programador IT', 'IT y Soporte Técnico', null, '00000000-0000-4000-a100-000000000003', null, 'organigrama', 14)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000015', 'sv', null, 'Analista Programador IT', 'IT y Soporte Técnico', null, '00000000-0000-4000-a100-000000000003', null, 'organigrama', 15)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000016', 'sv', null, 'Especialista en Redes y Servidores', 'IT y Soporte Técnico', null, '00000000-0000-4000-a100-000000000003', null, 'organigrama', 16)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000017', 'sv', null, 'Analista de Soporte Técnico', 'IT y Soporte Técnico', null, '00000000-0000-4000-a100-000000000003', null, 'organigrama', 17)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000018', 'sv', null, 'Técnico MSO', 'IT y Soporte Técnico', null, '00000000-0000-4000-a100-000000000003', null, 'organigrama', 18)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000019', 'sv', null, 'Técnico MSO', 'IT y Soporte Técnico', null, '00000000-0000-4000-a100-000000000003', null, 'organigrama', 19)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000020', 'sv', null, 'Técnico MSO', 'IT y Soporte Técnico', null, '00000000-0000-4000-a100-000000000003', null, 'organigrama', 20)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000021', 'sv', null, 'Auxiliar de Cobros', 'Legal, Cobros y Servicios', null, '00000000-0000-4000-a100-000000000004', null, 'organigrama', 21)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000022', 'sv', null, 'Técnico RF', 'Legal, Cobros y Servicios', null, '00000000-0000-4000-a100-000000000004', null, 'organigrama', 22)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000023', 'sv', null, 'Asesor Corporativo Data Red', 'Legal, Cobros y Servicios', null, '00000000-0000-4000-a100-000000000004', null, 'organigrama', 23)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000024', 'sv', null, 'Asistente Administrativo', 'Legal, Cobros y Servicios', null, '00000000-0000-4000-a100-000000000004', null, 'organigrama', 24)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000025', 'sv', null, 'Servicios Varios', 'Legal, Cobros y Servicios', null, '00000000-0000-4000-a100-000000000004', null, 'organigrama', 25)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000026', 'sv', null, 'Gestor de Cobros', 'Legal, Cobros y Servicios', null, '00000000-0000-4000-a100-000000000004', null, 'organigrama', 26)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000027', 'sv', null, 'Motorista', 'Legal, Cobros y Servicios', null, '00000000-0000-4000-a100-000000000004', null, 'organigrama', 27)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000028', 'sv', null, 'Especialista de Marketing y Plataforma', 'Marketing', null, '00000000-0000-4000-a100-000000000005', null, 'organigrama', 28)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000029', 'sv', null, 'Analista Junior de Marketing Digital', 'Marketing', null, '00000000-0000-4000-a100-000000000005', null, 'organigrama', 29)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000030', 'sv', null, 'Analista Junior de Marketing Digital', 'Marketing', null, '00000000-0000-4000-a100-000000000005', null, 'organigrama', 30)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000031', 'sv', null, 'Ejecutivo de Ventas y Retenciones', 'Ventas', null, '00000000-0000-4000-a100-000000000005', null, 'organigrama', 31)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000032', 'sv', null, 'Asesor Comercial', 'Ventas', null, '00000000-0000-4000-a100-000000000005', null, 'organigrama', 32)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000033', 'sv', null, 'Asesor Comercial', 'Ventas', null, '00000000-0000-4000-a100-000000000005', null, 'organigrama', 33)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000034', 'sv', null, 'Asesor Comercial', 'Ventas', null, '00000000-0000-4000-a100-000000000005', null, 'organigrama', 34)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000035', 'sv', null, 'Asesor Comercial', 'Ventas', null, '00000000-0000-4000-a100-000000000005', null, 'organigrama', 35)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000036', 'sv', null, 'Asesor Comercial', 'Ventas', null, '00000000-0000-4000-a100-000000000005', null, 'organigrama', 36)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000037', 'sv', null, 'Jefe Servicio al Cliente', 'Servicio al Cliente', null, '00000000-0000-4000-a100-000000000005', null, 'organigrama', 37)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000038', 'sv', null, 'Auxiliar de Operaciones', 'Servicio al Cliente', null, '00000000-0000-4000-a100-000000000037', null, 'organigrama', 38)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000039', 'sv', null, 'Técnico de Logística y Capacitación', 'Servicio al Cliente', null, '00000000-0000-4000-a100-000000000037', null, 'organigrama', 39)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000040', 'sv', null, 'Ejecutivo de Servicio al Cliente', 'Servicio al Cliente', null, '00000000-0000-4000-a100-000000000037', null, 'organigrama', 40)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000041', 'sv', null, 'Analista de Atención al Cliente', 'Servicio al Cliente', null, '00000000-0000-4000-a100-000000000037', null, 'organigrama', 41)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000042', 'sv', null, 'Auxiliar de Recursos Humanos', 'Recursos Humanos', null, '00000000-0000-4000-a100-000000000006', null, 'organigrama', 42)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a100-000000000043', 'sv', null, 'Auxiliar de Recursos Humanos', 'Recursos Humanos', null, '00000000-0000-4000-a100-000000000006', null, 'organigrama', 43)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a200-000000000001', 'gt', 'Juan Carlos Jiménez Prieto', 'Director General', 'Dirección General', null, null, null, 'organigrama', 1)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a200-000000000002', 'gt', 'Eduardo José Méndez Quintanilla', 'Gerente de Operaciones y Finanzas', 'Operaciones', null, '00000000-0000-4000-a200-000000000001', null, 'organigrama', 2)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a200-000000000003', 'gt', null, 'Servicio al Cliente', 'Servicio al Cliente', null, '00000000-0000-4000-a200-000000000002', null, 'organigrama', 3)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a200-000000000004', 'gt', null, 'Activaciones', 'Activaciones', null, '00000000-0000-4000-a200-000000000002', null, 'organigrama', 4)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a200-000000000005', 'gt', null, 'Cobros', 'Cobros', null, '00000000-0000-4000-a200-000000000002', null, 'organigrama', 5)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a200-000000000006', 'gt', null, 'Contabilidad', 'Contabilidad', null, '00000000-0000-4000-a200-000000000002', null, 'organigrama', 6)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a200-000000000007', 'gt', null, 'Técnico', 'Técnicos', null, '00000000-0000-4000-a200-000000000001', null, 'organigrama', 7)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a200-000000000008', 'gt', null, 'Área Comercial', 'Área Comercial', null, '00000000-0000-4000-a200-000000000001', null, 'organigrama', 8)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a200-000000000009', 'gt', null, 'Auxiliar de RRHH', 'Recursos Humanos', null, '00000000-0000-4000-a200-000000000001', null, 'organigrama', 9)
on conflict (id) do nothing;

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values ('00000000-0000-4000-a200-000000000010', 'gt', null, 'Legal', 'Legal', null, '00000000-0000-4000-a200-000000000001', null, 'organigrama', 10)
on conflict (id) do nothing;
