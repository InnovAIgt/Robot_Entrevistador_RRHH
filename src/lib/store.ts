import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ORG_SEED } from "../data/org";
import type { Mensaje, Persona, Sesion, Tarea } from "../types";

const LOCAL_KEY = "rrhh_local_v1";

type LocalDb = {
  personas: Persona[];
  sesiones: Sesion[];
  mensajes: Mensaje[];
  tareas: Tarea[];
};

export type Store = {
  mode: "supabase" | "local";
  loadPersonas(): Promise<Persona[]>;
  upsertPersona(persona: Persona): Promise<void>;
  ensureSession(session: Sesion): Promise<void>;
  saveTask(task: Tarea): Promise<void>;
  completeSession(sessionId: string): Promise<void>;
  addMensajes(mensajes: Mensaje[]): Promise<void>;
  listSesiones(): Promise<Sesion[]>;
  listTareas(): Promise<Tarea[]>;
  listMensajes(personaId: string): Promise<Mensaje[]>;
  clearInterview(personaId: string): Promise<void>;
};

type PersonaRow = {
  id: string;
  sede: Persona["sede"];
  nombre: string | null;
  cargo: string;
  area: string;
  email: string | null;
  manager_id: string | null;
  reporta_a_texto: string | null;
  origen: Persona["origen"];
  orden: number;
};

function personaToRow(persona: Persona): PersonaRow {
  return {
    id: persona.id,
    sede: persona.sede,
    nombre: persona.nombre,
    cargo: persona.cargo,
    area: persona.area,
    email: persona.email,
    manager_id: persona.managerId,
    reporta_a_texto: persona.reportaATexto,
    origen: persona.origen,
    orden: persona.orden,
  };
}

function personaFromRow(row: PersonaRow): Persona {
  return {
    id: row.id,
    sede: row.sede,
    nombre: row.nombre,
    cargo: row.cargo,
    area: row.area,
    email: row.email,
    managerId: row.manager_id,
    reportaATexto: row.reporta_a_texto,
    origen: row.origen,
    orden: row.orden,
  };
}

function explain(error: { message?: string } | null): Error | null {
  if (!error) return null;
  const msg = error.message ?? "Error de Supabase";
  if (/rrhh_/i.test(msg) && /(does not exist|schema cache|could not find|not found|404)/i.test(msg)) {
    return new Error(
      "Faltan las tablas rrhh_. En el SQL editor de Supabase ejecutá supabase/migrations/20261203180000_rrhh_init.sql. Ese script no modifica las demás tablas.",
    );
  }
  return new Error(msg);
}

function throwIf(error: { message?: string } | null): void {
  const explained = explain(error);
  if (explained) throw explained;
}

function organigramaDrift(stored: Persona, seed: Persona): boolean {
  if (stored.origen !== "organigrama" || seed.origen !== "organigrama" || stored.sede !== seed.sede) return false;
  if (stored.nombre && stored.nombre !== seed.nombre) return false;
  return (
    stored.nombre !== seed.nombre ||
    stored.cargo !== seed.cargo ||
    stored.area !== seed.area ||
    stored.email !== seed.email ||
    stored.managerId !== seed.managerId ||
    stored.reportaATexto !== seed.reportaATexto
  );
}

class SupabaseStore implements Store {
  mode = "supabase" as const;
  private client: SupabaseClient;

  constructor(url: string, key: string) {
    this.client = createClient(url, key);
  }

  async loadPersonas(): Promise<Persona[]> {
    await this.ensureSeed();
    const { data, error } = await this.client.from("rrhh_personas").select("*").order("orden");
    throwIf(error);
    return ((data ?? []) as PersonaRow[]).map(personaFromRow);
  }

  private async ensureSeed(): Promise<void> {
    const { data, error } = await this.client.from("rrhh_personas").select("id,manager_id");
    throwIf(error);
    const present = new Set((data ?? []).map((row) => String((row as { id: string }).id)));
    let pending = ORG_SEED.filter((person) => !present.has(person.id));
    while (pending.length > 0) {
      const ready = pending.filter((person) => !person.managerId || present.has(person.managerId));
      if (ready.length === 0) throw new Error("La semilla del organigrama tiene una jefatura sin resolver.");
      const { error: insertError } = await this.client.from("rrhh_personas").insert(ready.map(personaToRow));
      throwIf(insertError);
      ready.forEach((person) => present.add(person.id));
      pending = pending.filter((person) => !present.has(person.id));
    }
    const named = ORG_SEED.filter((person) => person.nombre);
    const { data: current, error: readError } = await this.client
      .from("rrhh_personas")
      .select("id,sede,nombre,cargo,area,email,manager_id,reporta_a_texto,origen")
      .in(
        "id",
        named.map((person) => person.id),
      );
    throwIf(readError);
    const stale = named.filter((seed) => {
      const row = (current ?? []).find((item) => String((item as { id: string }).id) === seed.id);
      if (!row) return false;
      return organigramaDrift(personaFromRow(row as PersonaRow), seed);
    });
    if (stale.length > 0) {
      const { error: updateError } = await this.client.from("rrhh_personas").upsert(stale.map(personaToRow), { onConflict: "id" });
      throwIf(updateError);
    }
  }

