-- Nombra las plazas de El Salvador (sede sv) con el organigrama
-- de corte 23 de noviembre de 2026. El recuadro dice 44 colaboradores;
-- el afiche dibuja 43 personas con nombre. Esta migración actualiza esas
-- 43 filas. No inserta una persona 44 porque no está dibujada.
-- No toca filas de Guatemala ni ninguna tabla fuera de rrhh_personas.
-- Se puede volver a ejecutar.

update public.rrhh_personas as p
set
  nombre = v.nombre,
  cargo = v.cargo,
  area = v.area,
  email = v.email,
  manager_id = v.manager_id,
  reporta_a_texto = null,
  origen = 'organigrama',
  orden = v.orden,
  updated_at = now()
from (values
  ('00000000-0000-4000-a100-000000000001'::uuid, 'Juan Carlos Jimenez', 'Director General', 'Dirección General', 'jjimenez@red.com.sv'::text, null::uuid, 1),
  ('00000000-0000-4000-a100-000000000002'::uuid, 'Luis Hernán Farela Rosa', 'Líder de Operaciones', 'Operaciones', 'lfarela@red.com.sv'::text, '00000000-0000-4000-a100-000000000001'::uuid, 2),
  ('00000000-0000-4000-a100-000000000013'::uuid, 'Carlos Eduardo Martínez Rivera', 'Analista de Créditos y Activaciones', 'Operaciones', null::text, '00000000-0000-4000-a100-000000000002'::uuid, 3),
  ('00000000-0000-4000-a100-000000000011'::uuid, 'Daniel Eduardo López González', 'Técnico de Taller Refurbished', 'Operaciones', null::text, '00000000-0000-4000-a100-000000000002'::uuid, 4),
  ('00000000-0000-4000-a100-000000000009'::uuid, 'Kevin Alexander Escobar Aguilar', 'Supervisor de Bodega y Producción Refurbished', 'Operaciones', null::text, '00000000-0000-4000-a100-000000000002'::uuid, 5),
  ('00000000-0000-4000-a100-000000000010'::uuid, 'Mauricio Enrique Martínez Urquilla', 'Ayudante de Taller Refurbished (Honorarios)', 'Operaciones', null::text, '00000000-0000-4000-a100-000000000002'::uuid, 6),
  ('00000000-0000-4000-a100-000000000012'::uuid, 'Ramón Eduardo Balladares Romero', 'Técnico de Taller Refurbished', 'Operaciones', null::text, '00000000-0000-4000-a100-000000000002'::uuid, 7),
  ('00000000-0000-4000-a100-000000000007'::uuid, 'Lourdes Nohemy González Nieto', 'Auxiliar de Contabilidad', 'Operaciones', null::text, '00000000-0000-4000-a100-000000000002'::uuid, 8),
  ('00000000-0000-4000-a100-000000000008'::uuid, 'Tanya Verónica Castillo Sánchez', 'Auxiliar Contable', 'Operaciones', null::text, '00000000-0000-4000-a100-000000000002'::uuid, 9),
  ('00000000-0000-4000-a100-000000000003'::uuid, 'Camilo Ernesto Santos', 'Jefe de IT', 'IT y Soporte Técnico', 'csantos@red.com.sv'::text, '00000000-0000-4000-a100-000000000001'::uuid, 10),
  ('00000000-0000-4000-a100-000000000014'::uuid, 'Alex Wilfredo Cruz Alvarez', 'Analista Programador IT', 'IT y Soporte Técnico', null::text, '00000000-0000-4000-a100-000000000003'::uuid, 11),
  ('00000000-0000-4000-a100-000000000015'::uuid, 'Denis Gueber Bolañes Morales', 'Analista Programador IT', 'IT y Soporte Técnico', null::text, '00000000-0000-4000-a100-000000000003'::uuid, 12),
  ('00000000-0000-4000-a100-000000000016'::uuid, 'Nilson Enrique Marroquín Rodas', 'Especialista en Redes y Servidores', 'IT y Soporte Técnico', null::text, '00000000-0000-4000-a100-000000000003'::uuid, 13),
  ('00000000-0000-4000-a100-000000000017'::uuid, 'Ricardo Alberto Pineda Hernández', 'Analista de Soporte Técnico', 'IT y Soporte Técnico', null::text, '00000000-0000-4000-a100-000000000003'::uuid, 14),
  ('00000000-0000-4000-a100-000000000018'::uuid, 'Guillermo Alberto Alfaro Rivera', 'Técnico MSO', 'IT y Soporte Técnico', null::text, '00000000-0000-4000-a100-000000000003'::uuid, 15),
  ('00000000-0000-4000-a100-000000000019'::uuid, 'Jorge Nahum Mira Flores', 'Técnico MSO', 'IT y Soporte Técnico', null::text, '00000000-0000-4000-a100-000000000003'::uuid, 16),
  ('00000000-0000-4000-a100-000000000020'::uuid, 'Rafael Adolfo Arias', 'Técnico MSO', 'IT y Soporte Técnico', null::text, '00000000-0000-4000-a100-000000000003'::uuid, 17),
  ('00000000-0000-4000-a100-000000000004'::uuid, 'Fátima Margarita Espinal Rivera', 'Jefe Legal', 'Legal, Cobros y Servicios', 'fespinal@red.com.sv'::text, '00000000-0000-4000-a100-000000000001'::uuid, 18),
  ('00000000-0000-4000-a100-000000000021'::uuid, 'Mirna Dalila Castillo de Benítez', 'Auxiliar de Cobros', 'Legal, Cobros y Servicios', null::text, '00000000-0000-4000-a100-000000000004'::uuid, 19),
  ('00000000-0000-4000-a100-000000000026'::uuid, 'Nelson Eduardo Alberto Barahona', 'Gestor de Cobros', 'Legal, Cobros y Servicios', null::text, '00000000-0000-4000-a100-000000000004'::uuid, 20),
  ('00000000-0000-4000-a100-000000000027'::uuid, 'Edwin Alexander Flores Escobar', 'Motorista', 'Legal, Cobros y Servicios', null::text, '00000000-0000-4000-a100-000000000004'::uuid, 21),
  ('00000000-0000-4000-a100-000000000024'::uuid, 'Cindy Marianella Aguilar Cerón', 'Asistente Administrativo', 'Legal, Cobros y Servicios', null::text, '00000000-0000-4000-a100-000000000004'::uuid, 22),
  ('00000000-0000-4000-a100-000000000022'::uuid, 'Carlos Alberto Valle', 'Técnico RF', 'Legal, Cobros y Servicios', null::text, '00000000-0000-4000-a100-000000000004'::uuid, 23),
  ('00000000-0000-4000-a100-000000000023'::uuid, 'Erick Edmundo Candray Ruiz', 'Asesor Corporativo Data Red', 'Legal, Cobros y Servicios', null::text, '00000000-0000-4000-a100-000000000004'::uuid, 24),
  ('00000000-0000-4000-a100-000000000025'::uuid, 'Krissia Yamileth Godoy Jovel', 'Servicios Varios', 'Legal, Cobros y Servicios', null::text, '00000000-0000-4000-a100-000000000004'::uuid, 25),
  ('00000000-0000-4000-a100-000000000005'::uuid, 'Carlos Alfredo Ábrego Cea', 'Líder Comercial', 'Comercial y Marketing', 'cabrego@red.com.sv'::text, '00000000-0000-4000-a100-000000000001'::uuid, 26),
  ('00000000-0000-4000-a100-000000000028'::uuid, 'Ismael Eliseo Portillo de León', 'Especialista de Marketing de Plataforma', 'Marketing', 'iportillo@red.com.sv'::text, '00000000-0000-4000-a100-000000000005'::uuid, 27),
  ('00000000-0000-4000-a100-000000000029'::uuid, 'Laura María González Chinchilla', 'Analista Junior de Marketing Digital', 'Marketing', 'lgonzalez@red.com.sv'::text, '00000000-0000-4000-a100-000000000005'::uuid, 28),
  ('00000000-0000-4000-a100-000000000030'::uuid, 'Erick Antonio Navas Portillo', 'Analista Junior de Marketing Digital', 'Marketing', 'enavas@red.com.sv'::text, '00000000-0000-4000-a100-000000000005'::uuid, 29),
  ('00000000-0000-4000-a100-000000000031'::uuid, 'Pedro Antonio Aguilar Magaña', 'Ejecutivo de Ventas y Retenciones', 'Ventas', 'paguilar@red.com.sv'::text, '00000000-0000-4000-a100-000000000005'::uuid, 30),
  ('00000000-0000-4000-a100-000000000032'::uuid, 'Anyelo Francisco Hernández Sosa', 'Asesor Comercial', 'Ventas', 'ahernandez@red.com.sv'::text, '00000000-0000-4000-a100-000000000005'::uuid, 31),
  ('00000000-0000-4000-a100-000000000033'::uuid, 'Carlos Mauricio Kreitz', 'Asesor Comercial', 'Ventas', 'ckreitz@red.com.sv'::text, '00000000-0000-4000-a100-000000000005'::uuid, 32),
  ('00000000-0000-4000-a100-000000000034'::uuid, 'César Augusto Renderos Escamilla', 'Asesor Comercial', 'Ventas', 'crenderos@red.com.sv'::text, '00000000-0000-4000-a100-000000000005'::uuid, 33),
  ('00000000-0000-4000-a100-000000000035'::uuid, 'Esau Ernesto Vides Romero', 'Asesor Comercial', 'Ventas', 'evides@red.com.sv'::text, '00000000-0000-4000-a100-000000000005'::uuid, 34),
  ('00000000-0000-4000-a100-000000000036'::uuid, 'Jorge Mariano Serrano Henríquez', 'Asesor Comercial', 'Ventas', 'jserrano@red.com.sv'::text, '00000000-0000-4000-a100-000000000005'::uuid, 35),
  ('00000000-0000-4000-a100-000000000037'::uuid, 'Raúl Antonio Ramírez Henríquez', 'Jefe Servicio al Cliente', 'Servicio al Cliente', 'ramirez@red.com.sv'::text, '00000000-0000-4000-a100-000000000005'::uuid, 36),
  ('00000000-0000-4000-a100-000000000038'::uuid, 'Emerson Adolfo Gómez Miguel', 'Auxiliar de Operaciones', 'Servicio al Cliente', 'egomez@red.com.sv'::text, '00000000-0000-4000-a100-000000000037'::uuid, 37),
  ('00000000-0000-4000-a100-000000000039'::uuid, 'Jonathan Misael Palacios Molina', 'Técnico de Logística y Capacitación', 'Servicio al Cliente', 'jpalacios@red.com.sv'::text, '00000000-0000-4000-a100-000000000037'::uuid, 38),
  ('00000000-0000-4000-a100-000000000040'::uuid, 'Kenny Esmeralda Soriano de Parada', 'Ejecutiva de Servicio al Cliente', 'Servicio al Cliente', 'ksoriano@red.com.sv'::text, '00000000-0000-4000-a100-000000000037'::uuid, 39),
  ('00000000-0000-4000-a100-000000000041'::uuid, 'Krisia Stefany Mazariego Molina', 'Analista de Atención al Cliente', 'Servicio al Cliente', 'kmazariego@red.com.sv'::text, '00000000-0000-4000-a100-000000000037'::uuid, 40),
  ('00000000-0000-4000-a100-000000000006'::uuid, 'Eduardo José Méndez Quintanilla', 'Jefatura de Recursos Humanos Interina', 'Recursos Humanos', 'emendez@red.com.sv'::text, '00000000-0000-4000-a100-000000000001'::uuid, 41),
  ('00000000-0000-4000-a100-000000000042'::uuid, 'Angélica Ayala Ruiz', 'Auxiliar de Recursos Humanos', 'Recursos Humanos', null::text, '00000000-0000-4000-a100-000000000006'::uuid, 42),
  ('00000000-0000-4000-a100-000000000043'::uuid, 'Daniel Alejandro Figueroa Aguilar', 'Auxiliar de Recursos Humanos', 'Recursos Humanos', null::text, '00000000-0000-4000-a100-000000000006'::uuid, 43)
) as v(id, nombre, cargo, area, email, manager_id, orden)
where p.id = v.id
  and p.sede = 'sv';
