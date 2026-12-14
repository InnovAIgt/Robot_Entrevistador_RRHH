import { etiquetaPerfil, perfilDe, prepararPersona } from "./interview";
import { norm, parseSede } from "./text";
import type { Mensaje, Persona, Sesion, Tarea } from "../types";

export type LineaVoz = { rol: "robot" | "persona"; texto: string };

export type TareaVoz = {
  nombre: string;
  pasos: string[];
  herramientas: string;
  verificacion: string;
  duracion: string;
  periodicidad: string;
  sentimiento: string;
  comentario: string;
  alcance: "propia" | "equipo";
  sobre: string;
};

export type EntrevistaVoz = {
  sede: string;
  nombre: string;
  cargo: string;
  area: string;
  jefe: string;
  genteACargo: boolean;
  tareas: TareaVoz[];
};

export type LlamadaArmada = {
  persona: Persona;
  lista: Persona[];
  nueva: boolean;
  sesion: Sesion;
  tareas: Tarea[];
  mensajes: Mensaje[];
};

function textoDe(lineas: LineaVoz[]): string {
  return lineas.map((linea) => linea.texto).join("\n");
}

function personaDicha(texto: string, personas: Persona[], sede: Persona["sede"] | null): Persona | null {
  const n = norm(texto);
  const hits = personas.filter((person) => {
    const nombre = person.nombre ?? "";
    return nombre.length > 0 && n.includes(norm(nombre));
  });
  if (hits.length === 0) return null;
  hits.sort((a, b) => (b.nombre?.length ?? 0) - (a.nombre?.length ?? 0));
  const mejor = norm(hits[0].nombre ?? "");
  const mismas = hits.filter((person) => norm(person.nombre ?? "") === mejor);
  if (mismas.length === 1) return mismas[0];
  if (sede) return mismas.find((person) => person.sede === sede) ?? null;
  return null;
}

function jefeDe(persona: Persona, personas: Persona[]): string {
  if (persona.reportaATexto) return persona.reportaATexto;
  const boss = personas.find((item) => item.id === persona.managerId);
  return boss?.nombre || boss?.cargo || "";
}

function sujetoDe(sobre: string, lista: Persona[], sede: Persona["sede"], propia: Persona): string {
  const limpio = sobre.trim();
  if (!limpio) return propia.id;
  const dicho = personaDicha(limpio, lista.filter((person) => person.sede === sede), sede);
  return dicho?.id ?? propia.id;
}

export function armarLlamada(
  personas: Persona[],
  lineas: LineaVoz[],
  entrevista: EntrevistaVoz | null,
  ahora = new Date().toISOString(),
): LlamadaArmada | null {
  const transcripto = textoDe(lineas);
  const sedeTexto = parseSede(entrevista?.sede || "") ?? parseSede(transcripto);
  const nombre = entrevista?.nombre?.trim() || "";
  let ubicada =
    nombre && sedeTexto ? prepararPersona(personas, sedeTexto, nombre, entrevista?.cargo || "", entrevista?.area || "", entrevista?.jefe || "") : null;
  if (!ubicada && nombre) {
    const otra = parseSede(entrevista?.sede || "") ? null : personaDicha(nombre, personas, sedeTexto);
    if (otra) ubicada = { persona: otra, lista: personas, nueva: false };
  }
  if (!ubicada) {
    const dicha = personaDicha(transcripto, personas, sedeTexto);
    if (dicha) ubicada = { persona: dicha, lista: personas, nueva: false };
  }
  if (!ubicada || !ubicada.persona.nombre) return null;

  const { persona, lista, nueva } = ubicada;
  const sesionId = crypto.randomUUID();
  const sesion: Sesion = {
    id: sesionId,
    sede: persona.sede,
    personaId: persona.id,
    estado: "en_curso",
    iniciadaEn: ahora,
    cerradaEn: null,
  };
  const perfil =
    nueva && entrevista?.genteACargo && perfilDe(persona, lista) === "colaborador"
      ? "Jefe de área"
      : etiquetaPerfil(perfilDe(persona, lista));
  const jefe = jefeDe(persona, lista);
  const tareas: Tarea[] = (entrevista?.tareas ?? [])
    .filter((task) => task.nombre.trim())
    .map((task, index) => ({
      id: crypto.randomUUID(),
      sesionId,
      sede: persona.sede,
      personaId: task.alcance === "equipo" ? sujetoDe(task.sobre, lista, persona.sede, persona) : persona.id,
      nombre: task.nombre.trim(),
      pasos: task.pasos.map((paso) => paso.trim()).filter(Boolean),
      duracion: task.duracion.trim(),
      periodicidad: task.periodicidad.trim(),
      sentimiento: task.sentimiento.trim(),
      alcance: task.alcance === "equipo" ? "equipo" : "propia",
      orden: index + 1,
      creadoEn: ahora,
      herramientas: task.herramientas.trim(),
      verificacion: task.verificacion.trim(),
      fuente: task.alcance === "equipo" ? `reportada por jefe: ${persona.nombre ?? ""}` : "dicha por la persona",
      comentario: task.comentario.trim(),
      perfil,
      jefe,
    }));
  const mensajes: Mensaje[] = lineas
    .filter((linea) => linea.texto.trim())
    .map((linea, index) => ({
      id: crypto.randomUUID(),
      sesionId,
      sede: persona.sede,
      personaId: persona.id,
      rol: linea.rol,
      texto: linea.texto.trim(),
      creadoEn: new Date(Date.parse(ahora) + index).toISOString(),
    }));
  return { persona, lista, nueva, sesion, tareas, mensajes };
}
