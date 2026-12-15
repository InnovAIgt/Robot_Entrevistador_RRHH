import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import dns from "node:dns";
import nodemailer from "nodemailer";

dns.setDefaultResultOrder("ipv4first");

const VIDA_MS = 10 * 60 * 1000;
const EXENTOS = new Set(["carlos alberto valle", "edwin alexander flores escobar", "krissia yamileth godoy jovel"]);
const pases = new Map();
const gastados = new Set();

const UNIDADES = { cero: 0, uno: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9 };
const ESPECIALES = {
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
  dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24,
  veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
  treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
};
const DECENAS = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 };

function plano(texto) {
  return String(texto || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function codigoDe(texto) {
  const limpio = plano(texto);
  const digitos = limpio.replace(/\D/g, "");
  if (digitos.length >= 2) {
    const n = Number(digitos.slice(0, 2));
    if (n >= 10 && n <= 99) return String(n);
  }
  const junto = limpio.replace(/ /g, "");
  if (ESPECIALES[junto] >= 10) return String(ESPECIALES[junto]);
  const partes = limpio.split(" ").filter(Boolean);
  if (partes.length === 2 && UNIDADES[partes[0]] >= 1 && UNIDADES[partes[1]] != null) {
    const n = UNIDADES[partes[0]] * 10 + UNIDADES[partes[1]];
    if (n >= 10 && n <= 99) return String(n);
  }
  const conY = limpio.match(/^([a-z]+) y ([a-z]+)$/);
  if (conY && DECENAS[conY[1]] && UNIDADES[conY[2]] != null) {
    const n = DECENAS[conY[1]] + UNIDADES[conY[2]];
    if (n >= 10 && n <= 99) return String(n);
  }
  return "";
}

export function sinCodigo(persona) {
  const correo = String(persona?.email || "").trim();
  if (!correo.includes("@")) return true;
  const nombre = plano(persona?.nombre);
  return persona?.sede === "sv" && EXENTOS.has(nombre);
}

function secreto() {
  return process.env.IAN_API_KEY || "";
}

export function huellaDe(personaId, codigo, exp) {
  return createHmac("sha256", secreto()).update(`${personaId}.${codigo}.${exp}`).digest("base64url");
}

export function crearPase(personaId, codigo) {
  const exp = Date.now() + VIDA_MS;
  return Buffer.from(JSON.stringify({ id: personaId, exp, n: 0, h: huellaDe(personaId, codigo, exp) }), "utf8").toString("base64url");
}

function leerPase(token) {
  try {
    const datos = JSON.parse(Buffer.from(String(token || ""), "base64url").toString("utf8"));
    if (!datos || typeof datos.h !== "string" || !datos.id || !datos.exp) return null;
    return datos;
  } catch {
    return null;
  }
}

export function revisarPase(token, dicho) {
  if (!secreto()) return { seguir: true };
  const pase = leerPase(token);
  if (!pase) return { seguir: true };
  if (Date.now() > Number(pase.exp)) return { seguir: true };
  const codigo = codigoDe(dicho);
  if (!codigo) return Number(pase.n) < 1 ? { reintento: true, token: subirPase(pase) } : { seguir: true };
  const esperado = huellaDe(pase.id, codigo, pase.exp);
  const a = Buffer.from(pase.h);
  const b = Buffer.from(esperado);
  const coincide = a.length === b.length && timingSafeEqual(a, b);
  if (coincide) return { coincide: true };
  if (Number(pase.n) < 1) {
    if (gastados.has(pase.h)) return { seguir: true };
    gastados.add(pase.h);
    return { reintento: true, token: subirPase(pase) };
  }
  return { seguir: true };
}

function subirPase(pase) {
  return Buffer.from(JSON.stringify({ ...pase, n: 1 }), "utf8").toString("base64url");
}

export function juzgar(fila, dicho) {
  if (!fila || !secreto()) return { seguir: true };
  if (Date.now() > Number(fila.exp)) return { seguir: true };
  const codigo = codigoDe(dicho);
  const intentos = Number(fila.intentos) || 0;
  if (!codigo) return intentos < 1 ? { reintento: true } : { seguir: true };
  const esperado = huellaDe(fila.persona_id, codigo, fila.exp);
  const a = Buffer.from(String(fila.huella));
  const b = Buffer.from(esperado);
  const coincide = a.length === b.length && timingSafeEqual(a, b);
  if (coincide) return { coincide: true };
  if (intentos < 1) return { reintento: true };
  return { seguir: true };
}

function sedeDe(texto) {
  const limpio = plano(texto);
  if (limpio === "gt" || limpio.includes("guatemala")) return "gt";
  if (limpio === "sv" || limpio.includes("salvador")) return "sv";
  return "";
}

function enviarJson(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

function cuerpo(req) {
  if (req.body && typeof req.body === "object") return Promise.resolve(req.body);
  if (typeof req.body === "string" && req.body) {
    try {
      return Promise.resolve(JSON.parse(req.body));
    } catch {
      return Promise.resolve({});
    }
  }
  return new Promise((resolve) => {
    const trozos = [];
    req.on("data", (trozo) => trozos.push(trozo));
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(trozos).toString("utf8") || "{}"));
      } catch {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });
}

function cabeceras(prefer) {
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  if (prefer) {
    headers["Content-Type"] = "application/json";
    headers.Prefer = prefer;
  }
  return headers;
}

async function supabase(path, opciones = {}) {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return { ok: false, status: 0, datos: null };
  const respuesta = await fetch(`${url}/rest/v1/${path}`, {
    method: opciones.method || "GET",
    body: opciones.body,
    headers: cabeceras(opciones.prefer),
  });
  let datos = null;
  try {
    datos = await respuesta.json();
  } catch {
    datos = null;
  }
  return { ok: respuesta.ok, status: respuesta.status, datos };
}

async function filas(filtro) {
  const respuesta = await supabase(`rrhh_personas?${filtro}&select=id,nombre,email,sede`);
  return Array.isArray(respuesta.datos) ? respuesta.datos : [];
}

async function personaPorId(id) {
  const lista = await filas(`id=eq.${encodeURIComponent(id)}`);
  return lista[0] || null;
}

async function personaPorNombre(nombre, sede) {
  const filtro = [`nombre=eq.${encodeURIComponent(nombre)}`];
  if (sede) filtro.push(`sede=eq.${encodeURIComponent(sede)}`);
  const lista = await filas(filtro.join("&"));
  return lista[0] || null;
}

function textoPlano(valor) {
  return String(valor || "").replace(/[\r\n]/g, " ").trim();
}

function htmlTexto(valor) {
  return textoPlano(valor)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function correoVisible(persona) {
  const correo = String(persona?.email || "").replace(/[\r\n]/g, "").trim();
  if (!correo.includes("@") || /\s/.test(correo) || correo.length > 120) return "";
  return correo;
}

function htmlCorreo(nombre, codigo) {
  const persona = htmlTexto(nombre);
  const cifras = htmlTexto(codigo);
  return `<!DOCTYPE html>
<html lang="es">
<body style="margin:0;background:#F4F5F7;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F5F7;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px;overflow:hidden;">
        <tr><td style="background:#0B1F4D;padding:22px 28px;font-family:Nunito,Arial,sans-serif;">
          <p style="margin:0;color:#ffffff;font-size:13px;letter-spacing:0.14em;">RED</p>
          <p style="margin:8px 0 0;color:#ffffff;font-size:20px;font-weight:700;">Tu código de dos cifras</p>
        </td></tr>
        <tr><td style="padding:28px;font-family:Nunito,Arial,sans-serif;color:#0B1F4D;font-size:16px;line-height:1.5;">
          <p style="margin:0 0 20px;">Hola ${persona}.</p>
          <p style="margin:0;text-align:center;font-size:15px;">Tu código de dos cifras es</p>
          <p style="margin:12px 0 20px;text-align:center;font-size:64px;line-height:1;font-weight:800;letter-spacing:0.08em;color:#D4001A;">${cifras}</p>
          <p style="margin:0;">Vence en 10 minutos.</p>
        </td></tr>
        <tr><td style="background:#D4001A;height:8px;font-size:0;line-height:0;">&nbsp;</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

export function smtpConfigurado() {
  const port = Number(textoPlano(process.env.SMTP_PORT));
  return Boolean(
    textoPlano(process.env.SMTP_HOST) &&
      textoPlano(process.env.SMTP_USER) &&
      textoPlano(process.env.SMTP_PASSWORD) &&
      textoPlano(process.env.SMTP_FROM) &&
      Number.isInteger(port) &&
      port > 0 &&
      port < 65536,
  );
}

function leerSmtp() {
  if (!smtpConfigurado()) return null;
  return {
    host: textoPlano(process.env.SMTP_HOST),
    port: Number(textoPlano(process.env.SMTP_PORT)),
    user: textoPlano(process.env.SMTP_USER),
    password: textoPlano(process.env.SMTP_PASSWORD),
    from: textoPlano(process.env.SMTP_FROM),
  };
}

function correoListo() {
  return smtpConfigurado();
}

function pieza(valor) {
  return String(valor || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
}

function motivoSmtp(error) {
  const codigo = pieza(error?.code);
  const comando = pieza(error?.command);
  const smtp = Number.isInteger(error?.responseCode) ? String(error.responseCode) : "";
  const partes = ["smtp"];
  if (smtp) partes.push(smtp);
  if (codigo && codigo !== smtp) partes.push(codigo);
  if (comando) partes.push(comando);
  if (partes.length === 1) partes.push("fallo");
  return partes.join("-").slice(0, 48);
}

export async function enviarSmtp(cfg) {
  const puerto = cfg.port;
  const transporte = nodemailer.createTransport({
    host: cfg.host,
    port: puerto,
    secure: puerto === 465,
    requireTLS: puerto === 587,
    auth: { user: cfg.user, pass: cfg.password },
    connectionTimeout: 20000,
    greetingTimeout: 20000,
    socketTimeout: 20000,
    tls: { minVersion: "TLSv1.2", servername: cfg.host },
  });
  try {
    const nombre = textoPlano(cfg.nombre);
    const codigo = textoPlano(cfg.codigo);
    await transporte.sendMail({
      from: cfg.from,
      to: cfg.to,
      subject: "Tu código de dos cifras",
      text: `Hola ${nombre}.\n\nTu código de dos cifras es ${codigo}.\n\nVence en 10 minutos.\n`,
      html: htmlCorreo(nombre, codigo),
    });
  } finally {
    transporte.close();
  }
}


async function mandar(destino, nombre, codigo) {
  const cfg = leerSmtp();
  if (!cfg) return { ok: false, motivo: "smtp-no-configurado" };
  try {
    await enviarSmtp({ ...cfg, to: destino, nombre, codigo });
    return { ok: true };
  } catch (error) {
    return { ok: false, motivo: motivoSmtp(error) };
  }
}

async function filaViva(personaId) {
  const respuesta = await supabase(
    `rrhh_codigos?persona_id=eq.${encodeURIComponent(personaId)}&select=id,persona_id,exp,huella,intentos`,
  );
  if (!respuesta.ok) return { fila: null, tabla: false };
  const fila = Array.isArray(respuesta.datos) ? respuesta.datos[0] || null : null;
  return { fila, tabla: true };
}

async function guardarCodigo(persona) {
  const ahora = Date.now();
  await supabase(`rrhh_codigos?persona_id=eq.${encodeURIComponent(persona.id)}&exp=lt.${ahora}`, { method: "DELETE" });
  const previa = await filaViva(persona.id);
  if (!previa.tabla) return guardarFirmado(persona);
  const codigo = String(randomInt(10, 100));
  const salio = await mandar(String(persona.email).trim(), persona.nombre || "", codigo);
  if (!salio.ok) return { error: "correo_fallo", detalle: salio.motivo };
  if (previa.fila && Number(previa.fila.exp) > ahora) return { token: crearPase(persona.id, codigo) };
  const exp = Date.now() + VIDA_MS;
  const creado = await supabase("rrhh_codigos", {
    method: "POST",
    prefer: "return=representation",
    body: JSON.stringify({ persona_id: persona.id, exp, huella: huellaDe(persona.id, codigo, exp), intentos: 0 }),
  });
  const fila = Array.isArray(creado.datos) ? creado.datos[0] : null;
  if (!creado.ok || !fila?.id) return { token: crearPase(persona.id, codigo) };
  return { token: fila.id };
}

async function guardarFirmado(persona) {
  const codigo = String(randomInt(10, 100));
  const salio = await mandar(String(persona.email).trim(), persona.nombre || "", codigo);
  if (!salio.ok) return { error: "correo_fallo", detalle: salio.motivo };
  return { token: crearPase(persona.id, codigo) };
}

async function emitir(persona) {
  if (sinCodigo(persona)) return { ok: true, necesario: false };
  if (!correoListo() || !secreto()) return { ok: false, error: "correo_no_configurado", necesario: false };
  const guardado = await guardarCodigo(persona);
  if (guardado.error) return { ok: false, error: guardado.error, detalle: guardado.detalle || "", necesario: false };
  return { ok: true, necesario: true, token: guardado.token, correo: correoVisible(persona) };
}

async function guardarEnLlamada(callId, token) {
  if (!callId) return;
  pases.set(callId, token);
  if (!secreto()) return;
  try {
    await fetch(`https://api.retellai.com/v2/update-live-call/${encodeURIComponent(callId)}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${process.env.IAN_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ fields_to_override: { metadata: { codigo: token } } }),
    });
  } catch {
    /* el identificador queda en esta instancia */
  }
}