  async upsertPersona(persona: Persona): Promise<void> {
    const { error } = await this.client.from("rrhh_personas").upsert(personaToRow(persona), { onConflict: "id" });
    throwIf(error);
  }

  async ensureSession(session: Sesion): Promise<void> {
    const { error } = await this.client.from("rrhh_sesiones").upsert(
      {
        id: session.id,
        sede: session.sede,
        persona_id: session.personaId,
        estado: session.estado,
        iniciada_en: session.iniciadaEn,
        cerrada_en: session.cerradaEn,
      },
      { onConflict: "id", ignoreDuplicates: true },
    );
    throwIf(error);
  }

  async saveTask(task: Tarea): Promise<void> {
    const { error } = await this.client.from("rrhh_tareas").upsert(
      {
        id: task.id,
        sesion_id: task.sesionId,
        sede: task.sede,
        persona_id: task.personaId,
        nombre: task.nombre,
        pasos: task.pasos,
        duracion: task.duracion,
        periodicidad: task.periodicidad,
        sentimiento: task.sentimiento,
        alcance: task.alcance,
        orden: task.orden,
        creado_en: task.creadoEn,
        herramientas: task.herramientas,
        verificacion: task.verificacion,
        fuente: task.fuente,
        comentario: task.comentario,
        perfil: task.perfil,
        jefe: task.jefe,
      },
      { onConflict: "id" },
    );
    throwIf(error);
  }

  async completeSession(sessionId: string): Promise<void> {
    const { error } = await this.client
      .from("rrhh_sesiones")
      .update({ estado: "completada", cerrada_en: new Date().toISOString() })
      .eq("id", sessionId);
    throwIf(error);
  }

  async addMensajes(mensajes: Mensaje[]): Promise<void> {
    if (mensajes.length === 0) return;
    const { error } = await this.client.from("rrhh_mensajes").upsert(
      mensajes.map((mensaje) => ({
        id: mensaje.id,
        sesion_id: mensaje.sesionId,
        sede: mensaje.sede,
        persona_id: mensaje.personaId,
        rol: mensaje.rol,
        texto: mensaje.texto,
        creado_en: mensaje.creadoEn,
      })),
      { onConflict: "id", ignoreDuplicates: true },
    );
    throwIf(error);
  }

  async listSesiones(): Promise<Sesion[]> {
    const { data, error } = await this.client.from("rrhh_sesiones").select("*").order("iniciada_en");
    throwIf(error);
    return (data ?? []).map((row) => mapSesion(row as Record<string, unknown>));
  }

  async listTareas(): Promise<Tarea[]> {
    const { data, error } = await this.client.from("rrhh_tareas").select("*").order("orden");
    throwIf(error);
    return (data ?? []).map((row) => mapTarea(row as Record<string, unknown>));
  }

  async listMensajes(personaId: string): Promise<Mensaje[]> {
    const { data, error } = await this.client
      .from("rrhh_mensajes")
      .select("*")
      .eq("persona_id", personaId)
      .order("creado_en");
    throwIf(error);
    return (data ?? []).map((row) => mapMensaje(row as Record<string, unknown>));
  }

  async clearInterview(personaId: string): Promise<void> {
    const mensajes = await this.client.from("rrhh_mensajes").delete().eq("persona_id", personaId);
    throwIf(mensajes.error);
    const tareas = await this.client.from("rrhh_tareas").delete().eq("persona_id", personaId);
    throwIf(tareas.error);
    const sesiones = await this.client.from("rrhh_sesiones").delete().eq("persona_id", personaId);
    throwIf(sesiones.error);
  }
}

function mapSesion(row: Record<string, unknown>): Sesion {
  return {
    id: String(row.id),
    sede: row.sede as Sesion["sede"],
    personaId: String(row.persona_id),
    estado: row.estado as Sesion["estado"],
    iniciadaEn: String(row.iniciada_en),
    cerradaEn: row.cerrada_en ? String(row.cerrada_en) : null,
  };
}

