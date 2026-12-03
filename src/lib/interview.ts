import { COPY } from "../copy/ian";
import type { Alcance, Persona, Sede, Sesion, Tarea } from "../types";
import {
  areasOf,
  canonicalArea,
  describeReports,
  directs,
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
} from "./text";

export type Phase =
  | "ask_sede"
  | "ask_name"
  | "confirm_match"
  | "ask_area"
  | "ask_cargo"
  | "ask_task_name"
  | "confirm_empty"
  | "ask_step"
  | "ask_tool"
  | "ask_duration"
  | "ask_frequency"
  | "ask_feeling"
  | "ask_more"
  | "done";

export type Suggestion =
  | "sede"
  | "areas"
  | "yesno"
  | "frequency"
  | "feeling"
  | "more"
  | "done"
  | "step"
  | "tool"
  | null;

type Draft = {
  area: string;
  cargo: string;
  taskId: string | null;
  taskName: string;
  steps: string[];
  duracion: string;
  periodicidad: string;
};

export type EngineState = {
  phase: Phase;
  sede: Sede | null;
  persona: Persona | null;
  sessionId: string | null;
  sessionPersisted: boolean;
  candidates: Persona[];
  pendingName: string;
  isManager: boolean;
  reportText: string;
  scope: Alcance;
  tasks: Tarea[];
  stepNudged: boolean;
  draft: Draft;
  question: string;
  placeholder: string;
  suggestion: Suggestion;
};

export type Effect =
  | { type: "upsertPersona"; persona: Persona }
  | { type: "ensureSession"; session: Sesion }
  | { type: "saveTask"; task: Tarea }
  | { type: "completeSession"; sessionId: string };

export type Result = { state: EngineState; effects: Effect[]; robotText: string };

const TASK_DONE = [
  "ya termine",
  "termine",
  "eso es todo",
  "es todo",
  "eso seria todo",
  "no hay mas",
  "nada mas",
  "no tengo mas",
  "no tengo mas tareas",
  "he terminado",
  "fin",
  "conclui",
  "hasta ahi",
  "ya esta",
  "ya cubrimos todo",
  "no hay otra",
  "cerramos",
  "cerremos",
  "ya termine por hoy",
];

const MORE_DONE = [...TASK_DONE, "no", "nop", "ninguna", "ninguno", "listo", "ya", "no mas"];

const STEP_DONE = [
  "listo",
  "ya",
  "eso es todo",
  "es todo",
  "no hay mas",
  "nada mas",
  "ya no",
  "fin",
  "no mas",
  "no hay mas pasos",
  "listo no hay mas pasos",
  "ya no hay mas",
  "listo no hay mas",
];

const NO_TOOL = ["ninguna", "ninguno", "no uso", "no uso herramienta", "sin herramienta", "a mano", "no aplica", "no"];

function emptyDraft(): Draft {
  return { area: "", cargo: "", taskId: null, taskName: "", steps: [], duracion: "", periodicidad: "" };
}

function keep(state: EngineState, robotText: string): Result {
  return { state, effects: [], robotText };
}

function move(state: EngineState, patch: Partial<EngineState>, robotText: string, effects: Effect[] = []): Result {
  return { state: { ...state, ...patch, question: patch.question ?? robotText }, effects, robotText };
}

export function begin(): EngineState {
  const question = COPY.sedePregunta;
  return {
    phase: "ask_sede",
    sede: null,
    persona: null,
    sessionId: null,
    sessionPersisted: false,
    candidates: [],
    pendingName: "",
    isManager: false,
    reportText: "",
    scope: "propia",
    tasks: [],
    stepNudged: false,
    draft: emptyDraft(),
    question,
    placeholder: `${COPY.salvador} o ${COPY.guatemala}`,
    suggestion: "sede",
  };
}

function clearTask(draft: Draft): Draft {
  return { ...draft, taskId: null, taskName: "", steps: [], duracion: "", periodicidad: "" };
}

function openInterview(
  state: EngineState,
  persona: Persona,
  personas: Persona[],
  prior: Effect[],
  intro: string,
): Result {
  const team = directs(personas, persona.id);
  const isManager = team.length > 0;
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
  const pregunta = isManager ? COPY.preguntaTareaJefe : COPY.preguntaTareaPropia;
  const question = `${intro} ${pregunta}`;
  return move(
    state,
    {
      phase: "ask_task_name",
      sede: persona.sede,
      persona,
      sessionId,
      isManager,
      reportText,
      scope: "propia",
      candidates: [],
      question,
      placeholder: COPY.phTarea,
      suggestion: "done",
    },
    question,
    effects,
  );
}

function foundIntro(persona: Persona): string {
  return COPY.gusto(persona.nombre ?? "colega");
}

function closeInterview(state: EngineState, tasks: Tarea[]): Result {
  const count = tasks.length;
  const nombre = state.persona?.nombre ?? "colega";
  const question = COPY.gracias(nombre, count);
  const effects: Effect[] = state.sessionId ? [{ type: "completeSession", sessionId: state.sessionId }] : [];
  return move(state, { phase: "done", tasks, question, placeholder: "", suggestion: null }, question, effects);
}

