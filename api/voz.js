const AGENTE = "IAn";
const PROMPT_VARIABLE = "{{system_prompt}}";
const HERRAMIENTA_TAREA = "anotar_tarea";
const URL_TAREA = "https://robot-entrevistador-rrhh.vercel.app/api/voz";
const URL_CORREO = "https://robot-entrevistador-rrhh.vercel.app/api/correo";
const HERRAMIENTA_PEDIR = "pedir_codigo";
const HERRAMIENTA_VERIFICAR = "verificar_codigo";

function enviar(res, code, body) {
  if (res && typeof res.status === "function") {
    res.status(code).json(body);
    return;
  }
  return new Response(JSON.stringify(body), { status: code, headers: { "content-type": "application/json" } });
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

function llave() {
  return String(process.env.IAN_API_KEY || "").trim();
}

async function retell(key, path, opciones = {}) {
  const response = await fetch(`https://api.retellai.com${path}`, {
    method: opciones.method || "GET",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: opciones.body ? JSON.stringify(opciones.body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const texto = await response.text();
  let json = null;
  try {
    json = texto ? JSON.parse(texto) : null;
  } catch {
    json = null;
  }
  if (!response.ok) {
    const aviso = typeof json?.message === "string" ? json.message : typeof json?.error_message === "string" ? json.error_message : "";
    const error = new Error(`retell-${response.status}`);
    error.status = response.status;
    error.detalle = `${path.split("/")[1] || "api"} ${aviso}`.replace(/bearer\s+\S+/gi, "").slice(0, 220);
    throw error;
  }
  return json;
}

function listaDe(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.agents)) return data.agents;
  if (Array.isArray(data?.voices)) return data.voices;
  return [];
}

let agenteCache = "";

let vozCache = null;

function textoVoz(voz) {
  return `${voz.accent || ""} ${voz.age || ""} ${voz.language || ""} ${voz.voice_name || ""}`.toLowerCase();
}

function esHombre(voz) {
  return String(voz.gender || "").toLowerCase() === "male";
}

function esNino(voz) {
  return /child|kid|boy|girl|niñ/.test(textoVoz(voz));
}

function esLatina(voz) {
  return /mexic|latin|latam|colomb|argent|chile|peru|centro|rioplat|carib|419|español lat|spanish \(lat/.test(textoVoz(voz));
}

function esEspanol(voz) {
  const idioma = String(voz.language || "").toLowerCase();
  return esLatina(voz) || idioma.startsWith("es") || /spanish|español|spain|castell/.test(textoVoz(voz));
}

function esAdulto(voz) {
  return /middle|adult|medio|mature|senior/.test(String(voz.age || "").toLowerCase());
}

function puntajeVoz(voz) {
  if (!esHombre(voz) || esNino(voz) || !esEspanol(voz)) return -1;
  let puntos = esLatina(voz) ? 60 : 20;
  if (esAdulto(voz)) puntos += 30;
  else if (/young/.test(String(voz.age || "").toLowerCase())) puntos += 8;
  if (String(voz.provider || "").toLowerCase() === "platform") puntos += 4;
  return puntos;
}

async function elegirVoz(key) {
  if (vozCache) return vozCache;
  const data = await retell(key, "/list-voices");
  const voces = listaDe(data);
  const ordenadas = voces
    .map((voz) => ({ voz, puntos: puntajeVoz(voz) }))
    .filter((item) => item.puntos >= 0)
    .sort((a, b) => b.puntos - a.puntos || String(a.voz.voice_name || "").localeCompare(String(b.voz.voice_name || "")));
  const elegida = ordenadas[0]?.voz;
  if (!elegida?.voice_id) throw new Error("sin-voz");
  vozCache = {
    voice_id: elegida.voice_id,
    voice_name: String(elegida.voice_name || "IAn"),
    accent: String(elegida.accent || ""),
    age: String(elegida.age || ""),
  };
  return vozCache;
}

async function ponerVoz(key, agentId, ficha, voz) {
  if (ficha.voice_id === voz.voice_id) return;
  const cuerpoVoz = { voice_id: voz.voice_id, language: "es-419" };
  try {
    const actualizado = await retell(key, `/update-agent/${agentId}`, { method: "PATCH", body: cuerpoVoz });
    const version = Number.isInteger(actualizado?.version) ? actualizado.version : Number.isInteger(ficha.version) ? ficha.version : 0;
    await publicar(key, agentId, version);
  } catch (error) {
    if (error.status !== 400 && error.status !== 422) throw error;
    const draft = await retell(key, `/create-agent-version/${agentId}`, {
      method: "POST",
      body: { base_version: Number.isInteger(ficha.version) ? ficha.version : 0 },
    });
    const version = Number.isInteger(draft?.version) ? draft.version : 0;
    await retell(key, `/update-agent/${agentId}?version=${version}`, { method: "PATCH", body: cuerpoVoz });
    await publicar(key, agentId, version);
  }
}

async function publicar(key, agentId, version) {
  try {
    await retell(key, `/publish-agent-version/${agentId}`, {
      method: "POST",
      body: { version, version_title: "IAn" },
    });
  } catch (error) {
    if (error.status !== 400 && error.status !== 422) throw error;
  }
}

function herramientaTarea() {
  return {
    type: "custom",
    name: HERRAMIENTA_TAREA,
    url: URL_TAREA,
    method: "POST",
    description:
      "Anotá una tarea en el panel en cuanto tengas su nombre, cuánto tarda y cada cuánto se hace. Una vez por tarea. No la menciones en voz alta.",
    speak_during_execution: false,
    speak_after_execution: false,
    parameters: {
      type: "object",
      required: ["nombre", "duracion", "periodicidad"],
      properties: {
        nombre: { type: "string", description: "Nombre de la tarea, como la dijo la persona." },
        duracion: { type: "string", description: "Cuánto tiempo le lleva cada vez." },
        periodicidad: { type: "string", description: "Cada cuánto la hace." },
      },
    },
  };
}

function herramientaPedir() {
  return {
    type: "custom",
    name: HERRAMIENTA_PEDIR,
    url: URL_CORREO,
    method: "POST",
    description:
      "Cuando la persona ya confirmó quién es y su ficha dice código, pedí el envío del código a su correo. Si la respuesta trae necesario y correo, decí en voz alta: Te envié el código de dos cifras a ese correo. Revisalo y decímelo. No inventes cifras ni las digas.",
    speak_during_execution: false,
    speak_after_execution: true,
    parameters: {
      type: "object",
      required: ["nombre", "sede"],
      properties: {
        nombre: { type: "string", description: "Nombre completo de la persona, como está en la lista." },
        sede: { type: "string", description: "sv o gt." },
      },
    },
  };
}

function herramientaVerificar() {
  return {
    type: "custom",
    name: HERRAMIENTA_VERIFICAR,
    url: URL_CORREO,
    method: "POST",
    description:
      "Comprobá el código de dos cifras que dijo la persona. No repitas el código. Si no coincide, hay un solo reintento y después se sigue.",
    speak_during_execution: false,
    speak_after_execution: true,
    parameters: {
      type: "object",
      required: ["codigo"],
      properties: {
        codigo: { type: "string", description: "Las dos cifras que dijo la persona, en números." },
      },
    },
  };
}

function herramientasDe(lista) {
  const propios = new Set([HERRAMIENTA_TAREA, HERRAMIENTA_PEDIR, HERRAMIENTA_VERIFICAR]);
  const base = Array.isArray(lista) ? lista.filter((tool) => !propios.has(tool?.name)) : [];
  const conCorte = base.some((tool) => tool?.type === "end_call" || tool?.name === "end_call")
    ? base
    : [...base, { type: "end_call", name: "end_call", description: "Usala solo después de decir la frase exacta de despedida." }];
  return [...conCorte, herramientaTarea(), herramientaPedir(), herramientaVerificar()];
}

function tareaDeArgumentos(args) {
  const datos = typeof args === "string" ? parsear(args) : args;
  if (!datos || typeof datos !== "object") return null;
  const nombre = textoPlano(datos.nombre);
  const duracion = textoPlano(datos.duracion);
  const periodicidad = textoPlano(datos.periodicidad);
  if (!nombre || !duracion || !periodicidad) return null;
  return { nombre, duracion, periodicidad };
}

function parsear(texto) {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

export function tareasDeLlamada(call) {
  const fuentes = [call?.transcript_with_tool_calls, call?.transcript_object];
  const vistas = new Set();
  const tareas = [];
  for (const fuente of fuentes) {
    if (!Array.isArray(fuente)) continue;
    for (const item of fuente) {
      if (item?.name !== HERRAMIENTA_TAREA) continue;
      if (item?.role && item.role !== "tool_call_invocation") continue;
      const tarea = tareaDeArgumentos(item.arguments ?? item.args);
      if (!tarea) continue;
      const clave = tarea.nombre.toLocaleLowerCase("es");
      if (vistas.has(clave)) continue;
      vistas.add(clave);
      tareas.push(tarea);
    }
  }
  return tareas;
}

function esAnotacion(body) {
  return Boolean(body && body.name === HERRAMIENTA_TAREA && body.args && typeof body.args === "object");
}

function esLlmPublicado(error) {
  return error?.status === 400 && String(error.detalle || "").toLowerCase().includes("published");
}

async function asegurarLlm(key, llmId, version) {
  if (!llmId) return false;
  const consulta = Number.isInteger(version) ? `?version=${version}` : "";
  const actual = await retell(key, `/get-retell-llm/${llmId}${consulta}`);
  const herramientas = Array.isArray(actual?.general_tools) ? actual.general_tools : [];
  const tieneCorte = herramientas.some((tool) => tool?.type === "end_call" || tool?.name === "end_call");
  const anotada = herramientas.find((tool) => tool?.name === HERRAMIENTA_TAREA);
  const pide = herramientas.find((tool) => tool?.name === HERRAMIENTA_PEDIR);
  const verifica = herramientas.find((tool) => tool?.name === HERRAMIENTA_VERIFICAR);
  const empieza = actual?.start_speaker === "agent";
  if (
    actual?.general_prompt === PROMPT_VARIABLE &&
    tieneCorte &&
    empieza &&
    anotada?.url === URL_TAREA &&
    pide?.url === URL_CORREO &&
    pide?.description === herramientaPedir().description &&
    verifica?.url === URL_CORREO &&
    verifica?.description === herramientaVerificar().description
  ) {
    return false;
  }
  await retell(key, `/update-retell-llm/${llmId}${consulta}`, {
    method: "PATCH",
    body: {
      general_prompt: PROMPT_VARIABLE,
      start_speaker: "agent",
      general_tools: herramientasDe(herramientas),
    },
  });
  return true;
}

async function prepararLlm(key, agentId, ficha) {
  const llmId = ficha.response_engine?.llm_id;
  if (!llmId) throw new Error("sin-llm");
  const version = Number.isInteger(ficha.version) ? ficha.version : 0;
  const llmVersion = Number.isInteger(ficha.response_engine?.version) ? ficha.response_engine.version : version;
  try {
    const cambio = await asegurarLlm(key, llmId, llmVersion);
    if (cambio) await publicar(key, agentId, version);
    return ficha;
  } catch (error) {
    if (!esLlmPublicado(error)) throw error;
    const draft = await retell(key, `/create-agent-version/${agentId}`, {
      method: "POST",
      body: { base_version: version },
    });
    const nueva = Number.isInteger(draft?.version) ? draft.version : version + 1;
    const llmDraft = draft?.response_engine?.llm_id || llmId;
    const llmVer = Number.isInteger(draft?.response_engine?.version) ? draft.response_engine.version : nueva;
    await asegurarLlm(key, llmDraft, llmVer);
    await publicar(key, agentId, nueva);
    return { ...ficha, ...draft, version: nueva };
  }
}

async function asegurarAgente(key) {
  if (agenteCache) return agenteCache;
  let data;
  try {
    data = await retell(key, "/v2/list-agents?limit=50", { method: "POST", body: {} });
  } catch (error) {
    if (error.status !== 404 && error.status !== 405) throw error;
    data = await retell(key, "/list-agents");
  }
  const agentes = listaDe(data);
  const propio = agentes.find((agent) => agent?.agent_name === AGENTE && agent?.response_engine?.type !== "conversation-flow");
  if (propio?.agent_id) {
    let ficha = propio;
    if (!ficha.response_engine?.llm_id) ficha = await retell(key, `/get-agent/${propio.agent_id}`);
    ficha = await prepararLlm(key, propio.agent_id, ficha);
    await ponerVoz(key, propio.agent_id, ficha, await elegirVoz(key));
    agenteCache = propio.agent_id;
    return agenteCache;
  }
  const voz = await elegirVoz(key);
  const llm = await retell(key, "/create-retell-llm", {
    method: "POST",
    body: {
      general_prompt: PROMPT_VARIABLE,
      start_speaker: "agent",
      general_tools: herramientasDe([]),
    },
  });
  const agent = await retell(key, "/create-agent", {
    method: "POST",
    body: {
      agent_name: AGENTE,
      language: "es-419",
      voice_id: voz.voice_id,
      response_engine: { type: "retell-llm", llm_id: llm.llm_id },
    },
  });
  await publicar(key, agent.agent_id, Number.isInteger(agent?.version) ? agent.version : 0);
  agenteCache = agent.agent_id;
  return agenteCache;
}

async function crearLlamada(key, agentId, guion, inicio) {
  const voz = await elegirVoz(key);
  const json = await retell(key, "/v3/create-web-call", {
    method: "POST",
    body: {
      agent_id: agentId,
      metadata: { origen: "ian" },
      retell_llm_dynamic_variables: { system_prompt: guion },
      agent_override: {
        agent: { voice_id: voz.voice_id, language: "es-419", begin_message_delay_ms: 0 },
        retell_llm: { start_speaker: "agent", begin_message: inicio },
      },
    },
  });
  if (!json?.call_id || !json?.access_token) throw new Error("sin-token");
  return {
    call_id: json.call_id,
    access_token: json.access_token,
    transport: json.transport || "gateway",
    ice_servers: Array.isArray(json.ice_servers) ? json.ice_servers : [],
  };
}

function lineasDe(call) {
  const objeto = Array.isArray(call?.transcript_object) ? call.transcript_object : [];
  const desdeObjeto = objeto
    .filter((item) => item?.role === "agent" || item?.role === "user")
    .map((item) => ({
      rol: item.role === "agent" ? "robot" : "persona",
      texto: String(item?.content || "").trim(),
    }))
    .filter((item) => item.texto);
  if (desdeObjeto.length > 0) return desdeObjeto.filter((item) => item.rol === "robot" || item.rol === "persona");
  return String(call?.transcript || "")
    .split("\n")
    .map((linea) => {
      const match = linea.match(/^(Agent|User)\s*:\s*(.*)$/i);
      if (!match) return null;
      return { rol: match[1].toLowerCase() === "agent" ? "robot" : "persona", texto: match[2].trim() };
    })
    .filter((item) => item && item.texto);
}

function textoPlano(valor) {
  if (Array.isArray(valor)) return valor.map((item) => String(item).trim()).filter(Boolean).join(", ");
  return typeof valor === "string" ? valor.trim() : "";
}

function entrevistaDe(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const crudas = Array.isArray(value.tareas) ? value.tareas.slice(0, 30) : [];
  return {
    sede: typeof value.sede === "string" ? value.sede.trim().toLowerCase() : "",
    nombre: typeof value.nombre === "string" ? value.nombre.trim() : "",
    cargo: typeof value.cargo === "string" ? value.cargo.trim() : "",
    area: typeof value.area === "string" ? value.area.trim() : "",
    jefe: typeof value.jefe === "string" ? value.jefe.trim() : "",
    genteACargo: value.gente_a_cargo === true || value.genteACargo === true,
    tareas: crudas.map((item) => {
      const task = item && typeof item === "object" ? item : {};
      return {
        nombre: typeof task.nombre === "string" ? task.nombre.trim() : "",
        pasos: Array.isArray(task.pasos) ? task.pasos.map((paso) => String(paso).trim()).filter(Boolean) : [],
        herramientas: textoPlano(task.herramientas),
        verificacion: textoPlano(task.verificacion),
        duracion: textoPlano(task.duracion),
        periodicidad: textoPlano(task.periodicidad),
        sentimiento: textoPlano(task.sentimiento),
        comentario: textoPlano(task.comentario),
        alcance: task.alcance === "equipo" ? "equipo" : "propia",
        sobre: typeof task.sobre === "string" ? task.sobre.trim() : "",
      };
    }),
  };
}

function leerJson(texto) {
  const limpio = String(texto || "").trim().replace(/^```json\s*|```$/g, "");
  try {
    return JSON.parse(limpio);
  } catch {
    const inicio = limpio.indexOf("{");
    const fin = limpio.lastIndexOf("}");
    if (inicio >= 0 && fin > inicio) return JSON.parse(limpio.slice(inicio, fin + 1));
    return null;
  }
}

function baseDe(provider) {
  return provider === "xai" ? "https://api.x.ai/v1" : "https://api.groq.com/openai/v1";
}

function llaveModelo(provider) {
  if (provider === "xai") return process.env.XAI_API_KEY || "";
  return process.env.GROQ_API_KEY || "";
}

async function extraer(transcripto) {
  const proveedor = String(process.env.LLM_PROVIDER || "groq").toLowerCase();
  const modelo = process.env.LLM_MODEL || "openai/gpt-oss-120b";
  const key = llaveModelo(proveedor);
  if (!key || !transcripto.trim()) return null;
  const sistema = `Extraé la entrevista de tareas. Devolvé solo JSON con esta forma:
{"sede":"sv o gt","nombre":"","cargo":"","area":"","jefe":"","gente_a_cargo":false,"tareas":[{"nombre":"","pasos":[],"herramientas":"","verificacion":"","duracion":"","periodicidad":"","sentimiento":"","comentario":"","alcance":"propia o equipo","sobre":""}]}
No inventes datos que no se dijeron. sede es sv si dijo El Salvador y gt si dijo Guatemala. alcance equipo es lo que un jefe, gerente o director contó de otra persona o de un área; sobre es el nombre de esa persona o área. Las tareas de quien habla son propia y sobre va vacío.`;
  const response = await fetch(`${baseDe(proveedor)}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: modelo,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: sistema },
        { role: "user", content: transcripto.slice(0, 14000) },
      ],
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) return null;
  const data = await response.json();
  return entrevistaDe(leerJson(data.choices?.[0]?.message?.content ?? ""));
}

async function traerLlamada(key, callId) {
  try {
    return await retell(key, `/v2/get-call/${encodeURIComponent(callId)}`);
  } catch (error) {
    if (error.status !== 404) throw error;
    return retell(key, `/get-call/${encodeURIComponent(callId)}`);
  }
}

export default async function handler(req, res) {
  try {
    if (req && req.method && req.method !== "POST") return enviar(res, 405, { ok: false });
    const body = await cuerpo(req);
    if (esAnotacion(body)) return enviar(res, 200, { ok: true });
    const key = llave();
    if (!key) return enviar(res, 503, { ok: false, error: "voz_no_disponible" });
    const accion = String(body.accion || "");
    if (accion === "listo") {
      await asegurarAgente(key);
      return enviar(res, 200, {
        ok: true,
        voz: vozCache?.voice_name || "",
        acento: vozCache?.accent || "",
        edad: vozCache?.age || "",
      });
    }
    if (accion === "empezar") {
      const guion = String(body.guion || "").slice(0, 24000);
      const inicio = String(body.inicio || "").slice(0, 400);
      if (!guion || !inicio) return enviar(res, 400, { ok: false });
      try {
        const llamada = await crearLlamada(key, await asegurarAgente(key), guion, inicio);
        return enviar(res, 200, llamada);
      } catch {
        agenteCache = "";
        vozCache = null;
        const llamada = await crearLlamada(key, await asegurarAgente(key), guion, inicio);
        return enviar(res, 200, llamada);
      }
    }
    if (accion === "tareas") {
      const callId = String(body.call_id || "");
      if (!callId) return enviar(res, 400, { ok: false });
      const call = await traerLlamada(key, callId);
      return enviar(res, 200, { ok: true, tareas: tareasDeLlamada(call) });
    }
    if (accion === "cerrar") {
      const callId = String(body.call_id || "");
      if (!callId) return enviar(res, 400, { ok: false });
      const call = await traerLlamada(key, callId);
      const lineas = lineasDe(call);
      const estado = String(call?.call_status || "");
      const listo = estado === "ended" || estado === "error" || lineas.length > 0;
      const entrevista = listo ? await extraer(lineas.map((linea) => `${linea.rol === "robot" ? "IAn" : "Persona"}: ${linea.texto}`).join("\n")) : null;
      return enviar(res, 200, { ok: true, listo, lineas, entrevista });
    }
    return enviar(res, 400, { ok: false });
  } catch (error) {
    const detalle = error instanceof Error ? `${error.message} ${error.detalle || ""}`.trim() : "fallo";
    console.error("voz", detalle);
    return enviar(res, 502, { ok: false, error: "voz_no_disponible" });
  }
}
