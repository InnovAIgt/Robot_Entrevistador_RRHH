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
  | "ask_manager"
  | "ask_task_name"
  | "confirm_empty"
  | "ask_step"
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
  | "managers"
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
  const question =
    "Hola. Soy el robot de Recursos Humanos de RED Intelfon. Vamos a conversar sobre tu trabajo, con calma y a tu ritmo. Podés escribir o usar el micrófono. ¿En qué sede trabajás: El Salvador o Guatemala?";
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
    placeholder: "El Salvador o Guatemala",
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
  let hello = intro;
  if (isManager) {
    hello += ` Tenés ${team.length} ${team.length === 1 ? "persona" : "personas"} a tu cargo: ${reportText}. Te pregunto primero por tu propio día y, al final, por el trabajo de tu equipo.`;
  } else if (!intro.includes("paso a paso") && !intro.includes("Quiero entender")) {
    hello += " Quiero entender qué hacés, paso a paso.";
  }
  const question = `${hello} ¿Cuál es una tarea que hacés en el día o en la semana? Decime el nombre, como la llamarías vos.`;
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
      placeholder: "Nombre de la tarea",
      suggestion: "done",
    },
    question,
    effects,
  );
}

function foundIntro(persona: Persona): string {
  const nombre = persona.nombre ?? "colega";
  return `Qué gusto, ${nombre}. En RED Intelfon ${sedeLabel(persona.sede)} aparecés en ${persona.area}, como ${persona.cargo}.`;
}

function closeInterview(state: EngineState, tasks: Tarea[]): Result {
  const count = tasks.length;
  const nombre = state.persona?.nombre ?? "colega";
  const question = `Gracias, ${nombre}. Guardé tu entrevista con ${count} ${count === 1 ? "tarea" : "tareas"}. Recursos Humanos ya puede ver el resumen en el panel. Que te vaya muy bien.`;
  const effects: Effect[] = state.sessionId ? [{ type: "completeSession", sessionId: state.sessionId }] : [];
  return move(state, { phase: "done", tasks, question, placeholder: "", suggestion: null }, question, effects);
}

function afterScope(state: EngineState, tasks: Tarea[]): Result {
  if (state.scope === "propia" && state.isManager) {
    const question = `Con lo tuyo ya cerramos. Ahora, de tu equipo: ${state.reportText}. ¿Qué tarea del equipo querés dejar registrada? Si no hay nada más, decí «ya terminé».`;
    return move(
      state,
      {
        phase: "ask_task_name",
        scope: "equipo",
        tasks,
        stepNudged: false,
        draft: clearTask(state.draft),
        question,
        placeholder: "Tarea del equipo, o «ya terminé»",
        suggestion: "done",
      },
      question,
    );
  }
  return closeInterview(state, tasks);
}