function afterScope(state: EngineState, tasks: Tarea[]): Result {
  if (state.scope === "propia" && state.isManager) {
    const question = COPY.ahoraEquipo(state.reportText);
    return move(
      state,
      {
        phase: "ask_task_name",
        scope: "equipo",
        tasks,
        stepNudged: false,
        draft: clearTask(state.draft),
        question,
        placeholder: COPY.phEquipo,
        suggestion: "done",
      },
      question,
    );
  }
  return closeInterview(state, tasks);
}

function acceptTask(state: EngineState, name: string): Result {
  const taskName = name.replace(/\s+/g, " ").trim();
  if (taskName.length < 2) return keep(state, `${COPY.tareaCorta} ${state.question}`);
  const question = COPY.primerPaso(taskName);
  return move(
    state,
    {
      phase: "ask_step",
      stepNudged: false,
      draft: { ...state.draft, taskId: crypto.randomUUID(), taskName, steps: [], duracion: "", periodicidad: "" },
      question,
      placeholder: COPY.phPaso,
      suggestion: "step",
    },
    question,
  );
}

function register(state: EngineState, personas: Persona[], managerText: string): Result {
  const sede = state.sede;
  if (!sede) return keep(state, state.question);
  const area = state.draft.area;
  const cargo = state.draft.cargo;
  const manager = resolveManager(managerText, personas, sede);
  const slot = findSlot(personas, sede, cargo, area);
  const persona: Persona = slot
    ? {
        ...slot,
        nombre: state.pendingName,
        managerId: manager.id ?? slot.managerId,
        reportaATexto: manager.id ? null : manager.texto,
      }
    : {
        id: crypto.randomUUID(),
        sede,
        nombre: state.pendingName,
        cargo,
        area,
        email: null,
        managerId: manager.id,
        reportaATexto: manager.id ? null : manager.texto,
        origen: "entrevista",
        orden: 800 + personas.filter((item) => item.sede === sede).length,
      };
  const intro = COPY.quedaste(persona.nombre ?? "colega", persona.area, persona.cargo);
  const merged = personas.some((item) => item.id === persona.id)
    ? personas.map((item) => (item.id === persona.id ? persona : item))
    : [...personas, persona];
  return openInterview(state, persona, merged, [{ type: "upsertPersona", persona }], intro);
}