async function paseDeLlamada(callId, metadata) {
  if (callId && pases.has(callId)) return pases.get(callId);
  if (typeof metadata === "string" && metadata) return metadata;
  if (!callId || !secreto()) return "";
  try {
    const respuesta = await fetch(`https://api.retellai.com/v2/get-call/${encodeURIComponent(callId)}`, {
      headers: { Authorization: `Bearer ${process.env.IAN_API_KEY}` },
    });
    if (!respuesta.ok) return "";
    const datos = await respuesta.json();
    const guardado = datos?.metadata?.codigo;
    return typeof guardado === "string" ? guardado : "";
  } catch {
    return "";
  }
}

async function leerCodigo(token) {
  if (!token) return null;
  const respuesta = await supabase(
    `rrhh_codigos?id=eq.${encodeURIComponent(token)}&select=id,persona_id,exp,huella,intentos`,
  );
  return Array.isArray(respuesta.datos) ? respuesta.datos[0] || null : null;
}

async function consumirIntento(fila) {
  const respuesta = await supabase(
    `rrhh_codigos?id=eq.${encodeURIComponent(fila.id)}&intentos=eq.${Number(fila.intentos) || 0}`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: JSON.stringify({ intentos: (Number(fila.intentos) || 0) + 1 }),
    },
  );
  const actual = Array.isArray(respuesta.datos) ? respuesta.datos[0] : null;
  return Boolean(actual && Number(actual.intentos) > Number(fila.intentos));
}

