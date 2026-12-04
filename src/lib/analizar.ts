import { cleanPhrase, extractCargo, extractTasks, isExact, isNo, isYes, norm, splitSteps, withoutFillers } from "./text";

export const INTENCIONES = [
  "responde",
  "termina_tarea",
  "otra_tarea",
  "no_tiene_mas",
  "corrige",
  "no_sabe",
  "pregunta_al_robot",
  "fuera_de_tema",
  "ambigua",
  "varias_tareas",
  "rechaza",
] as const;

export type Intencion = (typeof INTENCIONES)[number];

export type TareaDetectada = {
  nombre: string;
  pasos: string[];
  herramientas: string[];
  verificacion: string;
  duracion: string;
  periodicidad: string;
  sentimiento: string;
  comentario: string;
};

export type Analisis = {
  intencion: Intencion;
  tareas_detectadas: TareaDetectada[];
  dato_actual: string;
  completo: boolean;
  siguiente_accion: string;
};

export type AnalizarInput = {
  texto: string;
  rol?: string | null;
  fase?: string;
  slot?: string;
  tareaActual?: string;
  historial?: Array<{ rol: string; texto: string }>;
  sede?: string | null;
  tareasYa?: string[];
};

const PERIODICOS = ["diaria", "semanal", "quincenal", "mensual", "eventual", "otra"] as const;

const FIN = [
  "ya",
  "listo",
  "eso es todo",
  "es todo",
  "solo eso",
  "nada mas",
  "no hay mas",
  "hasta ahi",
  "ahi termina",
  "ahi termino",
  "ya termine",
  "termine",
  "fin",
  "no mas",
  "ya no",
  "ya esta",
  "con eso",
  "eso seria todo",
  "nada",
  "nada que agregar",
];

function vacia(): TareaDetectada {
  return {
    nombre: "",
    pasos: [],
    herramientas: [],
    verificacion: "",
    duracion: "",
    periodicidad: "",
    sentimiento: "",
    comentario: "",
  };
}

export function analisisVacio(intencion: Intencion, dato = ""): Analisis {
  return { intencion, tareas_detectadas: [], dato_actual: dato, completo: false, siguiente_accion: "" };
}

function periodicidadDe(value: string): string {
  const plain = norm(value);
  if (plain.includes("quincen")) return "quincenal";
  if (plain.includes("diari") || plain.includes("todos los dias") || plain.includes("cada dia")) return "diaria";
  if (plain.includes("seman") || plain.includes("lunes") || plain.includes("cada semana")) return "semanal";
  if (plain.includes("mensual") || plain.includes("cada mes") || plain.includes("al mes")) return "mensual";
  if (plain.includes("eventual") || plain.includes("a veces") || plain.includes("cuando sale")) return "eventual";
  const hit = PERIODICOS.find((item) => plain === item);
  return hit ?? "";
}

const FIN_DENTRO = ["eso es todo", "solo eso", "nada mas", "no hay mas", "hasta ahi", "ahi termina", "ahi termino", "ya termine", "eso seria todo", "nada que agregar"];

function esFin(value: string): boolean {
  const plain = norm(withoutFillers(value));
  if (isExact(value, FIN) || isExact(plain, FIN)) return true;
  return FIN_DENTRO.some((phrase) => plain.includes(phrase));
}

function esParar(value: string): boolean {
  const plain = norm(value);
  return (
    plain.includes("quiero parar") ||
    plain.includes("paremos") ||
    plain.includes("hasta aqui") ||
    plain.includes("lo dejamos") ||
    plain.includes("guarda lo") ||
    plain.includes("guardemos") ||
    plain.includes("despues sigo")
  );
}

function esPreguntaRobot(value: string): boolean {
  const plain = norm(value);
  return (
    plain.includes("quien sos") ||
    plain.includes("que sos") ||
    plain.includes("para que es") ||
    plain.includes("para que sirve") ||
    plain.includes("por que preguntas") ||
    plain.includes("que haces") ||
    plain.includes("como funciona") ||
    plain.startsWith("que es esto")
  );
}

function esVago(value: string): boolean {
  const plain = norm(value);
  return plain === "de todo" || plain.includes("hago de todo") || plain.includes("un poco de todo") || plain === "todo";
}

function esFuera(value: string): boolean {
  const plain = norm(value);
  return /\b(clima|futbol|pelicula|almuerzo|novia|novio|partido)\b/.test(plain) && !/\b(tarea|trabajo|cliente|reporte|sistema)\b/.test(plain);
}

function esCorrige(value: string): boolean {
  const plain = norm(value);
  return plain.startsWith("corrijo") || plain.startsWith("quise decir") || plain.startsWith("en realidad") || plain.startsWith("no era") || plain.startsWith("me equivoque");
}

function esNoSabe(value: string): boolean {
  const plain = norm(withoutFillers(value));
  return isExact(plain, ["no se", "no se decirte", "ni idea", "no recuerdo", "no me acuerdo", "no estoy seguro", "no estoy segura"]);
}

