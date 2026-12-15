import type { Analisis } from "./analizar";
import { analizarLocal } from "./analizar";
import { COPY, FRECUENCIAS, SENTIMIENTOS } from "../copy/ian";
import type { Alcance, Perfil, Persona, Sede, Sesion, Tarea } from "../types";
import {
  anclaDeArea,
  areasOf,
  canonicalArea,
  cleanPhrase,
  describeReports,
  directs,
  extractCargo,
  extractPersonName,
  isExact,
  isNo,
  isUnknownManager,
  isYes,
  leadingYes,
  matchPersonas,
  norm,
  parseSede,
  sedeLabel,
  splitSteps,
  tidyName,
  withoutFillers,
} from "./text";

export type Phase =
  | "ask_sede"
  | "ask_name"
  | "confirm_match"
  | "ask_codigo"
  | "ask_area"
  | "ask_cargo"
  | "ask_jefe"
  | "ask_gente"
  | "ask_bloque"
  | "ask_task_name"
  | "confirm_task"
  | "ask_step"
  | "ask_verify"
  | "ask_tool"
  | "ask_duration"
  | "ask_frequency"
  | "ask_feeling"
  | "ask_more"
  | "ask_jefe_extra"
  | "ask_offer"
  | "ask_guion"
  | "ask_cierre"
  | "confirm_empty"
  | "ask_pausa"
  | "done";

export type Slot =
  | "tarea"
  | "confirmar_nombre"
  | "como"
  | "sigue"
  | "verificacion"
  | "herramientas"
  | "duracion"
  | "periodicidad"
  | "sentimiento"
  | "otra"
  | "jefe_extra"
  | "elegir"
  | "guion"
  | "cierre"
  | "vacio"
  | "pausa"
  | "";

export type Suggestion = "sede" | "areas" | "yesno" | "sino" | "frequency" | "feeling" | "bloque" | "more" | "done" | "step" | "tool" | null;

type GuionKind =
  | "roster"
  | "persona"
  | "area"
  | "grupo"
  | "rotacion"
  | "verifica"
  | "pesa"
  | "aprobaciones"
  | "reuniones"
  | "carga"
  | "coordinacion"
  | "estrategia"
  | "cambio";

type GuionPaso = {
  id: string;
  kind: GuionKind;
  question: string;
  sujetoId: string | null;
  sujetoNombre: string;
  titulo: string;
};

type Draft = {
  area: string;
  cargo: string;
  taskId: string | null;
  taskName: string;
  steps: string[];
  duracion: string;
  periodicidad: string;
  verificacion: string;
  herramientas: string;
  comentario: string;
  sentimiento: string;
  fuente: string;
  sujetoId: string | null;
  alcance: Alcance;
};

export type EngineState = {
  phase: Phase;
  slot: Slot;
  sede: Sede | null;
  persona: Persona | null;
  sessionId: string | null;
  sessionPersisted: boolean;
  candidates: Persona[];
  pendingName: string;
  perfil: Perfil | null;
  perfilForzado: Perfil | null;
  isManager: boolean;
  reportText: string;
  scope: Alcance;
  tasks: Tarea[];
  pendingTasks: string[];
  stepNudged: boolean;
  confirmoNombre: boolean;
  jefeExtraHecho: boolean;
  ownDone: boolean;
  teamDone: boolean;
  ambiguo: boolean;
  ofrecerCerrar: boolean;
  draft: Draft;
  guion: GuionPaso[];
  guionIndex: number;
  question: string;
  resumePhase: Phase;
  resumeSlot: Slot;
  resumeQuestion: string;
  placeholder: string;
  suggestion: Suggestion;
  lastReaction: string;
  reactionTick: number;
};

export type Effect =
  | { type: "upsertPersona"; persona: Persona }
  | { type: "ensureSession"; session: Sesion }
  | { type: "saveTask"; task: Tarea }
  | { type: "completeSession"; sessionId: string };

export type Result = { state: EngineState; effects: Effect[]; robotText: string };

const TAREAS: Phase[] = [
  "ask_bloque",
  "ask_task_name",
  "confirm_task",
  "ask_step",
  "ask_verify",
  "ask_tool",
  "ask_duration",
  "ask_frequency",
  "ask_feeling",
  "ask_more",
  "ask_jefe_extra",
  "ask_offer",
  "ask_guion",
  "ask_cierre",
];

function emptyDraft(): Draft {
  return {
    area: "",
    cargo: "",
    taskId: null,
    taskName: "",
    steps: [],
    duracion: "",
    periodicidad: "",
    verificacion: "",
    herramientas: "",
    comentario: "",
    sentimiento: "",
    fuente: "propia",
    sujetoId: null,
    alcance: "propia",
  };
}

function clearTask(draft: Draft): Draft {
  return {
    ...draft,
    taskId: null,
    taskName: "",
    steps: [],
    duracion: "",
    periodicidad: "",
    verificacion: "",
    herramientas: "",
    comentario: "",
    sentimiento: "",
    fuente: "propia",
    sujetoId: null,
    alcance: "propia",
  };
}

function keep(state: EngineState, robotText: string): Result {
  return { state, effects: [], robotText };
}

function move(state: EngineState, patch: Partial<EngineState>, robotText: string, effects: Effect[] = []): Result {
  return { state: { ...state, ...patch, question: patch.question ?? robotText }, effects, robotText };
}

export function perfilDe(persona: Persona, personas: Persona[]): Perfil {
  const team = directs(personas, persona.id);
  if (team.length === 0) return "colaborador";
  if (!persona.managerId) return "director";
  const bosses = team.filter((person) => directs(personas, person.id).length > 0);
  return bosses.length > 0 ? "gerente" : "jefe_area";
}