function acceptTask(state: EngineState, name: string): Result {
  const taskName = name.replace(/\s+/g, " ").trim();
  if (taskName.length < 2) return keep(state, `Decime el nombre de la tarea, aunque sea corto. ${state.question}`);
  const question = `Vamos a partir «${taskName}» en pasos. ¿Cuál es el primer paso?`;
  return move(
    state,
    {
      phase: "ask_step",
      stepNudged: false,
      draft: { ...state.draft, taskId: crypto.randomUUID(), taskName, steps: [], duracion: "", periodicidad: "" },
      question,
      placeholder: "El primer paso",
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
  const managerPhrase = manager.id
    ? ` Reportás a ${manager.texto}.`
    : manager.texto
      ? ` Anoté que reportás a ${manager.texto}.`
      : "";
  const intro = `Listo, ${persona.nombre}. Ya quedaste en el mapa de ${sedeLabel(sede)}, en ${persona.area}, como ${persona.cargo}.${managerPhrase}`;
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
  if (!text) return keep(state, `No te escuché bien. ${state.question}`);
  const inSede = personas.filter((person) => person.sede === state.sede);

  switch (state.phase) {
    case "ask_sede": {
      const sede = parseSede(text);
      if (!sede) return keep(state, "Decime si trabajás en El Salvador o en Guatemala.");
      const question = `Perfecto, ${sedeLabel(sede)}. ¿Cómo te llamás?`;
      return move(state, { phase: "ask_name", sede, question, placeholder: "Tu nombre y apellido", suggestion: null }, question);
    }
    case "ask_name": {
      const pendingName = tidyName(text);
      const matches = matchPersonas(text, inSede.filter((person) => person.nombre));
      if (matches.length === 1 && matches[0].exact) return openInterview(state, matches[0].person, personas, [], foundIntro(matches[0].person));
      if (matches.length >= 1) {
        const lines = matches.map((item, index) => `${index + 1}. ${item.person.nombre} — ${item.person.cargo}, ${item.person.area}`).join("\n");
        const question =
          matches.length === 1
            ? `Encontré a ${matches[0].person.nombre}, ${matches[0].person.cargo}, en ${matches[0].person.area}. ¿Sos vos? Respondé sí o no.`
            : `Encontré varias coincidencias. Decime el número o el nombre completo. Si no sos ninguna, decí «ninguno».\n${lines}`;
        return move(
          state,
          {
            phase: "confirm_match",
            candidates: matches.map((item) => item.person),
            pendingName,
            question,
            placeholder: matches.length === 1 ? "Sí o no" : "Número o nombre",
            suggestion: matches.length === 1 ? "yesno" : null,
          },
          question,
        );
      }
      const question = `No te encuentro todavía en el organigrama de ${sedeLabel(state.sede!)}, ${pendingName}. Te registro para que aparezcas en el mapa. ¿En qué área trabajás?`;
      return move(state, { phase: "ask_area", pendingName, question, placeholder: "Tu área", suggestion: "areas" }, question);
    }
    case "confirm_match": {
      if (isNo(text) || isExact(text, ["ninguno", "ninguna"])) {
        const question = `Va. Te registro como persona nueva, ${state.pendingName}. ¿En qué área trabajás?`;
        return move(state, { phase: "ask_area", candidates: [], question, placeholder: "Tu área", suggestion: "areas" }, question);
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
      return keep(state, `No logré ubicar esa opción. ${state.question}`);
    }
    case "ask_area": {
      const area = canonicalArea(text, areasOf(personas, state.sede!));
      const question = "Gracias. ¿Cuál es tu cargo?";
      return move(
        state,
        { phase: "ask_cargo", draft: { ...state.draft, area }, question, placeholder: "Tu cargo", suggestion: null },
        question,
      );
    }
    case "ask_cargo": {
      const question = "¿A quién le reportás? Puede ser el nombre o el cargo, por ejemplo «Jefe de Ventas». Si no aplica, decí «no sé».";
      return move(
        state,
        {
          phase: "ask_manager",
          draft: { ...state.draft, cargo: tidyName(text) },
          question,
          placeholder: "Nombre o cargo de tu jefe",
          suggestion: "managers",
        },
        question,
      );
    }
    case "ask_manager":
      return register(state, personas, text);
    case "ask_task_name": {
      if (isExact(text, TASK_DONE)) {
        const owned = state.tasks.filter((task) => task.alcance === state.scope);
        if (state.scope === "propia" && owned.length === 0) {
          const question =
            "Todavía no anoté ninguna tarea. ¿Seguro que querés cerrar sin registrar ninguna? Si es así, decí «confirmo». Si no, contame la primera.";
          return move(state, { phase: "confirm_empty", question, placeholder: "confirmo, o el nombre de la tarea", suggestion: "yesno" }, question);
        }
        return afterScope(state, state.tasks);
      }
      const yes = leadingYes(text);
      if (yes && !yes.rest) return keep(state, `Decime el nombre de la tarea. ${state.question}`);
      return acceptTask(state, yes?.rest || text);
    }
    case "confirm_empty": {
      const n = norm(text);
      if (n === "confirmo" || n === "si confirmo" || isYes(text)) return afterScope(state, state.tasks);
      if (n === "quiero registrar una tarea" || n === "no") {
        const question = "Dale. ¿Cómo se llama la primera tarea?";
        return move(state, { phase: "ask_task_name", question, placeholder: "Nombre de la tarea", suggestion: "done" }, question);
      }
      return acceptTask(state, text);
    }
    case "ask_step": {
      if (isExact(text, STEP_DONE)) {
        if (state.draft.steps.length === 0 && !state.stepNudged) {
          const question = `Aunque sea en una frase: ¿cómo empezás «${state.draft.taskName}»? Si de verdad no tiene pasos, decí «listo» otra vez.`;
          return move(state, { stepNudged: true, question, suggestion: "step" }, question);
        }
        const question = `¿Cuánto tiempo te lleva «${state.draft.taskName}» cada vez que la hacés?`;
        return move(state, { phase: "ask_duration", question, placeholder: "Por ejemplo: 20 minutos o una hora", suggestion: null }, question);
      }
      const steps = [...state.draft.steps, ...splitSteps(text)].slice(0, 12);
      if (steps.length >= 12) {
        const question = `Con esos pasos alcanza. ¿Cuánto tiempo te lleva «${state.draft.taskName}» cada vez que la hacés?`;
        return move(
          state,
          { phase: "ask_duration", draft: { ...state.draft, steps }, question, placeholder: "Por ejemplo: 20 minutos", suggestion: null },
          question,
        );
      }
      const question = "Anoté ese paso. ¿Cuál sigue? Cuando ya no haya más, decí «listo».";
      return move(
        state,
        { draft: { ...state.draft, steps }, stepNudged: false, question, placeholder: "Siguiente paso", suggestion: "step" },
        question,
      );
    }
    case "ask_duration": {
      const question = `¿Cada cuánto hacés «${state.draft.taskName}»?`;
      return move(
        state,
        {
          phase: "ask_frequency",
          draft: { ...state.draft, duracion: text },
          question,
          placeholder: "Todos los días, una vez por semana…",
          suggestion: "frequency",
        },
        question,
      );
    }
    case "ask_frequency": {
      const question = `¿Cómo te sentís haciendo «${state.draft.taskName}»? Podés ser franco.`;
      return move(
        state,
        {
          phase: "ask_feeling",
          draft: { ...state.draft, periodicidad: text },
          question,
          placeholder: "Me gusta, me estresa, es rutinaria…",
          suggestion: "feeling",
        },
        question,
      );
    }
    case "ask_feeling": {
      if (!state.persona || !state.sede || !state.sessionId) return keep(state, "Se perdió la sesión. Volvé a empezar la entrevista.");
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
      const question =
        state.scope === "equipo"
          ? "Quedó registrada. ¿Hay otra tarea del equipo? Si ya está todo, decí «ya terminé»."
          : "Quedó registrada. ¿Hay otra tarea tuya, diaria, semanal o alguna extra? Si ya está todo de tu parte, decí «ya terminé».";
      return move(
        state,
        {
          phase: "ask_more",
          tasks,
          stepNudged: false,
          draft: clearTask(state.draft),
          question,
          placeholder: "Otra tarea, o «ya terminé»",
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
          const question = "Dale. ¿Cómo se llama esa tarea?";
          return move(state, { phase: "ask_task_name", question, placeholder: "Nombre de la tarea", suggestion: "done" }, question);
        }
        if (isExact(yes.rest, MORE_DONE)) return afterScope(state, state.tasks);
        return acceptTask(state, yes.rest);
      }
      return acceptTask(state, text);
    }
    case "done":
      return keep(state, "La entrevista ya quedó guardada. Si querés hacer otra, recargá la página.");
    default:
      return keep(state, state.question);
  }
}