function mapTarea(row: Record<string, unknown>): Tarea {
  const pasos = Array.isArray(row.pasos) ? row.pasos.map((step) => String(step)) : [];
  return {
    id: String(row.id),
    sesionId: String(row.sesion_id),
    sede: row.sede as Tarea["sede"],
    personaId: String(row.persona_id),
    nombre: String(row.nombre),
    pasos,
    duracion: String(row.duracion ?? ""),
    periodicidad: String(row.periodicidad ?? ""),
    sentimiento: String(row.sentimiento ?? ""),
    alcance: row.alcance as Tarea["alcance"],
    orden: Number(row.orden ?? 0),
    creadoEn: String(row.creado_en),
    herramientas: String(row.herramientas ?? ""),
    verificacion: String(row.verificacion ?? ""),
    fuente: String(row.fuente ?? ""),
    comentario: String(row.comentario ?? ""),
    perfil: String(row.perfil ?? ""),
    jefe: String(row.jefe ?? ""),
  };
}

function mapMensaje(row: Record<string, unknown>): Mensaje {
  return {
    id: String(row.id),
    sesionId: String(row.sesion_id),
    sede: row.sede as Mensaje["sede"],
    personaId: String(row.persona_id),
    rol: row.rol as Mensaje["rol"],
    texto: String(row.texto),
    creadoEn: String(row.creado_en),
  };
}

function emptyDb(): LocalDb {
  return { personas: [], sesiones: [], mensajes: [], tareas: [] };
}

class LocalStore implements Store {
  mode = "local" as const;

  private read(): LocalDb {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return emptyDb();
    try {
      const parsed = JSON.parse(raw) as LocalDb;
      return {
        personas: parsed.personas ?? [],
        sesiones: parsed.sesiones ?? [],
        mensajes: parsed.mensajes ?? [],
        tareas: parsed.tareas ?? [],
      };
    } catch {
      return emptyDb();
    }
  }

  private write(db: LocalDb): void {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(db));
  }

  async loadPersonas(): Promise<Persona[]> {
    const db = this.read();
    const byId = new Map(ORG_SEED.map((person) => [person.id, person]));
    db.personas = db.personas.map((person) => {
      const seed = byId.get(person.id);
      return seed && organigramaDrift(person, seed) ? seed : person;
    });
    const present = new Set(db.personas.map((person) => person.id));
    for (const seed of ORG_SEED) {
      if (!present.has(seed.id)) db.personas.push(seed);
    }
    db.personas.sort((a, b) => a.orden - b.orden);
    this.write(db);
    return db.personas;
  }

  async upsertPersona(persona: Persona): Promise<void> {
    const db = this.read();
    const index = db.personas.findIndex((item) => item.id === persona.id);
    if (index >= 0) db.personas[index] = persona;
    else db.personas.push(persona);
    this.write(db);
  }

  async ensureSession(session: Sesion): Promise<void> {
    const db = this.read();
    if (!db.sesiones.some((item) => item.id === session.id)) db.sesiones.push(session);
    this.write(db);
  }

  async saveTask(task: Tarea): Promise<void> {
    const db = this.read();
    const index = db.tareas.findIndex((item) => item.id === task.id);
    if (index >= 0) db.tareas[index] = task;
    else db.tareas.push(task);
    this.write(db);
  }

  async completeSession(sessionId: string): Promise<void> {
    const db = this.read();
    db.sesiones = db.sesiones.map((session) =>
      session.id === sessionId ? { ...session, estado: "completada", cerradaEn: new Date().toISOString() } : session,
    );
    this.write(db);
  }

  async addMensajes(mensajes: Mensaje[]): Promise<void> {
    const db = this.read();
    for (const mensaje of mensajes) {
      if (!db.mensajes.some((item) => item.id === mensaje.id)) db.mensajes.push(mensaje);
    }
    this.write(db);
  }

  async listSesiones(): Promise<Sesion[]> {
    return this.read().sesiones;
  }

  async listTareas(): Promise<Tarea[]> {
    return this.read().tareas;
  }

  async listMensajes(personaId: string): Promise<Mensaje[]> {
    return this.read()
      .mensajes.filter((mensaje) => mensaje.personaId === personaId)
      .sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
  }

  async clearInterview(personaId: string): Promise<void> {
    const db = this.read();
    db.mensajes = db.mensajes.filter((mensaje) => mensaje.personaId !== personaId);
    db.tareas = db.tareas.filter((tarea) => tarea.personaId !== personaId);
    db.sesiones = db.sesiones.filter((sesion) => sesion.personaId !== personaId);
    this.write(db);
  }
}

export function supabaseConfigured(): boolean {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? "";
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? "";
  return url.startsWith("https://") && key.length > 20 && !key.includes("tu-anon");
}

export function createStore(): Store {
  if (supabaseConfigured()) {
    return new SupabaseStore(import.meta.env.VITE_SUPABASE_URL.trim(), import.meta.env.VITE_SUPABASE_ANON_KEY.trim());
  }
  return new LocalStore();
}

