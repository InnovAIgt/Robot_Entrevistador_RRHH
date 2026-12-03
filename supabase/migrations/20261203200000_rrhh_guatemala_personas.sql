-- Completa el organigrama de Guatemala (sede gt) a partir del afiche.
-- Actualiza las plazas 00000000-0000-4000-a200-000000000001 a ...0010
-- e inserta a quien no cabía en esas filas. No crea otra fila de
-- Juan Carlos Jiménez Prieto ni de Eduardo José Méndez Quintanilla.
-- No toca filas de El Salvador ni ninguna tabla fuera de rrhh_personas.
-- Se puede volver a ejecutar.
--
-- El afiche no trae correo de Fátima Espinal; su cargo es la jefatura de Legal.
-- Alisson Cano reporta a «Jefe de Recursos Humanos», que no está dibujada como persona.
-- Obed Alberto Hernández Cardona y Jorge Obed Hernández se leen los dos como ohernandez@red.com.gt.

update public.rrhh_personas as p
set
  nombre = v.nombre,
  cargo = v.cargo,
  area = v.area,
  email = v.email,
  manager_id = v.manager_id,
  reporta_a_texto = v.reporta_a_texto,
  origen = 'organigrama',
  orden = v.orden,
  updated_at = now()
from (values
  ('00000000-0000-4000-a200-000000000001'::uuid, 'Juan Carlos Jiménez Prieto', 'Director General', 'Dirección General', 'jjimenez@red.com.sv', null::uuid, null, 1),
  ('00000000-0000-4000-a200-000000000002'::uuid, 'Eduardo José Méndez Quintanilla', 'Gerente de Operaciones y Finanzas', 'Operaciones', 'emendez@red.com.gt', '00000000-0000-4000-a200-000000000001'::uuid, null, 2),
  ('00000000-0000-4000-a200-000000000003'::uuid, 'Cristian Arturo Che Cortez', 'Supervisor de Servicio al Cliente', 'Servicio al Cliente', 'cche@red.com.gt', '00000000-0000-4000-a200-000000000002'::uuid, null, 3),
  ('00000000-0000-4000-a200-000000000004'::uuid, 'José María Rustrián Gómez', 'Activaciones', 'Activaciones', 'jrustrian@red.com.gt', '00000000-0000-4000-a200-000000000002'::uuid, null, 4),
  ('00000000-0000-4000-a200-000000000005'::uuid, 'Miriam Fabiola Sandoval Wong', 'Gestor de Cobros', 'Cobros', 'msandoval@red.com.gt', '00000000-0000-4000-a200-000000000002'::uuid, null, 5),
  ('00000000-0000-4000-a200-000000000006'::uuid, 'Oscar Eleodoro Martínez Ávalos', 'Auxiliar de Contabilidad', 'Contabilidad', 'oavalos@red.com.gt', '00000000-0000-4000-a200-000000000002'::uuid, null, 6),
  ('00000000-0000-4000-a200-000000000007'::uuid, 'David Eduardo Morataya López', 'Técnico', 'Técnicos', 'dmorataya@red.com.gt', '00000000-0000-4000-a200-000000000002'::uuid, null, 7),
  ('00000000-0000-4000-a200-000000000008'::uuid, 'Gabriela Yolanda Herrera Izaguirre', 'Ejecutiva de Ventas y Fidelización', 'Área Comercial', 'gherrera@red.com.gt', '00000000-0000-4000-a200-000000000002'::uuid, null, 8),
  ('00000000-0000-4000-a200-000000000009'::uuid, 'Alisson Cano', 'Auxiliar de RH', 'Recursos Humanos', 'acano@red.com.gt', null::uuid, 'Jefe de Recursos Humanos', 9),
  ('00000000-0000-4000-a200-000000000010'::uuid, 'Fátima Espinal', 'Jefe de Legal', 'Legal', null::text, '00000000-0000-4000-a200-000000000002'::uuid, null, 10)
) as v(id, nombre, cargo, area, email, manager_id, reporta_a_texto, orden)
where p.id = v.id
  and p.sede = 'gt';

