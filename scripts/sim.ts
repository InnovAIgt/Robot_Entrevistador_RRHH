import { readFileSync } from "node:fs";
import { COPY } from "../src/copy/ian";
import { begin, abrirEntrevista, etiquetaPerfil, perfilDe, pideCodigo, respond, type EngineState } from "../src/lib/interview";
import { guionDeVoz } from "../src/lib/guionVoz";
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
    let result = respond(state, line, personas);
    if (result.state.phase === "ask_codigo") {
      if (!result.state.persona || !pideCodigo(result.state.persona)) throw new Error(`${label} pidió código sin correo`);
      result = abrirEntrevista(result.state, personas);
    }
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
  if (state.phase !== "done") throw new Error(`${label} no cerró. Fase ${state.phase} slot ${state.slot}`);
  return state;
}

function hastaSi(nombre: string) {
  let state = begin();
  state = respond(state, "El Salvador", personas).state;
  state = respond(state, nombre, personas).state;
  return respond(state, "Sí", personas);
}

const pasoLuis = hastaSi("Luis Hernán Farela Rosa");
if (pasoLuis.state.phase !== "ask_codigo") throw new Error("Luis debe pedir el código");
if (/\d/.test(pasoLuis.robotText)) throw new Error("el texto del código no puede llevar cifras");

const pasoTanya = hastaSi("Tanya");
if (pasoTanya.state.phase === "ask_codigo") throw new Error("Tanya no tiene correo");

for (const nombre of ["Carlos Alberto Valle", "Edwin Alexander Flores Escobar", "Krissia Yamileth Godoy Jovel"]) {
  const paso = hastaSi(nombre);
  if (paso.state.phase === "ask_codigo") throw new Error(`${nombre} no pasa por el código`);
}

const guion = guionDeVoz(personas).guion;
if (!guion.includes("pedir_codigo") || !guion.includes("verificar_codigo")) throw new Error("el guion perdió el código");
if (!guion.includes("Te envié el código de dos cifras a ")) throw new Error("el guion no avisa el correo");
if (guion.includes("@")) throw new Error("el guion no debe llevar correos");
if (COPY.codigoEnviado("dcmonge@red.com.sv") !== "Te envié el código de dos cifras a dcmonge@red.com.sv. Revisalo y decímelo.") {
  throw new Error("el aviso del código cambió");
}

const tanya = run(
  [
    "El Salvador",
    "Tanya",
    "Sí",
    "Cuadrar bancos",
    "Sí",
    "Bajar el estado. Comparar partidas",
    "Reviso que cuadre",
    "El sistema del banco",
    "40 minutos",
    "Diaria",
    "Me estresa",
    "no",
    "nada",
  ],
  "Tanya",
);
const tanyaPersona = personas.find((person) => person.nombre === "Tanya Verónica Castillo Sánchez");
if (!tanyaPersona || perfilDe(tanyaPersona, personas) !== "colaborador") throw new Error("Tanya debía ser colaboradora");
if (tanya.perfil !== "colaborador") throw new Error("El guion de Tanya no fue de colaborador");
const cuadrar = tanya.tasks.find((task) => task.nombre === "Cuadrar bancos");
if (!cuadrar || cuadrar.pasos.length !== 2 || !cuadrar.herramientas.toLowerCase().includes("sistema")) {
  throw new Error("Tanya debía guardar la tarea con dos pasos y la herramienta");
}
if (cuadrar.fuente !== "propia" || cuadrar.perfil !== "Colaborador") throw new Error("Fuente o perfil de Tanya");
if (tanya.isManager) throw new Error("Tanya no tiene gente a cargo");
const cierreTanya =
  "Fue un gusto conocer más sobre tu día, Tanya Verónica Castillo Sánchez. Tu sesión ha sido guardada. Puedes abandonar el sitio. Ten un feliz día.";
if (tanya.question !== cierreTanya) {
  throw new Error(`El cierre no es el texto pedido: ${tanya.question}`);
}
const tanyaPregunta = respond(respond(begin(), "El Salvador", personas).state, "Tanya", personas);
if (!tanyaPregunta.robotText.includes("Tanya Verónica Castillo Sánchez") || !tanyaPregunta.robotText.includes("Auxiliar Contable")) {
  throw new Error(`Un solo nombre debía confirmar nombre y cargo: ${tanyaPregunta.robotText}`);
}
const variosCarlos = respond(respond(begin(), "El Salvador", personas).state, "Carlos", personas);
if (variosCarlos.state.candidates.length < 2) throw new Error("Carlos debía listar a varias personas");
const seguida = respond(tanya, "sigo acá", personas);
if (seguida.robotText !== cierreTanya) {
  throw new Error(`Quien sigue escribiendo no oyó el cierre: ${seguida.robotText}`);
}

