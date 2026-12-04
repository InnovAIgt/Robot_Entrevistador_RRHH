-- Amplía rrhh_tareas para el levantamiento. No borra columnas viejas.
-- No toca qa_mail_log ni filas de otras tablas. Se puede volver a ejecutar.

alter table public.rrhh_tareas add column if not exists herramientas text;
alter table public.rrhh_tareas add column if not exists verificacion text;
alter table public.rrhh_tareas add column if not exists fuente text;
alter table public.rrhh_tareas add column if not exists comentario text;
alter table public.rrhh_tareas add column if not exists perfil text;
alter table public.rrhh_tareas add column if not exists jefe text;