function resolveManager(text: string, personas: Persona[], sede: Sede): { id: string | null; texto: string | null } {
  if (isUnknownManager(text)) return { id: null, texto: null };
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

export function respond(state: EngineState, raw: string, personas: Persona[]): Result {
  const text = raw.trim();
  if (!text) return keep(state, `${COPY.noEscuche} ${state.question}`);
  const inSede = personas.filter((person) => person.sede === state.sede);

  switch (state.phase) {
    case "ask_sede": {
      const sede = parseSede(text);
      if (!sede) return keep(state, COPY.sedeNo);
      const question = COPY.preguntarNombre(sedeLabel(sede));
      return move(state, { phase: "ask_name", sede, question, placeholder: COPY.phNombre, suggestion: null }, question);
    }
    case "ask_name": {
      const pendingName = tidyName(text);
      const matches = matchPersonas(text, inSede.filter((person) => person.nombre));
      if (matches.length >= 1) {
        const only = matches.length === 1 ? matches[0].person : null;
        const question = only
          ? COPY.confirmar(only.nombre ?? pendingName, only.area)
          : COPY.confirmarVarios;
        return move(
          state,
          {
            phase: "confirm_match",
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
      return move(state, { phase: "ask_area", pendingName, question, placeholder: COPY.phDepartamento, suggestion: "areas" }, question);
    }
    case "confirm_match": {
      if (isNo(text) || isExact(text, ["ninguno", "ninguna"])) {
        const question = COPY.noSos(state.pendingName);
        return move(state, { phase: "ask_area", candidates: [], question, placeholder: COPY.phDepartamento, suggestion: "areas" }, question);
      }
      const asNumber = Number(norm(text));
      if (Number.isInteger(asNumber) && asNumber >= 1 && asNumber <= state.candidates.length) {
        return openInterview(state, state.candidates[asNumber - 1], personas, [], foundIntro(state.candidates[asNumber - 1]));
      }
      if (state.candidates.length === 1 && isYes(text)) {
        return openInterview(state, state.candidates[0], personas, [], foundIntro(state.candidates[0]));
      }
      const again = matchPersonas(text, state.candidates);
      if (again.length === 1) return openInterview(state, again[0].person, personas, [], foundIntro(again[0].person));
      return keep(state, `${COPY.opcionNo} ${state.question}`);
    }
    case "ask_area": {
      const area = canonicalArea(text, areasOf(personas, state.sede!));
      const question = COPY.preguntarCargo;
      return move(
        state,
        { phase: "ask_cargo", draft: { ...state.draft, area }, question, placeholder: COPY.phCargo, suggestion: null },
        question,
      );
    }
    case "ask_cargo":
      return register({ ...state, draft: { ...state.draft, cargo: tidyName(text) } }, personas, "no sé");
    case "ask_task_name": {
      if (isExact(text, TASK_DONE)) {
        const owned = state.tasks.filter((task) => task.alcance === state.scope);
        if (state.scope === "propia" && owned.length === 0) {
          const question = COPY.cerrarVacio;
          return move(state, { phase: "confirm_empty", question, placeholder: COPY.phConfirmo, suggestion: "yesno" }, question);
        }
        return afterScope(state, state.tasks);
      }
      const yes = leadingYes(text);
      if (yes && !yes.rest) return keep(state, `${COPY.decimeNombre} ${state.question}`);
      return acceptTask(state, yes?.rest || text);
    }
    case "confirm_empty": {
      const n = norm(text);
      if (n === "confirmo" || n === "si confirmo" || isYes(text)) return afterScope(state, state.tasks);
      if (n === "quiero registrar una tarea" || n === "quiero anotar una" || n === "no") {
        const question = COPY.comoSeLlama;
        return move(state, { phase: "ask_task_name", question, placeholder: COPY.phTarea, suggestion: "done" }, question);
      }
      return acceptTask(state, text);
    }
    case "ask_step": {
      if (isExact(text, STEP_DONE)) {
        if (state.draft.steps.length === 0 && !state.stepNudged) {
          const question = COPY.unPaso(state.draft.taskName);
          return move(state, { stepNudged: true, question, suggestion: "step" }, question);
        }
        const question = COPY.queHerramienta(state.draft.taskName);
        return move(state, { phase: "ask_tool", question, placeholder: COPY.phHerramienta, suggestion: "tool" }, question);
      }
      const steps = [...state.draft.steps, ...splitSteps(text)].slice(0, 12);
      if (steps.length >= 12) {
        const question = COPY.pasosAlcanzan(state.draft.taskName);
        return move(
          state,
          { phase: "ask_tool", draft: { ...state.draft, steps }, question, placeholder: COPY.phHerramienta, suggestion: "tool" },
          question,
        );
      }
      const question = COPY.siguientePaso;
      return move(
        state,
        { draft: { ...state.draft, steps }, stepNudged: false, question, placeholder: COPY.phPaso, suggestion: "step" },
        question,
      );
    }
    case "ask_tool": {
      const skip = isExact(text, NO_TOOL);
      const steps = skip ? state.draft.steps : [...state.draft.steps, COPY.pasoHerramienta(text.replace(/\s+/g, " ").trim())].slice(0, 12);
      const question = COPY.cuantoTiempo(state.draft.taskName);
      return move(
        state,
        { phase: "ask_duration", draft: { ...state.draft, steps }, question, placeholder: COPY.phTiempo, suggestion: null },
        question,
      );
    }
    case "ask_duration": {
      const question = COPY.cadaCuanto(state.draft.taskName);
      return move(
        state,
        {
          phase: "ask_frequency",
          draft: { ...state.draft, duracion: text },
          question,
          placeholder: COPY.phFrecuencia,
          suggestion: "frequency",
        },
        question,
      );
    }
    case "ask_frequency": {
      const question = COPY.comoSentis(state.draft.taskName);
      return move(
        state,
        {
          phase: "ask_feeling",
          draft: { ...state.draft, periodicidad: text },
          question,
          placeholder: COPY.phSentir,
          suggestion: "feeling",
        },
        question,
      );
    }
    case "ask_feeling": {
      if (!state.persona || !state.sede || !state.sessionId) return keep(state, COPY.sesionPerdida);
      const task: Tarea = {
        id: state.draft.taskId ?? crypto.randomUUID(),
        sesionId: state.sessionId,
        sede: state.sede,
        personaId: state.persona.id,
        nombre: state.draft.taskName,
        pasos: state.draft.steps,
        duracion: state.draft.duracion,
        periodicidad: state.draft.periodicidad,
        sentimiento: text,
        alcance: state.scope,
        orden: state.tasks.filter((item) => item.alcance === state.scope).length + 1,
        creadoEn: new Date().toISOString(),
      };
      const tasks = [...state.tasks, task];
      const question = state.scope === "equipo" ? COPY.otraDelEquipo : COPY.otraTarea;
      return move(
        state,
        {
          phase: "ask_more",
          tasks,
          stepNudged: false,
          draft: clearTask(state.draft),
          question,
          placeholder: COPY.phOtra,
          suggestion: "more",
        },
        question,
        [{ type: "saveTask", task }],
      );
    }
    case "ask_more": {
      if (isExact(text, MORE_DONE)) return afterScope(state, state.tasks);
      const yes = leadingYes(text);
      if (yes) {
        if (!yes.rest) {
          const question = COPY.comoSeLlama;
          return move(state, { phase: "ask_task_name", question, placeholder: COPY.phTarea, suggestion: "done" }, question);
        }
        if (isExact(yes.rest, MORE_DONE)) return afterScope(state, state.tasks);
        return acceptTask(state, yes.rest);
      }
      return acceptTask(state, text);
    }
    case "done":
      return keep(state, COPY.yaGuardada);
    default:
      return keep(state, state.question);
  }
}
