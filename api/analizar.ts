import { analizarLocal, validarAnalisis, type AnalizarInput } from "../src/lib/analizar";

declare const process: { env: Record<string, string | undefined> };

type Req = { method?: string; body?: unknown };
type Res = { status: (code: number) => Res; json: (body: unknown) => void };

const PROMPT = `Sos el analizador de una entrevista de tareas de RRHH. Devolvé solo JSON con esta forma:
{"intencion":"responde|termina_tarea|otra_tarea|no_tiene_mas|corrige|no_sabe|pregunta_al_robot|fuera_de_tema|ambigua|varias_tareas|rechaza","tareas_detectadas":[{"nombre":"","pasos":[],"herramientas":[],"verificacion":"","duracion":"","periodicidad":"diaria|semanal|quincenal|mensual|eventual|otra","sentimiento":"","comentario":""}],"dato_actual":"","completo":false,"siguiente_accion":""}
Reglas: extraé ACCIONES, nunca copies la frase cruda. El nombre de la tarea es un verbo en infinitivo más el objeto, corto. Si nombra varias tareas, partilas. Si dice varios pasos de una, guardalos en orden. Fin de la explicación (ya, eso es todo, solo eso, nada más, hasta ahí, ahí termina, listo) es termina_tarea. Si no se entiende, ambigua. No inventes datos que no dijo.`;

function baseDe(provider: string): string {
  if (provider === "xai") return "https://api.x.ai/v1";
  return "https://api.groq.com/openai/v1";
}

function llaveDe(provider: string): string {
  if (provider === "xai") return process.env.XAI_API_KEY ?? "";
  return process.env.GROQ_API_KEY ?? "";
}

async function completar(provider: string, model: string, prompt: string, jsonMode: boolean): Promise<string> {
  const key = llaveDe(provider);
  if (!key) throw new Error("sin-llave");
  const body: Record<string, unknown> = {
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
    const data = (await retry.json()) as { choices?: Array<{ message?: { content?: string } }> };
    return data.choices?.[0]?.message?.content ?? "";
  }
  if (!response.ok) throw new Error(`estado-${response.status}`);
  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return data.choices?.[0]?.message?.content ?? "";
}

function leerJson(texto: string): unknown {
  const limpio = texto.trim().replace(/^```json\s*|```$/g, "");
  try {
    return JSON.parse(limpio);
  } catch {
    const inicio = limpio.indexOf("{");
    const fin = limpio.lastIndexOf("}");
    if (inicio >= 0 && fin > inicio) return JSON.parse(limpio.slice(inicio, fin + 1));
    return null;
  }
}

async function pedir(provider: string, model: string, prompt: string) {
  try {
    return validarAnalisis(leerJson(await completar(provider, model, prompt, true)));
  } catch {
    try {
      return validarAnalisis(leerJson(await completar(provider, model, prompt, false)));
    } catch {
      return null;
    }
  }
}

function responder(res: Res | undefined, code: number, body: unknown) {
  if (res && typeof res.status === "function") {
    res.status(code).json(body);
    return;
  }
  return new Response(JSON.stringify(body), { status: code, headers: { "content-type": "application/json" } });
}

export default async function handler(req: Req, res?: Res) {
  try {
    return await atender(req, res);
  } catch {
    return responder(res, 200, analizarLocal({ texto: "" }));
  }
}

async function atender(req: Req, res?: Res) {
  if (req.method && req.method !== "POST") {
    return responder(res, 405, { error: "method" });
  }
  const body = (req.body ?? {}) as AnalizarInput;
  const input: AnalizarInput = {
    texto: String(body.texto ?? ""),
    rol: body.rol ?? "",
    fase: body.fase ?? "",
    slot: body.slot ?? "",
    tareaActual: body.tareaActual ?? "",
    historial: Array.isArray(body.historial) ? body.historial.slice(-6) : [],
    sede: body.sede ?? "",
    tareasYa: Array.isArray(body.tareasYa) ? body.tareasYa : [],
  };
  const proveedor = (process.env.LLM_PROVIDER || "groq").toLowerCase();
  const modelo = process.env.LLM_MODEL || "openai/gpt-oss-120b";
  const respaldo = (process.env.LLM_FALLBACK_PROVIDER || "").toLowerCase();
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
  if (primero) return responder(res, 200, primero);
  if (respaldo && respaldo !== proveedor) {
    const modeloRespaldo = process.env.LLM_FALLBACK_MODEL || modelo;
    const segundo = await pedir(respaldo, modeloRespaldo, prompt);
    if (segundo) return responder(res, 200, segundo);
  }
  return responder(res, 200, analizarLocal(input));
}
