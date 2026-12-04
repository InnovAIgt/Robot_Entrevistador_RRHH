export type Sede = "sv" | "gt";
export type Origen = "organigrama" | "entrevista";
export type EstadoSesion = "en_curso" | "completada";
export type Alcance = "propia" | "equipo";

export type Persona = {
  id: string;
  sede: Sede;
  nombre: string | null;
  cargo: string;
  area: string;
  email: string | null;
  managerId: string | null;
  reportaATexto: string | null;
  origen: Origen;
  orden: number;
};

export type Sesion = {
  id: string;
  sede: Sede;
  personaId: string;
  estado: EstadoSesion;
  iniciadaEn: string;
  cerradaEn: string | null;
};

export type Mensaje = {
  id: string;
  sesionId: string;
  sede: Sede;
  personaId: string;
  rol: "robot" | "persona";
  texto: string;
  creadoEn: string;
};

export type Perfil = "colaborador" | "jefe_area" | "gerente" | "director";

export type Tarea = {
  id: string;
  sesionId: string;
  sede: Sede;
  personaId: string;
  nombre: string;
  pasos: string[];
  duracion: string;
  periodicidad: string;
  sentimiento: string;
  alcance: Alcance;
  orden: number;
  creadoEn: string;
  herramientas: string;
  verificacion: string;
  fuente: string;
  comentario: string;
  perfil: string;
  jefe: string;
};

export type EntrevistaEstado = "completada" | "en_curso" | "pendiente";
