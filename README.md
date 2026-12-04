# Robot entrevistador de RRHH · RED Intelfon

Entrevista guiada, en español de El Salvador, para armar el mapa de tareas de **El Salvador** y **Guatemala**. No usa APIs de pago ni un modelo de lenguaje: las preguntas están en el código. La persona puede escribir o hablar con el micrófono de Chrome (Web Speech API). Si el navegador lo permite, el robot lee la pregunta en voz alta. La pregunta siempre queda en pantalla.

## Qué guarda

En el proyecto de Supabase `csbconkmyxmabnvjjalt` se crean solo tablas nuevas con prefijo `rrhh_`:

- `rrhh_personas`: organigrama de las dos sedes (`sede` = `sv` o `gt`)
- `rrhh_sesiones`: cada entrevista, con sede y persona
- `rrhh_mensajes`: transcripción (quién habló, texto, hora)
- `rrhh_tareas`: tarea, pasos, duración, periodicidad, sentimiento y persona

El script **no altera ni borra** las tablas que ya existen en ese proyecto.

## 1. Correr el SQL

Abrí el SQL editor de Supabase y pegá el archivo:

`supabase/migrations/20261203180000_rrhh_init.sql`

Si las tablas ya existen, pegá después:

`supabase/migrations/20261203200000_rrhh_guatemala_personas.sql`

Ese script solo actualiza e inserta personas de Guatemala. No toca El Salvador ni otras tablas.

Para poner nombre y correo a El Salvador, pegá después:

`supabase/migrations/20261203230000_rrhh_el_salvador_personas.sql`

Ese script solo actualiza filas `sede = 'sv'` en `rrhh_personas`. No toca Guatemala ni otras tablas.

Para las columnas nuevas de cada tarea, pegá también:

`supabase/migrations/20261204120000_rrhh_tareas_campos.sql`

Agrega `herramientas`, `verificacion`, `fuente`, `comentario`, `perfil` y `jefe` en `rrhh_tareas`. No borra lo anterior y no toca otras tablas.

Para que una persona pueda entrevistarse de nuevo, pegá también:

`supabase/migrations/20261203220000_rrhh_reiniciar_entrevista.sql`

Ese script solo da permiso de borrar sesiones, mensajes y tareas `rrhh_`. No toca personas ni otras tablas. Esos scripts se pueden volver a ejecutar.

### Seguridad de este MVP

Las políticas RLS dejan que la llave `anon` lea, escriba y, en sesiones y tareas, borre **solo** las tablas `rrhh_`. Es a propósito para un uso interno y gratis. La llave queda dentro del sitio publicado. No es una cerradura de verdad: no dejes el sitio abierto a internet sin cambiar esas políticas.

El panel se abre con el botón Acceder. El usuario y la clave están fijos en el código (`admin` / `1234`) y la sesión queda en `sessionStorage`. No protege la base.

## 2. Variables de entorno

Copiá `.env.example` a `.env.local`. El ejemplo trae únicamente:

- `VITE_SUPABASE_URL` = `https://csbconkmyxmabnvjjalt.supabase.co`
- `VITE_SUPABASE_ANON_KEY` = la anon key del proyecto (no la subas a git)

Si la anon key sigue siendo el texto `tu-anon-key`, la app trabaja en modo local: los datos quedan en ese navegador y no viajan a Supabase.

## 3. Correr en local

```bash
npm install
npm run dev
```

Abrí la entrevista en `/` y el panel en `/admin`.

## 4. Publicar en Vercel (plan gratis)

1. Importá el repositorio en Vercel. El framework es Vite.
2. En Settings → Environment Variables cargá `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` con la anon key real.
3. Para que el analizador de cada respuesta use un modelo, cargá también `LLM_PROVIDER` (`groq` o `xai`), `LLM_MODEL` y solo la llave del proveedor activo (`GROQ_API_KEY` o `XAI_API_KEY`). `LLM_FALLBACK_PROVIDER` es opcional. Esas llaves las lee la función `api/analizar`, nunca el navegador. No las pongas en el repo.
4. Deploy. `vercel.json` reescribe las rutas al `index.html` y deja pasar `/api`.

Si no hay llave, o el modelo falla, la entrevista sigue con un analizador local. Un cambio de las variables `VITE_` pide un deploy nuevo, porque Vite las mete en el build.

## Organigramas

**El Salvador.** Sale del organigrama con corte al 23 de noviembre de 2026. El recuadro dice 44 colaboradores y el afiche dibuja 43 personas con nombre. Esas 43 quedan nombradas, con correo cuando la tarjeta lo trae. Juan Carlos Jimenez (`jjimenez@red.com.sv`) es el director. Bajo él están Luis Hernán Farela Rosa, Camilo Ernesto Santos, Fátima Margarita Espinal Rivera, Carlos Alfredo Ábrego Cea y Eduardo José Méndez Quintanilla.

**Guatemala.** El afiche nombra a las 25 personas: Juan Carlos Jiménez Prieto (`jjimenez@red.com.sv`) y, bajo él, Eduardo José Méndez Quintanilla (`emendez@red.com.gt`). El resto reporta a Eduardo, salvo Alisson Cano, cuyo jefe en el afiche es «Jefe de Recursos Humanos» (esa jefatura no tiene nombre ni correo), y Wendy Ortega, que reporta a Fátima Espinal. Fátima aparece como jefa de Legal y el afiche no trae su correo.

Si alguien no aparece, el robot pregunta área, cargo y a quién reporta, lo guarda y lo pone en el mapa de su sede. Si el cargo coincide con una plaza vacía, ocupa esa plaza.

## Entrevista

El robot saluda, pregunta cómo conversar, la sede y el nombre, y busca en esa sede. Quien no tiene reportes sigue el guion de colaborador. Un jefe de área, un gerente o el director confirman su cargo y eligen si empiezan por sus tareas o por el equipo; los dos bloques se ofrecen antes del cierre. De cada tarea pide pasos, cómo verifica, herramientas, tiempo, cada cuánto y cómo se siente. Se puede hablar o escribir siempre. Los botones son atajos. No hay botón Listo: con «ya», «eso es todo» o «listo» se cierra la explicación.

## Excel

En el panel, «Descargar Excel» arma el archivo en el navegador. Columnas: Sede, Cargo, Nombre, Lista de tareas, Periodicidad, Duración, Pasos, Sentimiento, Área. Las tareas del equipo van con el prefijo `Equipo:`.

## Build

```bash
npm run build
```