export function etiquetaPerfil(perfil: Perfil | null): string {
  if (perfil === "jefe_area") return "Jefe de área";
  if (perfil === "gerente") return "Gerente";
  if (perfil === "director") return "Director";
  return "Colaborador";
}

function titulo(value: string): string {
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  return cleaned.charAt(0).toLocaleUpperCase("es") + cleaned.slice(1);
}

function listaPersonas(people: Persona[]): string {
  const bits = people.map((person) => `${person.nombre ?? person.cargo} (${person.cargo})`);
  if (bits.length === 0) return "tu equipo";
  if (bits.length === 1) return bits[0];
  return `${bits.slice(0, -1).join(", ")} y ${bits[bits.length - 1]}`;
}

function jefeDe(personaId: string | null, personas: Persona[]): string {
  const person = personas.find((item) => item.id === personaId);
  if (!person) return "";
  if (person.reportaATexto) return person.reportaATexto;
  const boss = personas.find((item) => item.id === person.managerId);
  return boss?.nombre || boss?.cargo || "";
}

function said(value: string): string {
  return norm(withoutFillers(value));
}

function matches(value: string, phrases: string[]): boolean {
  const plain = said(value);
  return isExact(value, phrases) || (plain.length > 0 && isExact(plain, phrases));
}

function cleanFrequency(value: string): string {
  const plain = norm(value);
  if (plain.includes("quincen")) return "Quincenal";
  const cleaned = cleanPhrase(value);
  const key = norm(cleaned);
  return FRECUENCIAS.find((item) => key === norm(item) || key.includes(norm(item))) ?? titulo(cleaned);
}

function cleanFeeling(value: string): string {
  const cleaned = cleanPhrase(value);
  const plain = norm(cleaned);
  return SENTIMIENTOS.find((item) => plain.includes(norm(item))) ?? cleaned;
}

function conReaccion(state: EngineState, cuerpo: string, texto: string): { text: string; lastReaction: string; tick: number } {
  const carga = /estres|pesad|harto|cansad|complic|preocup/.test(norm(texto));
  const reactions = carga ? COPY.reacciones : COPY.reacciones.filter((item) => !item.toLowerCase().includes("harto"));
  let tick = state.reactionTick + 1;
  let line = reactions[tick % reactions.length];
  if (line === state.lastReaction) {
    tick += 1;
    line = reactions[tick % reactions.length];
  }
  const local = tick % 4 === 0 ? (state.sede === "gt" ? COPY.chilero : COPY.chivo) : "";
  const empatia = carga && !line.toLowerCase().includes("harto") ? COPY.empatia : "";
  return { text: [local, empatia, line, cuerpo].filter(Boolean).join(" "), lastReaction: line, tick };
}

function decir(state: EngineState, cuerpo: string, texto: string, patch: Partial<EngineState>, effects: Effect[] = []): Result {
  const saidLine = conReaccion(state, cuerpo, texto);
  return move(state, { ...patch, lastReaction: saidLine.lastReaction, reactionTick: saidLine.tick, ambiguo: false, question: saidLine.text }, saidLine.text, effects);
}

export function begin(): EngineState {
  const question = COPY.sedePregunta;
  return {
    phase: "ask_sede",
    slot: "",
    sede: null,
    persona: null,
    sessionId: null,
    sessionPersisted: false,
    candidates: [],
    pendingName: "",
    perfil: null,
    perfilForzado: null,
    isManager: false,
    reportText: "",
    scope: "propia",
    tasks: [],
    pendingTasks: [],
    stepNudged: false,
    confirmoNombre: false,
    jefeExtraHecho: false,
    ownDone: false,
    teamDone: false,
    ambiguo: false,
    ofrecerCerrar: false,
    draft: emptyDraft(),
    guion: [],
    guionIndex: 0,
    question,
    resumePhase: "ask_sede",
    resumeSlot: "",
    resumeQuestion: question,
    placeholder: `${COPY.salvador} o ${COPY.guatemala}`,
    suggestion: "sede",
    lastReaction: "",
    reactionTick: 0,
  };
}

