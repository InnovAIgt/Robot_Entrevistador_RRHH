import { readFileSync } from "node:fs";
import { begin, respond, type EngineState } from "../src/lib/interview";
import type { Persona } from "../src/types";

const seed = JSON.parse(readFileSync(new URL("../src/data/orgSeed.json", import.meta.url), "utf8")) as Array<
  Omit<Persona, "origen">
>;
const personas: Persona[] = seed.map((person) => ({
  ...person,
  reportaATexto: person.reportaATexto ?? null,
  origen: "organigrama",
}));

function run(script: string[], label: string): EngineState {
  let state = begin();
  console.log(`\n== ${label} ==`);
  console.log("ROBOT:", state.question);
  for (const line of script) {
    const result = respond(state, line, personas);
    for (const effect of result.effects) {
      if (effect.type === "upsertPersona") {
        const index = personas.findIndex((person) => person.id === effect.persona.id);
        if (index >= 0) personas[index] = effect.persona;
        else personas.push(effect.persona);
      }
    }
    state = { ...result.state, sessionPersisted: Boolean(result.state.sessionId) };
    console.log("VOS:", line);
    console.log("ROBOT:", result.robotText);
  }
  if (state.phase !== "done") throw new Error(`${label} no cerró. Fase ${state.phase}`);
  return state;
}

const juan = run(
  ["Guatemala", "Juan Carlos Jiménez Prieto", "Sí", "Revisar resultados", "Pedir el reporte", "listo", "El correo", "Una hora", "Diaria", "Me motiva", "ya terminé", "ya terminé"],
  "Juan Carlos",
);
if (!juan.isManager || juan.tasks.length !== 1) throw new Error("Juan Carlos debía ser gerente y dejar 1 tarea");
if (!juan.reportText.includes("Eduardo")) throw new Error("Debía mencionar a Eduardo");

const nueva = run(
  ["El Salvador", "Tanya Verónica Castillo Sánchez", "Sí", "Cuadrar bancos", "Bajar el estado", "Comparar partidas", "listo", "El sistema del banco", "40 minutos", "Diaria", "Me estresa", "ya terminé"],
  "Tanya",
);
const ana = personas.find((person) => person.nombre === "Tanya Verónica Castillo Sánchez");
if (!ana || ana.sede !== "sv" || ana.origen !== "organigrama" || ana.cargo !== "Auxiliar Contable") {
  throw new Error("Tanya debía seguir en su plaza de Auxiliar Contable");
}
if (nueva.tasks[0]?.pasos.length !== 3) throw new Error("Ana debía guardar 2 pasos y la herramienta");
if (!nueva.isManager) {
  const lider = personas.find((person) => person.id === ana.managerId);
  if (lider?.cargo !== "Líder de Operaciones") throw new Error("Ana debía reportar al líder de operaciones");
}

console.log("\nSimulación OK");
