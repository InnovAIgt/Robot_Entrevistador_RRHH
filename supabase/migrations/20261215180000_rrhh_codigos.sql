-- Código de correo de la entrevista. Guarda solo la huella, no las cifras.
-- Reejecutar es seguro. No toca las demás tablas.
-- Pegalo en el SQL editor de Supabase.

create table if not exists public.rrhh_codigos (
  id uuid primary key default gen_random_uuid(),
  persona_id uuid not null references public.rrhh_personas (id) on delete cascade,
  exp bigint not null,
  huella text not null,
  intentos integer not null default 0,
  creado_en timestamptz not null default now()
);

create unique index if not exists rrhh_codigos_persona_idx on public.rrhh_codigos (persona_id);

alter table public.rrhh_codigos enable row level security;

drop policy if exists rrhh_codigos_anon_select on public.rrhh_codigos;
drop policy if exists rrhh_codigos_anon_insert on public.rrhh_codigos;
drop policy if exists rrhh_codigos_anon_update on public.rrhh_codigos;
drop policy if exists rrhh_codigos_anon_delete on public.rrhh_codigos;
create policy rrhh_codigos_anon_select on public.rrhh_codigos for select to anon using (true);
create policy rrhh_codigos_anon_insert on public.rrhh_codigos for insert to anon with check (true);
create policy rrhh_codigos_anon_update on public.rrhh_codigos for update to anon using (true) with check (true);
create policy rrhh_codigos_anon_delete on public.rrhh_codigos for delete to anon using (exp < (extract(epoch from now()) * 1000)::bigint);

grant select, insert, update, delete on public.rrhh_codigos to anon, authenticated;

create or replace function public.rrhh_codigos_proteger()
returns trigger
language plpgsql
as $$
begin
  if new.intentos < old.intentos
     or new.huella is distinct from old.huella
     or new.exp is distinct from old.exp
     or new.persona_id is distinct from old.persona_id then
    return null;
  end if;
  return new;
end;
$$;

drop trigger if exists rrhh_codigos_proteger on public.rrhh_codigos;
create trigger rrhh_codigos_proteger
  before update on public.rrhh_codigos
  for each row execute function public.rrhh_codigos_proteger();

notify pgrst, 'reload schema';