function buildGuion(persona: Persona, personas: Persona[], perfil: Perfil): GuionPaso[] {
  const team = directs(personas, persona.id);
  const areas = team.filter((person) => directs(personas, person.id).length > 0);
  const operativos = team.filter((person) => directs(personas, person.id).length === 0);
  const prompts: GuionPaso[] = [];
  if (team.length > 0) {
    prompts.push({ id: "roster", kind: "roster", question: COPY.roster(listaPersonas(team)), sujetoId: null, sujetoNombre: "", titulo: "" });
  }
  if (perfil === "jefe_area") {
    prompts.push({ id: "general", kind: "grupo", question: COPY.equipoDia, sujetoId: persona.id, sujetoNombre: persona.nombre ?? "", titulo: "Día a día del equipo" });
    for (const person of operativos) {
      prompts.push({
        id: person.id,
        kind: "persona",
        question: COPY.personaDia(person.nombre ?? person.cargo),
        sujetoId: person.id,
        sujetoNombre: person.nombre ?? person.cargo,
        titulo: `Día a día de ${person.nombre ?? person.cargo}`,
      });
    }
    prompts.push({ id: "rota", kind: "rotacion", question: COPY.rotacion, sujetoId: persona.id, sujetoNombre: "", titulo: "Tareas compartidas o rotadas" });
  } else {
    for (const lider of areas) {
      prompts.push({
        id: lider.id,
        kind: "area",
        question: COPY.areaDia(lider.area, lider.nombre ?? lider.cargo),
        sujetoId: lider.id,
        sujetoNombre: lider.nombre ?? lider.cargo,
        titulo: `Qué hace ${lider.area}`,
      });
    }
    if (operativos.length > 0) {
      prompts.push({
        id: "ics",
        kind: "grupo",
        question: COPY.grupoDia(listaPersonas(operativos)),
        sujetoId: persona.id,
        sujetoNombre: "",
        titulo: "Día a día del equipo directo",
      });
    }
    prompts.push({ id: "apr", kind: "aprobaciones", question: COPY.aprobaciones, sujetoId: persona.id, sujetoNombre: "", titulo: "Aprobaciones" });
    prompts.push({ id: "reu", kind: "reuniones", question: COPY.reuniones, sujetoId: persona.id, sujetoNombre: "", titulo: "Reuniones y reportes" });
    prompts.push({ id: "carga", kind: "carga", question: COPY.cargaAreas, sujetoId: persona.id, sujetoNombre: "", titulo: "Carga de las áreas" });
    if (perfil === "director") {
      prompts.push({ id: "coord", kind: "coordinacion", question: COPY.coordinacion, sujetoId: persona.id, sujetoNombre: "", titulo: "Coordinación entre áreas" });
      prompts.push({ id: "estr", kind: "estrategia", question: COPY.estrategia, sujetoId: persona.id, sujetoNombre: "", titulo: "Estratégico y operativo" });
      prompts.push({ id: "cambio", kind: "cambio", question: COPY.cambio, sujetoId: persona.id, sujetoNombre: "", titulo: "Qué cambiaría" });
    }
  }
  if (team.length === 0) {
    prompts.push({
      id: "quienes",
      kind: "grupo",
      question: "Contame, ¿quiénes tenés a cargo y qué hacen en el día a día?",
      sujetoId: persona.id,
      sujetoNombre: "",
      titulo: "Equipo a cargo",
    });
  }
  prompts.push({ id: "ver", kind: "verifica", question: COPY.verificaEquipo, sujetoId: persona.id, sujetoNombre: "", titulo: "Cómo verifica al equipo" });
  prompts.push({ id: "pesa", kind: "pesa", question: COPY.pesaEquipo, sujetoId: persona.id, sujetoNombre: "", titulo: "Lo que más pesa al equipo" });
  return prompts;
}

const SIN_CORREO = new Set(
  ["Carlos Alberto Valle", "Edwin Alexander Flores Escobar", "Krissia Yamileth Godoy Jovel"].map((nombre) => norm(nombre)),
);

export function pideCodigo(person: Persona): boolean {
  const correo = person.email?.trim() ?? "";
  if (!correo.includes("@")) return false;
  if (person.sede === "sv" && SIN_CORREO.has(norm(person.nombre ?? ""))) return false;
  return true;
}

function pedirCodigo(state: EngineState, persona: Persona): Result {
  const question = COPY.codigoEnviando;
  return move(
    state,
    {
      phase: "ask_codigo",
      persona,
      candidates: [],
      pendingName: persona.nombre ?? "",
      question,
      placeholder: COPY.phCodigo,
      suggestion: null,
    },
    question,
  );
}

function trasConfirmar(state: EngineState, persona: Persona, personas: Persona[]): Result {
  if (pideCodigo(persona)) return pedirCodigo(state, persona);
  return openInterview(state, persona, personas, [], null);
}

export function abrirEntrevista(state: EngineState, personas: Persona[]): Result {
  if (!state.persona) return keep(state, state.question);
  return openInterview(state, state.persona, personas, [], state.perfilForzado);
}

function openInterview(state: EngineState, persona: Persona, personas: Persona[], prior: Effect[], perfilForzado: Perfil | null): Result {
  const team = directs(personas, persona.id);
  const perfil = perfilForzado ?? perfilDe(persona, personas);
  const isManager = perfil !== "colaborador";
  const reportText = describeReports(team);
  const sessionId = state.sessionId ?? crypto.randomUUID();
  const effects = [...prior];
  if (!state.sessionPersisted) {
    effects.push({
      type: "ensureSession",
      session: {
        id: sessionId,
        sede: persona.sede,
        personaId: persona.id,
        estado: "en_curso",
        iniciadaEn: new Date().toISOString(),
        cerradaEn: null,
      },
    });
  }
  const base = {
    sede: persona.sede,
    persona,
    sessionId,
    perfil,
    perfilForzado,
    isManager,
    reportText,
    scope: "propia" as const,
    candidates: [],
    guion: buildGuion(persona, personas, perfil),
    guionIndex: 0,
  };
  const nombre = persona.nombre ?? "colega";
  if (!isManager) {
    const question = `${COPY.gusto(nombre)} ${COPY.preguntaTareaPropia}`;
    return move(state, { ...base, phase: "ask_task_name", slot: "tarea", question, placeholder: COPY.phTarea, suggestion: null }, question, effects);
  }
  const ficha = team.length > 0 ? `${COPY.fichaJefe(nombre, persona.cargo, team.length)} ` : `${COPY.gusto(nombre)} `;
  const question = `${ficha}${COPY.elegirBloque}`;
  return move(
    state,
    { ...base, phase: "ask_bloque", slot: "elegir", question, placeholder: COPY.phTarea, suggestion: "bloque" },
    question,
    effects,
  );
}

function closeInterview(state: EngineState, tasks: Tarea[]): Result {
  const nombre = state.persona?.nombre?.trim() ?? "";
  const question = COPY.gracias(nombre, tasks.length);
  const effects: Effect[] = state.sessionId ? [{ type: "completeSession", sessionId: state.sessionId }] : [];
  return move(state, { phase: "done", slot: "", tasks, question, placeholder: "", suggestion: null }, question, effects);
}

