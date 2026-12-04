const INTENCIONES = [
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
];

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

const PROMPT = `Sos el analizador de una entrevista de tareas de RRHH. Devolvé solo JSON con esta forma:
{"intencion":"responde|termina_tarea|otra_tarea|no_tiene_mas|corrige|no_sabe|pregunta_al_robot|fuera_de_tema|ambigua|varias_tareas|rechaza","tareas_detectadas":[{"nombre":"","pasos":[],"herramientas":[],"verificacion":"","duracion":"","periodicidad":"diaria|semanal|quincenal|mensual|eventual|otra","sentimiento":"","comentario":""}],"dato_actual":"","completo":false,"siguiente_accion":""}
Reglas: extraé ACCIONES, nunca copies la frase cruda. El nombre de la tarea es un verbo en infinitivo más el objeto, corto. Si nombra varias tareas, partilas. Si dice varios pasos de una, guardalos en orden. Fin de la explicación (ya, eso es todo, solo eso, nada más, hasta ahí, ahí termina, listo) es termina_tarea. Si no se entiende, ambigua. No inventes datos que no dijo.`;

function norm(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function limpio(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function exacto(value, phrases) {
  return phrases.includes(norm(value));
}

function esSi(value) {
  return exacto(value, ["si", "sii", "si soy yo", "correcto", "exacto", "soy yo", "asi es", "claro", "afirmativo", "confirmo"]);
}

function esNo(value) {
  return exacto(value, ["no", "nop", "ninguno", "ninguna", "no soy", "no soy yo", "negativo"]);
}

function partirPasos(value) {
  return String(value)
    .split(/\n+|;\s+|\.\s+|\s+(?=\d+[.)]\s)/)
    .map((part) => limpio(part.replace(/^\d+[.)-]\s*/, "")))
    .filter((part) => part.length > 1 && !exacto(part, FIN));
}

function vacio(intencion, dato = "") {
  return { intencion, tareas_detectadas: [], dato_actual: dato, completo: false, siguiente_accion: "" };
}

function analizarLocal(input) {
  const texto = limpio(input.texto);
  const slot = input.slot || "";
  const plain = norm(texto);
  if (!texto) return vacio("ambigua");
  if (/quien sos|que sos|para que|por que preguntas|que haces|como funciona|que es esto/.test(plain)) return vacio("pregunta_al_robot", texto);
  if (/quiero parar|paremos|hasta aqui|lo dejamos|guarda lo|guardemos|despues sigo/.test(plain)) return vacio("rechaza", texto);
  if (exacto(plain, ["no se", "no se decirte", "ni idea", "no recuerdo", "no me acuerdo", "no estoy seguro", "no estoy segura"])) return vacio("no_sabe");
  if (/^(corrijo|quise decir|en realidad|no era|me equivoque)/.test(plain)) return vacio("corrige", texto);
  if ((plain === "de todo" || plain.includes("hago de todo") || plain.includes("un poco de todo") || plain === "todo") && (slot === "tarea" || slot === "como" || slot === "")) {
    return { ...vacio("ambigua", texto), siguiente_accion: "vago" };
  }
  if (/\b(clima|futbol|pelicula|almuerzo|novia|novio|partido)\b/.test(plain) && !/\b(tarea|trabajo|cliente|reporte|sistema)\b/.test(plain)) {
    return vacio("fuera_de_tema", texto);
  }
  const finDentro = ["eso es todo", "solo eso", "nada mas", "no hay mas", "hasta ahi", "ahi termina", "ahi termino", "ya termine", "eso seria todo", "nada que agregar"];
  const fin = exacto(texto, FIN) || exacto(plain, FIN) || finDentro.some((phrase) => plain.includes(phrase));
  const pasos = partirPasos(texto);
  if ((slot === "otra" || slot === "cierre" || slot === "elegir" || slot === "vacio") && (esNo(texto) || fin)) return vacio("no_tiene_mas");
  if ((slot === "como" || slot === "sigue") && fin) {
    return { intencion: "termina_tarea", tareas_detectadas: pasos.length ? [{ nombre: "", pasos, herramientas: [], verificacion: "", duracion: "", periodicidad: "", sentimiento: "", comentario: "" }] : [], dato_actual: "", completo: true, siguiente_accion: "cerrar_pasos" };
  }
  if (esSi(texto) && (slot === "confirmar_nombre" || slot === "elegir" || slot === "roster")) return vacio("responde", "si");
  const tarea = { nombre: slot === "tarea" ? texto : "", pasos: slot === "como" || slot === "sigue" ? (pasos.length ? pasos : [texto]) : [], herramientas: slot === "herramientas" ? [texto] : [], verificacion: slot === "verificacion" ? texto : "", duracion: slot === "duracion" ? texto : "", periodicidad: "", sentimiento: slot === "sentimiento" ? texto : "", comentario: "" };
  return { intencion: "responde", tareas_detectadas: [tarea], dato_actual: texto, completo: false, siguiente_accion: "" };
}