async function revisarToken(token, dicho) {
  if (leerPase(token)) {
    const juicio = revisarPase(token, dicho);
    return juicio;
  }
  const fila = await leerCodigo(token);
  const juicio = juzgar(fila, dicho);
  if (juicio.reintento && fila) {
    const consumido = await consumirIntento(fila);
    if (!consumido) return { seguir: true };
  }
  return juicio;
}

function argumentos(body) {
  if (body?.args && typeof body.args === "object") return body.args;
  if (typeof body?.args === "string") {
    try {
      const datos = JSON.parse(body.args);
      return datos && typeof datos === "object" ? datos : {};
    } catch {
      return {};
    }
  }
  return {};
}

async function atenderVoz(body) {
  const args = argumentos(body);
  const callId = String(body?.call?.call_id || "");
  if (body.name === "pedir_codigo") {
    const sede = sedeDe(args.sede);
    const persona = await personaPorNombre(String(args.nombre || "").trim(), sede);
    if (!persona) return { necesario: false };
    const salida = await emitir(persona);
    if (!salida.necesario || !salida.token) return { necesario: false };
    await guardarEnLlamada(callId, salida.token);
    const respuesta = { necesario: true };
    if (salida.correo) respuesta.correo = salida.correo;
    return respuesta;
  }
  const token = await paseDeLlamada(callId, body?.call?.metadata?.codigo);
  const revision = await revisarToken(token, args.codigo);
  if (revision.coincide) return { coincide: true };
  if (revision.reintento) {
    if (revision.token) await guardarEnLlamada(callId, revision.token);
    return { coincide: false, reintento: true };
  }
  return { coincide: false, seguir: true };
}