function makeTask(state: EngineState, personas: Persona[], extra: Partial<Tarea> = {}): Tarea {
  const sujeto = extra.personaId ?? state.draft.sujetoId ?? state.persona?.id ?? "";
  const sujetoPersona = personas.find((person) => person.id === sujeto);
  return {
    id: extra.id ?? state.draft.taskId ?? crypto.randomUUID(),
    sesionId: state.sessionId ?? "",
    sede: state.sede ?? "sv",
    personaId: sujeto,
    nombre: extra.nombre ?? state.draft.taskName,
    pasos: extra.pasos ?? state.draft.steps,
    duracion: extra.duracion ?? state.draft.duracion,
    periodicidad: extra.periodicidad ?? state.draft.periodicidad,
    sentimiento: extra.sentimiento ?? state.draft.sentimiento,
    alcance: extra.alcance ?? state.draft.alcance,
    orden: state.tasks.length + 1,
    creadoEn: new Date().toISOString(),
    herramientas: extra.herramientas ?? state.draft.herramientas,
    verificacion: extra.verificacion ?? state.draft.verificacion,
    fuente: extra.fuente ?? state.draft.fuente,
    comentario: extra.comentario ?? state.draft.comentario,
    perfil: extra.perfil ?? etiquetaPerfil(sujetoPersona ? perfilDe(sujetoPersona, personas) : state.perfil),
    jefe: extra.jefe ?? jefeDe(sujeto, personas),
  };
}

function repetida(state: EngineState, nombre: string): boolean {
  return state.tasks.some((task) => norm(task.nombre) === norm(nombre) && task.alcance === "propia");
}

function empezarTarea(state: EngineState, nombre: string, resto: string[]): Result {
  if (nombre.length < 2) return keep(state, COPY.decimeNombre);
  if (repetida(state, nombre)) return keep(state, COPY.repetida);
  const draft: Draft = {
    ...clearTask(state.draft),
    taskId: crypto.randomUUID(),
    taskName: nombre,
    fuente: "propia",
    sujetoId: state.persona?.id ?? null,
    alcance: "propia",
  };
  if (!state.confirmoNombre) {
    const question = COPY.confirmarTarea(nombre);
    return move(
      state,
      { phase: "confirm_task", slot: "confirmar_nombre", pendingTasks: [...state.pendingTasks, ...resto], draft, question, placeholder: COPY.siCierre, suggestion: "sino" },
      question,
    );
  }
  const question = `${nombre}. ${COPY.primerPaso}`;
  return move(
    state,
    {
      phase: "ask_step",
      slot: "como",
      pendingTasks: [...state.pendingTasks, ...resto],
      stepNudged: false,
      draft,
      question,
      placeholder: COPY.phPaso,
      suggestion: null,
    },
    question,
  );
}

function irVerificacion(state: EngineState, draft: Draft, texto: string): Result {
  return decir(state, COPY.queVerifica, texto, {
    phase: "ask_verify",
    slot: "verificacion",
    draft,
    ofrecerCerrar: false,
    question: COPY.queVerifica,
    placeholder: COPY.phPaso,
    suggestion: null,
  });
}

function despuesDePropia(state: EngineState): Result {
  if (state.pendingTasks.length > 0) {
    const [nombre, ...resto] = state.pendingTasks;
    return empezarTarea({ ...state, pendingTasks: [] }, nombre, resto);
  }
  if (state.perfil && state.perfil !== "colaborador" && !state.jefeExtraHecho) {
    return move(state, { phase: "ask_jefe_extra", slot: "jefe_extra", question: COPY.jefeExtra, placeholder: COPY.phTarea, suggestion: null }, COPY.jefeExtra);
  }
  return ofrecerLoQueFalta({ ...state, ownDone: true });
}

function ofrecerLoQueFalta(state: EngineState): Result {
  const ownDone = state.ownDone;
  const teamDone = state.teamDone || state.perfil === "colaborador";
  if (!ownDone && teamDone) return entrarPropias({ ...state, teamDone: true });
  if (ownDone && !teamDone && state.perfil && state.perfil !== "colaborador") return entrarEquipo({ ...state, ownDone: true });
  const question = COPY.cierreFinal;
  return move(state, { phase: "ask_cierre", slot: "cierre", ownDone: true, teamDone, question, placeholder: COPY.phOtra, suggestion: null }, question);
}

function entrarEquipo(state: EngineState): Result {
  const paso = state.guion[0];
  if (!paso) return ofrecerLoQueFalta({ ...state, teamDone: true });
  return move(state, { phase: "ask_guion", slot: "guion", guionIndex: 0, question: paso.question, suggestion: null }, paso.question);
}

function entrarPropias(state: EngineState): Result {
  const question = state.perfil && state.perfil !== "colaborador" ? COPY.preguntaTareaJefe : COPY.preguntaTareaPropia;
  return move(state, { phase: "ask_task_name", slot: "tarea", question, placeholder: COPY.phTarea, suggestion: null }, question);
}

function pausar(state: EngineState): Result {
  return move(
    state,
    {
      phase: "ask_pausa",
      slot: "pausa",
      resumePhase: state.phase,
      resumeSlot: state.slot,
      resumeQuestion: state.question,
      question: COPY.guardarAvance,
      suggestion: "sino",
    },
    COPY.guardarAvance,
  );
}

function construirPersona(
  personas: Persona[],
  sede: Sede,
  nombre: string,
  cargo: string,
  area: string,
  jefe: string,
): { persona: Persona; lista: Persona[] } {
  const manager = resolveManager(jefe, personas, sede);
  const ancla = manager.id ?? anclaDeArea(personas, sede, area);
  const slot = findSlot(personas, sede, cargo, area);
  const persona: Persona = slot
    ? {
        ...slot,
        nombre,
        managerId: manager.id ?? slot.managerId ?? ancla,
        reportaATexto: manager.id ? null : manager.texto,
      }
    : {
        id: crypto.randomUUID(),
        sede,
        nombre,
        cargo,
        area,
        email: null,
        managerId: ancla,
        reportaATexto: manager.id ? null : manager.texto,
        origen: "entrevista",
        orden: 800 + personas.filter((item) => item.sede === sede).length,
      };
  const lista = personas.some((item) => item.id === persona.id)
    ? personas.map((item) => (item.id === persona.id ? persona : item))
    : [...personas, persona];
  return { persona, lista };
}