function validar(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (!INTENCIONES.includes(value.intencion)) return null;
  const crudas = Array.isArray(value.tareas_detectadas) ? value.tareas_detectadas.slice(0, 8) : [];
  const tareas_detectadas = crudas.map((item) => {
    const tarea = item && typeof item === "object" ? item : {};
    return {
      nombre: typeof tarea.nombre === "string" ? tarea.nombre.trim() : "",
      pasos: Array.isArray(tarea.pasos) ? tarea.pasos.map((paso) => String(paso).trim()).filter(Boolean) : [],
      herramientas: Array.isArray(tarea.herramientas) ? tarea.herramientas.map((paso) => String(paso).trim()).filter(Boolean) : [],
      verificacion: typeof tarea.verificacion === "string" ? tarea.verificacion.trim() : "",
      duracion: typeof tarea.duracion === "string" ? tarea.duracion.trim() : "",
      periodicidad: typeof tarea.periodicidad === "string" ? tarea.periodicidad.trim().toLowerCase() : "",
      sentimiento: typeof tarea.sentimiento === "string" ? tarea.sentimiento.trim() : "",
      comentario: typeof tarea.comentario === "string" ? tarea.comentario.trim() : "",
    };
  });
  return {
    intencion: value.intencion,
    tareas_detectadas,
    dato_actual: typeof value.dato_actual === "string" ? value.dato_actual.trim() : "",
    completo: value.completo === true,
    siguiente_accion: typeof value.siguiente_accion === "string" ? value.siguiente_accion.trim() : "",
  };
}

function baseDe(provider) {
  return provider === "xai" ? "https://api.x.ai/v1" : "https://api.groq.com/openai/v1";
}

function llaveDe(provider) {
  if (provider === "xai") return process.env.XAI_API_KEY || "";
  return process.env.GROQ_API_KEY || "";
}

async function completar(provider, model, prompt, jsonMode) {
  const key = llaveDe(provider);
  if (!key) throw new Error("sin-llave");
  const body = {
    model,
    temperature: 0,
    messages: [
      { role: "system", content: PROMPT },
      { role: "user", content: prompt },
    ],
  };
  if (jsonMode) body.response_format = { type: "json_object" };
  const response = await fetch(`${baseDe(provider)}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 429) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    const retry = await fetch(`${baseDe(provider)}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    if (!retry.ok) throw new Error(`estado-${retry.status}`);
    const data = await retry.json();
    return data.choices?.[0]?.message?.content ?? "";
  }
  if (!response.ok) throw new Error(`estado-${response.status}`);
  const data = await response.json();
  return data.choices?.[0]?.message?.content ?? "";
}

function leerJson(texto) {
  const limpioTexto = String(texto || "").trim().replace(/^```json\s*|```$/g, "");
  try {
    return JSON.parse(limpioTexto);
  } catch {
    const inicio = limpioTexto.indexOf("{");
    const fin = limpioTexto.lastIndexOf("}");
    if (inicio >= 0 && fin > inicio) return JSON.parse(limpioTexto.slice(inicio, fin + 1));
    return null;
  }
}

async function pedir(provider, model, prompt) {
  try {
    return validar(leerJson(await completar(provider, model, prompt, true)));
  } catch {
    try {
      return validar(leerJson(await completar(provider, model, prompt, false)));
    } catch {
      return null;
    }
  }
}

async function cuerpo(req) {
  if (req && req.body && typeof req.body === "object") return req.body;
  if (req && typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  if (req && typeof req.json === "function") {
    try {
      return await req.json();
    } catch {
      return {};
    }
  }
  return {};
}

function enviar(res, code, body) {
  if (res && typeof res.status === "function") {
    res.status(code).json(body);
    return;
  }
  return new Response(JSON.stringify(body), { status: code, headers: { "content-type": "application/json" } });
}

export default async function handler(req, res) {
  try {
    if (req && req.method && req.method !== "POST") return enviar(res, 405, { error: "method" });
    const body = await cuerpo(req);
    const input = {
      texto: String(body.texto ?? ""),
      rol: body.rol || "",
      fase: body.fase || "",
      slot: body.slot || "",
      tareaActual: body.tareaActual || "",
      historial: Array.isArray(body.historial) ? body.historial.slice(-6) : [],
      sede: body.sede || "",
      tareasYa: Array.isArray(body.tareasYa) ? body.tareasYa : [],
    };
    const proveedor = String(process.env.LLM_PROVIDER || "groq").toLowerCase();
    const modelo = process.env.LLM_MODEL || "openai/gpt-oss-120b";
    const respaldo = String(process.env.LLM_FALLBACK_PROVIDER || "").toLowerCase();
    const prompt = JSON.stringify({
      rol: input.rol,
      fase: input.fase,
      slot: input.slot,
      tareaActual: input.tareaActual,
      sede: input.sede,
      tareasYa: input.tareasYa,
      historial: input.historial,
      texto: input.texto,
    });
    const primero = await pedir(proveedor, modelo, prompt);
    if (primero) return enviar(res, 200, primero);
    if (respaldo && respaldo !== proveedor) {
      const segundo = await pedir(respaldo, process.env.LLM_FALLBACK_MODEL || modelo, prompt);
      if (segundo) return enviar(res, 200, segundo);
    }
    return enviar(res, 200, analizarLocal(input));
  } catch (error) {
    console.error("analizar", error instanceof Error ? error.message : "fallo");
    return enviar(res, 200, vacio("responde"));
  }
}