const luis = run(
  [
    "El Salvador",
    "Luis Hernán Farela Rosa",
    "Sí",
    "Mis tareas",
    "Revisar la bodega",
    "Sí",
    "Reviso el inventario. Cierro el conteo",
    "Con el conteo físico",
    "Excel",
    "una hora",
    "Semanal",
    "Me motiva",
    "no",
    "Doy seguimiento en reuniones",
    "nada más",
    "nada",
  ],
  "Luis",
);
const luisPersona = personas.find((person) => person.nombre === "Luis Hernán Farela Rosa");
if (!luisPersona || perfilDe(luisPersona, personas) !== "jefe_area" || luis.perfil !== "jefe_area") {
  throw new Error("Luis debía ser jefe de área");
}
if (!luis.isManager || !luis.reportText.includes("Carlos Eduardo")) throw new Error("Luis debía mencionar a su equipo");
if (!luis.tasks.some((task) => task.nombre === "Revisar la bodega")) throw new Error("Luis debía guardar su tarea");

const carlos = run(
  [
    "El Salvador",
    "Carlos Alfredo Ábrego Cea",
    "Sí",
    "Mi equipo",
    "Está bien",
    "Raúl cuida el servicio al cliente",
    "Venden y hacen campañas",
    "Apruebo descuentos",
    "Reunión semanal de ventas",
    "Ventas me preocupa",
    "Reviso los cierres",
    "Los cierres de mes",
    "Cuadrar la semana",
    "Sí",
    "Reviso el tablero",
    "listo",
    "Con el cierre",
    "Excel",
    "una hora",
    "Semanal",
    "Me motiva",
    "ya terminé",
    "no",
    "nada",
  ],
  "Carlos",
);
if (carlos.perfil !== "gerente") throw new Error(`Carlos debía ser gerente y fue ${carlos.perfil}`);
if (!carlos.tasks.some((task) => task.fuente.startsWith("reportada por jefe"))) {
  throw new Error("Carlos debía dejar tareas reportadas del equipo");
}

const juan = run(
  [
    "Guatemala",
    "Juan Carlos Jiménez Prieto",
    "Sí",
    "Mis tareas",
    "Revisar resultados",
    "Sí",
    "Pedir el reporte",
    "listo",
    "Reviso el reporte",
    "El correo",
    "Una hora",
    "Diaria",
    "Me motiva",
    "no",
    "Doy seguimiento a las áreas",
    "nada más",
    "nada",
  ],
  "Juan Carlos",
);
if (juan.perfil !== "director" || !juan.reportText.includes("Eduardo")) {
  throw new Error("Juan Carlos debía ser director y mencionar a Eduardo");
}
const nueva = run(
  [
    "El Salvador",
    "Daniela Monge",
    "Operaciones",
    "Auxiliar de operaciones",
    "no sé",
    "no",
    "Archivar papeles",
    "Sí",
    "Los guardo",
    "listo",
    "Reviso el folder",
    "ninguna",
    "10 minutos",
    "Eventual",
    "Me gusta",
    "no",
    "nada",
  ],
  "Sin organigrama",
);
if (nueva.perfil !== "colaborador" || nueva.persona?.origen !== "entrevista") {
  throw new Error("Quien no está en el organigrama debía anotarse como colaborador");
}
if (nueva.tasks[0]?.herramientas) throw new Error("Ninguna herramienta debía quedar vacía");
const liderOperaciones = personas.find((person) => person.nombre === "Luis Hernán Farela Rosa");
if (!nueva.persona?.managerId || nueva.persona.managerId !== liderOperaciones?.id || nueva.persona.area !== "Operaciones") {
  throw new Error("Daniela debía quedar dentro de Operaciones, no suelta");
}

console.log("\nPerfiles de ejemplo:", {
  tanya: etiquetaPerfil(tanya.perfil),
  luis: etiquetaPerfil(luis.perfil),
  carlos: etiquetaPerfil(carlos.perfil),
  juan: etiquetaPerfil(juan.perfil),
});
console.log("\nSimulación OK");