function registrar(state: EngineState, personas: Persona[], tieneGente: boolean): Result {
  const sede = state.sede;
  if (!sede) return keep(state, state.question);
  const { persona, lista } = construirPersona(
    personas,
    sede,
    state.pendingName,
    state.draft.cargo,
    state.draft.area,
    state.draft.comentario || "no sé",
  );
  const forzado = tieneGente ? "jefe_area" : "colaborador";
  return openInterview(state, persona, lista, [{ type: "upsertPersona", persona }], forzado);
}

export function prepararPersona(
  personas: Persona[],
  sede: Sede,
  nombre: string,
  cargo: string,
  area: string,
  jefe: string,
): { persona: Persona; lista: Persona[]; nueva: boolean } | null {
  const named = matchPersonas(
    nombre,
    personas.filter((person) => person.sede === sede),
  );
  const exact = named.filter((item) => item.exact);
  if (exact.length === 1) return { persona: exact[0].person, lista: personas, nueva: false };
  if (named.length === 1) return { persona: named[0].person, lista: personas, nueva: false };
  if (named.length > 1) return null;
  const areaLimpia = canonicalArea(area, areasOf(personas, sede)) || tidyName(area);
  const built = construirPersona(personas, sede, tidyName(nombre), tidyName(cargo) || cargo, areaLimpia, jefe || "no sé");
  return { ...built, nueva: true };
}

function resolveManager(text: string, personas: Persona[], sede: Sede): { id: string | null; texto: string | null } {
  if (!text.trim() || isUnknownManager(text)) return { id: null, texto: null };
  const named = matchPersonas(text, personas.filter((person) => person.sede === sede && person.nombre));
  if (named.length === 1) return { id: named[0].person.id, texto: named[0].person.nombre };
  const n = norm(text);
  const byCargo = personas.filter((person) => {
    if (person.sede !== sede) return false;
    const cargo = norm(person.cargo);
    return cargo === n || (n.length > 3 && (cargo.includes(n) || n.includes(cargo)));
  });
  if (byCargo.length === 1) return { id: byCargo[0].id, texto: byCargo[0].nombre ?? byCargo[0].cargo };
  return { id: null, texto: tidyName(text) };
}

function findSlot(personas: Persona[], sede: Sede, cargo: string, area: string): Persona | null {
  const empties = personas.filter((person) => person.sede === sede && !person.nombre);
  const nc = norm(cargo);
  const na = norm(area);
  const exact = empties.filter((person) => norm(person.cargo) === nc && norm(person.area) === na);
  if (exact[0]) return exact[0];
  const byCargo = empties.filter((person) => norm(person.cargo) === nc || norm(person.area) === nc);
  const sameArea = byCargo.filter((person) => norm(person.area) === na);
  if (sameArea[0]) return sameArea[0];
  if (byCargo.length === 1) return byCargo[0];
  const loose = empties.filter((person) => {
    const c = norm(person.cargo);
    const a = norm(person.area);
    const cargoClose = nc.length > 3 && (c.includes(nc) || nc.includes(c));
    const areaClose = a === na || na.includes(a) || a.includes(na);
    return cargoClose && areaClose;
  });
  return loose[0] ?? null;
}

function nombresDe(analisis: Analisis, text: string): string[] {
  const detectadas = analisis.tareas_detectadas.map((tarea) => tarea.nombre).filter((nombre) => nombre.length > 1);
  if (analisis.intencion === "varias_tareas" && detectadas.length > 1) return detectadas;
  const limpio = extractCargo(text);
  return limpio.length > 1 ? [limpio] : detectadas;
}

function pasosDe(analisis: Analisis, text: string): string[] {
  const detectados = analisis.tareas_detectadas.flatMap((tarea) => tarea.pasos).filter(Boolean);
  if (detectados.length > 0) return detectados;
  return splitSteps(text).filter((paso) => !matches(paso, ["listo", "ya", "nada", "eso es todo"]));
}

function quererEquipo(text: string): boolean {
  const plain = norm(text);
  return /\bequipo\b/.test(plain) || /\bareas?\b/.test(plain);
}

function yaNoHayMas(text: string): boolean {
  const plain = norm(text);
  return (
    plain.includes("no hay mas") ||
    plain.includes("ya no hay") ||
    plain.includes("nada mas") ||
    plain.includes("eso es todo") ||
    plain.includes("hasta ahi") ||
    plain.includes("ahi termina") ||
    plain.includes("ya termine") ||
    plain === "ya" ||
    plain === "listo" ||
    plain === "nada"
  );
}

function quererMias(text: string): boolean {
  const plain = norm(text);
  return plain.includes("mis tareas") || plain.includes("lo mio") || plain.includes("lo que hago") || plain === "mias" || plain === "yo";
}

