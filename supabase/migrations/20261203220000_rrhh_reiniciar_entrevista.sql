-- Permite volver a entrevistar a la misma persona.
-- Borra solo sus sesiones, mensajes y tareas de rrhh_. No toca personas ni otras tablas.
-- Se puede volver a ejecutar.

grant delete on public.rrhh_sesiones to anon, authenticated;
grant delete on public.rrhh_mensajes to anon, authenticated;
grant delete on public.rrhh_tareas to anon, authenticated;

drop policy if exists rrhh_sesiones_anon_delete on public.rrhh_sesiones;
create policy rrhh_sesiones_anon_delete on public.rrhh_sesiones for delete to anon using (true);

drop policy if exists rrhh_mensajes_anon_delete on public.rrhh_mensajes;
create policy rrhh_mensajes_anon_delete on public.rrhh_mensajes for delete to anon using (true);

drop policy if exists rrhh_tareas_anon_delete on public.rrhh_tareas;
create policy rrhh_tareas_anon_delete on public.rrhh_tareas for delete to anon using (true);