insert into public.rrhh_personas (id, sede, nombre, cargo, area, email, manager_id, reporta_a_texto, origen, orden)
values
  ('00000000-0000-4000-a200-000000000011', 'gt', 'Sharon Stella Rosemarie Figueroa Enríquez', 'Analista de Servicio al Cliente', 'Servicio al Cliente', 'sfigueroa@red.com.gt', '00000000-0000-4000-a200-000000000002', null, 'organigrama', 11),
  ('00000000-0000-4000-a200-000000000012', 'gt', 'Chelsea Rachel Fuentes Gonzales', 'Analista de Servicio al Cliente', 'Servicio al Cliente', 'cfuentes@red.com.gt', '00000000-0000-4000-a200-000000000002', null, 'organigrama', 12),
  ('00000000-0000-4000-a200-000000000013', 'gt', 'Kelly Dayana García Acajabón', 'Analista de Servicio al Cliente', 'Servicio al Cliente', 'kgarcia@red.com.gt', '00000000-0000-4000-a200-000000000002', null, 'organigrama', 13),
  ('00000000-0000-4000-a200-000000000014', 'gt', 'Joel Eduardo Cifuentes Maldonado', 'Técnico', 'Técnicos', 'jcifuentes@red.com.gt', '00000000-0000-4000-a200-000000000002', null, 'organigrama', 14),
  ('00000000-0000-4000-a200-000000000015', 'gt', 'Andril José Rolando Aguilar López', 'Técnico', 'Técnicos', 'aaguilar@red.com.gt', '00000000-0000-4000-a200-000000000002', null, 'organigrama', 15),
  ('00000000-0000-4000-a200-000000000016', 'gt', 'Gerardo Alberto Botto Mendoza', 'Técnico Freelance', 'Técnicos', 'gbotto@red.com.gt', '00000000-0000-4000-a200-000000000002', null, 'organigrama', 16),
  ('00000000-0000-4000-a200-000000000017', 'gt', 'José Emanuel Guajacán', 'Técnico Freelance', 'Técnicos', 'jguajacan@red.com.gt', '00000000-0000-4000-a200-000000000002', null, 'organigrama', 17),
  ('00000000-0000-4000-a200-000000000018', 'gt', 'Obed Alberto Hernández Cardona', 'Auxiliar de Operaciones', 'Operaciones', 'ohernandez@red.com.gt', '00000000-0000-4000-a200-000000000002', null, 'organigrama', 18),
  ('00000000-0000-4000-a200-000000000019', 'gt', 'Álvaro Manuel Solís Samayoa', 'Servicios Generales', 'Operaciones', 'asolis@red.com.gt', '00000000-0000-4000-a200-000000000002', null, 'organigrama', 19),
  ('00000000-0000-4000-a200-000000000020', 'gt', 'Karla Mishel Reyna de León', 'Gestor de Cobros', 'Cobros', 'kreyna@red.com.gt', '00000000-0000-4000-a200-000000000002', null, 'organigrama', 20),
  ('00000000-0000-4000-a200-000000000021', 'gt', 'Marco Tulio Chicas', 'Contador', 'Contabilidad', 'mchicas@red.com.gt', '00000000-0000-4000-a200-000000000002', null, 'organigrama', 21),
  ('00000000-0000-4000-a200-000000000022', 'gt', 'Silvia Lucía Conde García', 'Ejecutiva Post-Venta', 'Área Comercial', 'scondeg@red.com.gt', '00000000-0000-4000-a200-000000000002', null, 'organigrama', 22),
  ('00000000-0000-4000-a200-000000000023', 'gt', 'Jorge Obed Hernández', 'Especialista en Soluciones Tecnológicas', 'Área Comercial', 'ohernandez@red.com.gt', '00000000-0000-4000-a200-000000000002', null, 'organigrama', 23),
  ('00000000-0000-4000-a200-000000000024', 'gt', 'Jacqueline Mabel Flores Icajoc', 'Líder de Proyectos', 'Área Comercial', 'jflores@red.com.gt', '00000000-0000-4000-a200-000000000002', null, 'organigrama', 24),
  ('00000000-0000-4000-a200-000000000025', 'gt', 'Wendy Ortega', 'Asesor Legal', 'Legal', 'wortega@red.com.gt', '00000000-0000-4000-a200-000000000010', null, 'organigrama', 25)
on conflict (id) do update set
  nombre = excluded.nombre,
  cargo = excluded.cargo,
  area = excluded.area,
  email = excluded.email,
  manager_id = excluded.manager_id,
  reporta_a_texto = excluded.reporta_a_texto,
  origen = 'organigrama',
  orden = excluded.orden,
  updated_at = now()
where public.rrhh_personas.sede = 'gt';