export function respond(state: EngineState, raw: string, personas: Persona[], analysis?: Analisis): Result {
  const text = raw.trim();
  if (!text) return keep(state, `${COPY.noEscuche} ${state.question}`);
  if (state.phase === "done") {
    const question = COPY.yaGuardada(state.persona?.nombre ?? "");
    return move(state, { question }, question);
  }
  const analisis =
    analysis ??
    analizarLocal({
      texto: text,
      rol: state.perfil,
      fase: state.phase,
      slot: state.slot,
      tareaActual: state.draft.taskName,
      sede: state.sede,
      tareasYa: state.tasks.map((task) => task.nombre),
    });
  const enTarea = TAREAS.includes(state.phase);
  if (analisis.intencion === "pregunta_al_robot") return keep(state, `${COPY.robotHonesto} ${state.question}`);
  if (analisis.intencion === "fuera_de_tema" && enTarea) return keep(state, `${COPY.fueraTema} ${state.question}`);
  if (analisis.intencion === "rechaza" && enTarea) return pausar(state);

  const inSede = personas.filter((person) => person.sede === state.sede);
  switch (state.phase) {
    case "ask_sede": {
      const sede = parseSede(text);
      if (!sede) return keep(state, COPY.sedeNo);
      const question = COPY.preguntarNombre(sedeLabel(sede));
      return move(state, { phase: "ask_name", sede, slot: "", question, placeholder: COPY.phNombre, suggestion: null }, question);
    }
    case "ask_name": {
      const pendingName = extractPersonName(text);
      if (pendingName.length < 2) return keep(state, `${COPY.noEscuche} ${state.question}`);
      const matches = matchPersonas(pendingName, inSede.filter((person) => person.nombre));
      if (matches.length >= 1) {
        const only = matches.length === 1 ? matches[0].person : null;
        const question = only ? COPY.confirmar(only.nombre ?? pendingName, only.cargo) : COPY.confirmarVarios;
        return move(
          state,
          {
            phase: "confirm_match",
            slot: "",
            candidates: matches.map((item) => item.person),
            pendingName,
            question,
            placeholder: only ? COPY.siSoy : COPY.phElegir,
            suggestion: only ? "yesno" : null,
          },
          question,
        );
      }
      const question = COPY.noEncontrado(pendingName, sedeLabel(state.sede!));
      return move(state, { phase: "ask_area", slot: "", pendingName, question, placeholder: COPY.phDepartamento, suggestion: "areas" }, question);
    }
    case "confirm_match": {
      if (isNo(withoutFillers(text)) || matches(text, ["ninguno", "ninguna", "no soy yo"])) {
        const question = COPY.noSos(state.pendingName);
        return move(state, { phase: "ask_area", slot: "", candidates: [], question, placeholder: COPY.phDepartamento, suggestion: "areas" }, question);
      }
      const asNumber = Number(norm(text));
      if (Number.isInteger(asNumber) && asNumber >= 1 && asNumber <= state.candidates.length) {
        return trasConfirmar(state, state.candidates[asNumber - 1], personas);
      }
      if (state.candidates.length === 1 && (isYes(withoutFillers(text)) || leadingYes(text))) {
        return trasConfirmar(state, state.candidates[0], personas);
      }
      const again = matchPersonas(text, state.candidates);
      if (again.length === 1) return trasConfirmar(state, again[0].person, personas);
      return keep(state, `${COPY.opcionNo} ${state.question}`);
    }
    case "ask_codigo":
      return keep(state, state.question);
    case "ask_area": {
      const area = canonicalArea(cleanPhrase(text), areasOf(personas, state.sede!));
      const question = COPY.preguntarCargo;
      return move(state, { phase: "ask_cargo", slot: "", draft: { ...state.draft, area }, question, placeholder: COPY.phCargo, suggestion: null }, question);
    }
    case "ask_cargo": {
      const cargo = extractCargo(text);
      if (cargo.length < 2) return keep(state, `${COPY.noEscuche} ${state.question}`);
      const question = COPY.preguntarJefe;
      return move(state, { phase: "ask_jefe", slot: "", draft: { ...state.draft, cargo }, question, placeholder: COPY.phJefe, suggestion: null }, question);
    }
    case "ask_jefe": {
      const question = COPY.genteACargo;
      return move(
        state,
        { phase: "ask_gente", slot: "elegir", draft: { ...state.draft, comentario: text }, question, suggestion: "sino" },
        question,
      );
    }
    case "ask_gente": {
      const plain = norm(withoutFillers(text));
      const no =
        isNo(withoutFillers(text)) ||
        plain.startsWith("no ") ||
        plain.includes("no tengo") ||
        analisis.intencion === "no_tiene_mas" ||
        analisis.intencion === "no_sabe";
      const si = !no && (isYes(withoutFillers(text)) || plain.includes("tengo") || plain.includes("gente") || quererEquipo(text));
      if (!si && !no) return keep(state, COPY.genteACargo);
      return registrar(state, personas, si);
    }
    case "ask_bloque": {
      const equipo = quererEquipo(text);
      const propias = quererMias(text);
      if (equipo && !propias) return entrarEquipo(state);
      if (propias) return entrarPropias(state);
      if (equipo) return entrarEquipo(state);
      return keep(state, state.question);
    }
    case "ask_offer": {
      if (quererEquipo(text)) return entrarEquipo({ ...state, ownDone: true });
      if (quererMias(text)) return entrarPropias({ ...state, teamDone: true });
      return ofrecerLoQueFalta(state);
    }
    case "ask_pausa": {
      if (isNo(text)) {
        return move(state, { phase: state.resumePhase, slot: state.resumeSlot, question: state.resumeQuestion, suggestion: null }, state.resumeQuestion);
      }
      const effects: Effect[] = [];
      let tasks = state.tasks;
      if (state.draft.taskName && state.sessionId && state.persona) {
        const task = makeTask(state, personas, { comentario: state.draft.comentario || "Quedó a medias" });
        tasks = [...tasks, task];
        effects.push({ type: "saveTask", task });
      }
      const cerrado = closeInterview({ ...state, tasks }, tasks);
      return { ...cerrado, effects: [...effects, ...cerrado.effects] };
    }
    case "confirm_empty": {
      if (norm(text) === "confirmo" || isYes(text) || analisis.intencion === "no_tiene_mas") return closeInterview(state, state.tasks);
      if (isNo(text) || norm(text).includes("anotar")) return entrarPropias(state);
      return empezarTarea(state, nombresDe(analisis, text)[0] ?? "", nombresDe(analisis, text).slice(1));
    }
    case "ask_task_name":
      return responderTarea(state, analisis, text);
    case "confirm_task":
      return responderConfirmar(state, analisis, text);
    case "ask_step":
      return responderPasos(state, analisis, text);
    case "ask_verify":
      return decir(state, COPY.queHerramientas, text, {
        phase: "ask_tool",
        slot: "herramientas",
        draft: { ...state.draft, verificacion: analisis.intencion === "no_sabe" ? "" : cleanPhrase(analisis.dato_actual || text) },
        question: COPY.queHerramientas,
        placeholder: COPY.phHerramienta,
        suggestion: null,
      });
    case "ask_tool": {
      const vacio = analisis.intencion === "no_sabe" || matches(text, ["ninguna", "ninguno", "no", "a mano"]);
      const herramienta = vacio ? "" : titulo(analisis.tareas_detectadas[0]?.herramientas.join(", ") || analisis.dato_actual || text);
      return decir(state, COPY.cuantoTiempo, text, {
        phase: "ask_duration",
        slot: "duracion",
        draft: { ...state.draft, herramientas: herramienta },
        question: COPY.cuantoTiempo,
        placeholder: COPY.phTiempo,
        suggestion: null,
      });
    }
    case "ask_duration":
      return decir(state, COPY.cadaCuanto, text, {
        phase: "ask_frequency",
        slot: "periodicidad",
        draft: { ...state.draft, duracion: analisis.intencion === "no_sabe" ? "" : titulo(analisis.dato_actual || text) },
        question: COPY.cadaCuanto,
        placeholder: COPY.phFrecuencia,
        suggestion: "frequency",
      });
    case "ask_frequency":
      return decir(state, COPY.comoSentis, text, {
        phase: "ask_feeling",
        slot: "sentimiento",
        draft: { ...state.draft, periodicidad: analisis.intencion === "no_sabe" ? "" : cleanFrequency(analisis.dato_actual || text) },
        question: COPY.comoSentis,
        placeholder: COPY.phSentir,
        suggestion: "feeling",
      });
    case "ask_feeling":
      return cerrarTareaActual(state, analisis, text, personas);
    case "ask_more":
      return responderOtra(state, analisis, text);
    case "ask_jefe_extra": {
      const task = makeTask(state, personas, {
        id: crypto.randomUUID(),
        nombre: "Trabajo de jefatura",
        pasos: analisis.intencion === "no_sabe" ? [] : splitSteps(text).slice(0, 12),
        comentario: cleanPhrase(text),
        fuente: "propia",
        alcance: "propia",
        personaId: state.persona?.id,
      });
      const tasks = analisis.intencion === "no_sabe" || isNo(text) ? state.tasks : [...state.tasks, task];
      const effects: Effect[] = tasks === state.tasks ? [] : [{ type: "saveTask", task }];
      const siguiente = despuesDePropia({ ...state, tasks, jefeExtraHecho: true, ownDone: true });
      return { ...siguiente, effects: [...effects, ...siguiente.effects] };
    }
    case "ask_guion":
      return responderGuion(state, analisis, text, personas);
    case "ask_cierre": {
      const vacio = isNo(text) || analisis.intencion === "no_tiene_mas" || analisis.intencion === "no_sabe" || matches(text, ["nada", "nada mas"]);
      if (vacio || !state.persona || !state.sessionId) return closeInterview(state, state.tasks);
      const task = makeTask(state, personas, {
        id: crypto.randomUUID(),
        nombre: "Algo más del trabajo",
        pasos: [],
        comentario: cleanPhrase(text),
        fuente: "propia",
        alcance: "propia",
        personaId: state.persona.id,
      });
      const cerrado = closeInterview({ ...state, tasks: [...state.tasks, task] }, [...state.tasks, task]);
      return { ...cerrado, effects: [{ type: "saveTask", task }, ...cerrado.effects] };
    }
    default:
      return keep(state, state.question);
  }
}