export default async function handler(req, res) {
  try {
    if (req?.method && req.method !== "POST") return enviarJson(res, 405, { ok: false });
    const body = await cuerpo(req);
    if (body?.name === "pedir_codigo" || body?.name === "verificar_codigo") {
      return enviarJson(res, 200, await atenderVoz(body));
    }
    const accion = String(body.accion || "");
    if (accion === "enviar") {
      const persona = await personaPorId(String(body.personaId || ""));
      if (!persona) return enviarJson(res, 200, { ok: true, necesario: false });
      const salida = await emitir(persona);
      if (salida.token) {
        const cuerpo = { ok: true, necesario: true, token: salida.token };
        if (salida.correo) cuerpo.correo = salida.correo;
        return enviarJson(res, 200, cuerpo);
      }
      if (salida.error) {
        const cuerpo = { ok: false, error: salida.error, necesario: false };
        if (salida.detalle) cuerpo.detalle = salida.detalle;
        return enviarJson(res, 200, cuerpo);
      }
      return enviarJson(res, 200, { ok: true, necesario: false });
    }
    if (accion === "verificar") {
      const revision = await revisarToken(body.token, body.codigo);
      if (revision.coincide) return enviarJson(res, 200, { ok: true, coincide: true });
      if (revision.reintento) {
        const cuerpo = { ok: true, coincide: false, reintento: true };
        if (revision.token) cuerpo.token = revision.token;
        return enviarJson(res, 200, cuerpo);
      }
      return enviarJson(res, 200, { ok: true, coincide: false, seguir: true });
    }
    return enviarJson(res, 400, { ok: false });
  } catch (error) {
    console.error("correo", "fallo");
    return enviarJson(res, 200, { ok: false, error: "correo_fallo", necesario: false });
  }
}