export function analizarLocal(input: AnalizarInput): Analisis {
  const texto = input.texto.trim();
  const slot = input.slot ?? "";
  if (!texto) return analisisVacio("ambigua");
  if (esPreguntaRobot(texto)) return analisisVacio("pregunta_al_robot", cleanPhrase(texto));
  if (esParar(texto)) return analisisVacio("rechaza", cleanPhrase(texto));
  if (esNoSabe(texto)) return analisisVacio("no_sabe");
  if (esCorrige(texto)) return analisisVacio("corrige", cleanPhrase(texto.replace(/^(corrijo|quise decir|en realidad|no era|me equivoqué)[:,]?\s*/i, "")));
  if (esVago(texto) && (slot === "tarea" || slot === "como" || slot === "")) {
    return { ...analisisVacio("ambigua", cleanPhrase(texto)), siguiente_accion: "vago" };
  }
  if (esFuera(texto)) return analisisVacio("fuera_de_tema", cleanPhrase(texto));

  const fin = esFin(texto);
  const pasos = splitSteps(texto).filter((paso) => norm(paso).length > 1 && !isExact(paso, FIN));
  const tareas = extractTasks(texto).filter((nombre) => !isExact(nombre, FIN));

  if ((slot === "otra" || slot === "cierre" || slot === "elegir" || slot === "vacio") && (isNo(texto) || fin)) {
    return analisisVacio("no_tiene_mas");
  }
  if ((slot === "como" || slot === "sigue") && fin) {
    const tarea = vacia();
    tarea.pasos = pasos;
    return { intencion: "termina_tarea", tareas_detectadas: pasos.length ? [tarea] : [], dato_actual: "", completo: true, siguiente_accion: "cerrar_pasos" };
  }
  if ((slot === "tarea" || slot === "otra") && tareas.length > 1) {
    return {
      intencion: "varias_tareas",
      tareas_detectadas: tareas.map((nombre) => ({ ...vacia(), nombre })),
      dato_actual: tareas[0],
      completo: false,
      siguiente_accion: "recorrer",
    };
  }
  if (texto.length < 2 || norm(texto) === "mmm" || norm(texto) === "este" || norm(texto) === "ehm") {
    return analisisVacio("ambigua", cleanPhrase(texto));
  }

  const tarea = vacia();
  if (slot === "tarea" || slot === "confirmar_nombre") tarea.nombre = extractCargo(texto) || cleanPhrase(texto);
  if (slot === "como" || slot === "sigue") tarea.pasos = pasos.length ? pasos : [cleanPhrase(texto)].filter(Boolean);
  if (slot === "verificacion") tarea.verificacion = cleanPhrase(texto);
  if (slot === "herramientas") tarea.herramientas = [cleanPhrase(texto)].filter(Boolean);
  if (slot === "duracion") tarea.duracion = cleanPhrase(texto);
  if (slot === "periodicidad") tarea.periodicidad = periodicidadDe(texto) || cleanPhrase(texto);
  if (slot === "sentimiento") tarea.sentimiento = cleanPhrase(texto);
  const dato =
    slot === "periodicidad"
      ? tarea.periodicidad
      : slot === "tarea" || slot === "confirmar_nombre"
        ? tarea.nombre
        : cleanPhrase(texto);
  if (isYes(texto) && (slot === "confirmar_nombre" || slot === "elegir" || slot === "roster")) {
    return analisisVacio("responde", "si");
  }
  return {
    intencion: "responde",
    tareas_detectadas: [tarea],
    dato_actual: dato,
    completo: false,
    siguiente_accion: "",
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function textoDe(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function validarAnalisis(value: unknown): Analisis | null {
  const row = asRecord(value);
  if (!row) return null;
  const intencion = textoDe(row.intencion) as Intencion;
  if (!INTENCIONES.includes(intencion)) return null;
  const crudas = Array.isArray(row.tareas_detectadas) ? row.tareas_detectadas : [];
  const tareas_detectadas: TareaDetectada[] = crudas.slice(0, 8).map((item) => {
    const tarea = asRecord(item) ?? {};
    const herramientas = Array.isArray(tarea.herramientas) ? tarea.herramientas.map(textoDe).filter(Boolean) : [];
    const pasos = Array.isArray(tarea.pasos) ? tarea.pasos.map(textoDe).filter(Boolean) : [];
    const periodicidad = textoDe(tarea.periodicidad).toLowerCase();
    return {
      nombre: textoDe(tarea.nombre),
      pasos,
      herramientas,
      verificacion: textoDe(tarea.verificacion),
      duracion: textoDe(tarea.duracion),
      periodicidad: PERIODICOS.includes(periodicidad as (typeof PERIODICOS)[number]) ? periodicidad : periodicidadDe(periodicidad),
      sentimiento: textoDe(tarea.sentimiento),
      comentario: textoDe(tarea.comentario),
    };
  });
  return {
    intencion,
    tareas_detectadas,
    dato_actual: textoDe(row.dato_actual),
    completo: row.completo === true,
    siguiente_accion: textoDe(row.siguiente_accion),
  };
}

export async function analizarTurno(input: AnalizarInput): Promise<Analisis> {
  const local = () => analizarLocal(input);
  if (typeof fetch === "undefined") return local();
  try {
    const response = await fetch("/api/analizar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rol: input.rol ?? "",
        fase: input.fase ?? "",
        slot: input.slot ?? "",
        tareaActual: input.tareaActual ?? "",
        historial: (input.historial ?? []).slice(-6),
        texto: input.texto,
        sede: input.sede ?? "",
        tareasYa: input.tareasYa ?? [],
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return local();
    const parsed = validarAnalisis(await response.json());
    return parsed ?? local();
  } catch {
    return local();
  }
}