function responderTarea(state: EngineState, analisis: Analisis, text: string): Result {
  if (analisis.siguiente_accion === "vago") return keep(state, COPY.vago);
  if (analisis.intencion === "ambigua" && !state.ambiguo) {
    return move(state, { ambiguo: true, question: COPY.ahiTermina }, COPY.ahiTermina);
  }
  if (analisis.intencion === "no_tiene_mas" || matches(text, ["ya termine", "no tengo mas", "nada mas", "eso es todo"])) {
    const propias = state.tasks.filter((task) => task.alcance === "propia" && task.nombre !== "Algo más del trabajo");
    if (propias.length === 0) {
      const question = COPY.cerrarVacio;
      return move(state, { phase: "confirm_empty", slot: "vacio", question, suggestion: "yesno" }, question);
    }
    return despuesDePropia(state);
  }
  if (analisis.intencion === "varias_tareas") {
    const nombres = nombresDe(analisis, text);
    return empezarTarea(state, nombres[0] ?? "", nombres.slice(1));
  }
  const yes = leadingYes(withoutFillers(text));
  if (yes && !yes.rest) return keep(state, COPY.decimeNombre);
  const nombre = extractCargo(yes?.rest || analisis.dato_actual || text);
  return empezarTarea(state, nombre, []);
}

function responderConfirmar(state: EngineState, analisis: Analisis, text: string): Result {
  const correccion = analisis.intencion === "corrige" ? analisis.dato_actual : "";
  const nuevo = correccion || (isNo(text) ? "" : "");
  if (nuevo.length > 2) {
    const question = `${COPY.actualizo(nuevo)} ${COPY.primerPaso}`;
    return move(
      state,
      {
        phase: "ask_step",
        slot: "como",
        confirmoNombre: true,
        draft: { ...state.draft, taskName: extractCargo(nuevo) || nuevo },
        question,
        suggestion: null,
      },
      question,
    );
  }
  if (isNo(text) && !leadingYes(text)) return keep(state, COPY.decimeNombre);
  const question = COPY.primerPaso;
  return move(state, { phase: "ask_step", slot: "como", confirmoNombre: true, question, placeholder: COPY.phPaso, suggestion: null }, question);
}

function responderPasos(state: EngineState, analisis: Analisis, text: string): Result {
  if (analisis.intencion === "ambigua" && !state.ambiguo) {
    return move(state, { ambiguo: true, question: COPY.ahiTermina }, COPY.ahiTermina);
  }
  const termina = analisis.intencion === "termina_tarea" || analisis.intencion === "no_tiene_mas" || state.ofrecerCerrar && (isYes(text) || isNo(text));
  const pasosNuevos = analisis.intencion === "no_sabe" ? [] : pasosDe(analisis, text);
  if (termina && state.draft.steps.length === 0 && pasosNuevos.length === 0 && !state.stepNudged) {
    return move(state, { stepNudged: true, slot: "sigue", question: COPY.unPaso, suggestion: null }, COPY.unPaso);
  }
  const steps = [...state.draft.steps, ...pasosNuevos].slice(0, 12);
  const draft = { ...state.draft, steps };
  if (steps.length >= 12 && !termina && !state.ofrecerCerrar) {
    return decir(state, COPY.pasosMax, text, { slot: "sigue", draft, ofrecerCerrar: true, question: COPY.pasosMax, suggestion: "sino" });
  }
  if (termina || pasosNuevos.length > 1 || analisis.completo || state.ofrecerCerrar) return irVerificacion(state, draft, text);
  return decir(state, COPY.siguientePaso, text, { slot: "sigue", stepNudged: false, draft, question: COPY.siguientePaso, placeholder: COPY.phPaso, suggestion: null });
}

function cerrarTareaActual(state: EngineState, analisis: Analisis, text: string, personas: Persona[]): Result {
  if (!state.persona || !state.sessionId) return keep(state, COPY.sesionPerdida);
  const task = makeTask(state, personas, {
    sentimiento: analisis.intencion === "no_sabe" ? "" : cleanFeeling(analisis.dato_actual || text),
  });
  const tasks = [...state.tasks, task];
  const propias = tasks.filter((item) => item.alcance === "propia" && item.nombre !== "Trabajo de jefatura");
  const question = propias.length <= 1 ? COPY.otraTarea : COPY.otraTareaMas;
  return decir(
    state,
    question,
    text,
    { phase: "ask_more", slot: "otra", tasks, draft: clearTask(state.draft), question, placeholder: COPY.phOtra, suggestion: "sino" },
    [{ type: "saveTask", task }],
  );
}

function responderOtra(state: EngineState, analisis: Analisis, text: string): Result {
  if (analisis.intencion === "no_tiene_mas" || isNo(text) || matches(text, ["esa fue la principal", "solo esa", "nada mas"])) {
    return despuesDePropia(state);
  }
  if (analisis.intencion === "varias_tareas") {
    const nombres = nombresDe(analisis, text);
    return empezarTarea(state, nombres[0] ?? "", nombres.slice(1));
  }
  const yes = leadingYes(withoutFillers(text));
  if (yes && !yes.rest) return entrarPropias(state);
  const nombre = extractCargo(yes?.rest || analisis.dato_actual || text);
  if (nombre.length < 2) return keep(state, COPY.decimeNombre);
  return empezarTarea(state, nombre, []);
}

function responderGuion(state: EngineState, analisis: Analisis, text: string, personas: Persona[]): Result {
  const paso = state.guion[state.guionIndex];
  if (!paso) return ofrecerLoQueFalta({ ...state, teamDone: true });
  if (analisis.intencion === "no_tiene_mas" || analisis.intencion === "rechaza" || yaNoHayMas(text)) {
    return ofrecerLoQueFalta({ ...state, teamDone: true });
  }
  const effects: Effect[] = [];
  let tasks = state.tasks;
  const guardarNota = paso.kind !== "roster" && analisis.intencion !== "no_sabe" && !isYes(text) && !isNo(text);
  if (guardarNota && state.persona && state.sessionId && (cleanPhrase(text).length > 2 || paso.kind === "persona" || paso.kind === "area")) {
    const sujeto = paso.sujetoId ?? state.persona.id;
    const task = makeTask(state, personas, {
      id: crypto.randomUUID(),
      personaId: sujeto,
      nombre: paso.titulo || cleanPhrase(text),
      pasos: splitSteps(text).slice(0, 12),
      comentario: cleanPhrase(text),
      fuente: `reportada por jefe: ${state.persona.nombre ?? "jefe"}`,
      alcance: "equipo",
      herramientas: "",
      verificacion: paso.kind === "verifica" ? cleanPhrase(text) : "",
    });
    tasks = [...tasks, task];
    effects.push({ type: "saveTask", task });
  }
  const siguiente = state.guionIndex + 1;
  const proximo = state.guion[siguiente];
  if (!proximo) return ofrecerLoQueFalta({ ...state, tasks, teamDone: true, guionIndex: siguiente });
  const cuerpo = analisis.intencion === "no_sabe" ? `${COPY.noSabeDato} ${proximo.question}` : proximo.question;
  return decir(state, cuerpo, text, { tasks, guionIndex: siguiente, question: cuerpo, suggestion: null }, effects);
}
