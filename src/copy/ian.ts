/**
 * Voz de IAn y colores de la entrevista.
 * No es una llamada a un modelo: el texto sale de estas constantes.
 * Voseo centroamericano, frases cortas y cálidas, sin emojis.
 */
export const IAN_PERSONA =
  "Entrevistador de Recursos Humanos de RED Intelfon. Habla de vos, corto y cálido, sin emojis y nunca en inglés.";

export const ROBOT_NAME = "IAn";

export const ACCESO_ADMIN = {
  usuario: "admin",
  clave: "1234",
} as const;

export const ADMIN_SESION = "rrhh_admin_ok";

export const PALETTE = {
  red: "#D4001A",
  redDeep: "#9A0014",
  redSoft: "#FFD5DE",
  navy: "#0B1F4D",
  navyDeep: "#04122B",
  blue: "#16356F",
  cream: "#F4F7FF",
  warm: "#FFF1F6",
  ink: "#0B1F4D",
  muted: "#5C6B80",
  pink: "#FF7AB6",
  white: "#FFFFFF",
  gray: "#E3E6EE",
  visor: "#1A0A16",
  card: "#F7F8FC",
  cyan: "#01EDFA",
  page: "#F4F5F7",
  glow: "#5CFAFF",
  outline: "#240C22",
} as const;

export type ModoConversacion = "ambos-hablan" | "ian-habla" | "ian-escribe" | "chat";

export const MODOS: Array<{ id: ModoConversacion; titulo: string; detalle: string }> = [
  { id: "ambos-hablan", titulo: "Hablemos", detalle: "Yo te hablo y vos me hablás." },
  { id: "ian-habla", titulo: "Yo hablo, vos escribís", detalle: "Te leo la pregunta y vos me escribís." },
  { id: "ian-escribe", titulo: "Yo escribo, vos me hablás por audio", detalle: "Leés la pregunta y me respondés con la voz." },
  { id: "chat", titulo: "Chat", detalle: "Los dos escribimos." },
];

export const FRECUENCIAS = ["Diaria", "Semanal", "Mensual", "Eventual"] as const;

export const SENTIMIENTOS = ["Me gusta", "Me motiva", "Es rutinaria", "Me estresa", "Es pesada", "Depende del día"] as const;

export const PROGRESO = [
  { id: "welcome", label: "Hola" },
  { id: "mode", label: "Modo" },
  { id: "sede", label: "Sede" },
  { id: "identify", label: "Vos" },
  { id: "interview", label: "Tareas" },
  { id: "close", label: "Cierre" },
] as const;

export const COPY = {
  bienvenida: "¡Hola! Soy IAn, el entrevistador de Recursos Humanos de RED Intelfon",
  empecemos: "Empecemos",
  comoConversamos: "¿Cómo querés que conversemos?",
  cambiarModo: "Cambiar el modo",
  acceder: "Acceder",
  usuario: "Usuario",
  clave: "Clave",
  entrar: "Entrar",
  accesoMal: "El usuario o la clave no coinciden.",
  volverEntrevista: "Volver a la entrevista",
  logo: "RED",
  sedePregunta: "¿En qué sede trabajás?",
  salvador: "El Salvador",
  guatemala: "Guatemala",
  sedeNo: "Decime si es El Salvador o Guatemala.",
  preguntarNombre: (sede: string) => `Qué lindo, ${sede}. ¿Cómo te llamás?`,
  phNombre: "Tu nombre y apellido",
  phElegir: "Número o nombre",
  confirmar: (nombre: string, area: string) => `¿Sos ${nombre}, de ${area}?`,
  confirmarVarios: "Encontré a varias personas. ¿Cuál sos?",
  siSoy: "Sí, soy yo",
  noSoy: "No soy yo",
  ninguno: "Ninguno",
  noEncontrado: (nombre: string, sede: string) =>
    `No te tengo en la lista de ${sede} todavía, ${nombre}, y está bien. Te anoto. ¿En qué departamento trabajás?`,
  noSos: (nombre: string) => `Va, ${nombre}. Te anoto como persona nueva. ¿En qué departamento trabajás?`,
  phDepartamento: "Tu departamento",
  preguntarCargo: "Gracias. ¿Y cuál es tu cargo?",
  phCargo: "Tu cargo",
  opcionNo: "No logré ubicar esa opción. Probá otra vez.",
  gusto: (nombre: string) => `Qué gusto, ${nombre}.`,
  quedaste: (nombre: string, area: string, cargo: string) =>
    `Listo, ${nombre}. Ya quedaste en ${area}, como ${cargo}.`,
  preguntaTareaPropia: "¿Cuál es una tarea de tu día o de tu semana?",
  preguntaTareaJefe: "Contame una tarea tuya. ¿Cómo la llamarías?",
  phTarea: "El nombre de la tarea",
  tareaCorta: "Decime el nombre, aunque sea corto.",
  decimeNombre: "Decime el nombre de la tarea.",
  primerPaso: (tarea: string) => `Va, ${tarea}. ¿Por dónde empezás?`,
  siguientePaso: "Sigo con vos. ¿Qué viene después?",
  unPaso: (tarea: string) => `Aunque sea en una frase, ¿cómo empezás ${tarea}?`,
  phPaso: "Un paso concreto",
  listo: "Listo",
  pasosAlcanzan: (tarea: string) => `Con eso alcanza. ¿Con qué hacés ${tarea}?`,
  queHerramienta: (tarea: string) => `Bien. ¿Con qué hacés ${tarea}?`,
  phHerramienta: "La herramienta, o ninguna",
  ninguna: "Ninguna",
  pasoHerramienta: (nombre: string) => `Herramienta: ${nombre}`,
  cuantoTiempo: (tarea: string) => `Listo. ¿Cuánto te lleva ${tarea} cada vez?`,
  phTiempo: "Por ejemplo: 20 minutos",
  cadaCuanto: (tarea: string) => `Gracias. ¿Cada cuánto hacés ${tarea}?`,
  phFrecuencia: "Diaria, semanal, mensual o eventual",
  comoSentis: (tarea: string) => `Y eso, ¿cómo te cae hacer ${tarea}?`,
  phSentir: "Me gusta, me estresa…",
  cierrePregunta: "¿Tenés alguna otra tarea o algún comentario sobre tu trabajo?",
  cierre: "Quedó anotado. ¿Tenés alguna otra tarea o algún comentario sobre tu trabajo?",
  phOtra: "Sí, no, o contame",
  siCierre: "Sí",
  noCierre: "No",
  comoSeLlama: "Dale. ¿Cómo se llama?",
  cerrarVacio: "Todavía no anoté ninguna. ¿Cerramos así, o me contás la primera?",
  phConfirmo: "Confirmo, o el nombre de la tarea",
  confirmo: "Confirmo",
  quieroAnotar: "Quiero anotar una",
  ahoraEquipo: (equipo: string) =>
    `Con lo tuyo cerramos. Ahora tu equipo: ${equipo}. ¿Qué tarea de ellos dejamos? Si no hay más, decí «ya terminé».`,
  phEquipo: "Tarea del equipo, o «ya terminé»",
  gracias: (nombre: string, _cantidad: number) =>
    `Gracias, ${nombre}. Tu entrevista quedó guardada. Ya podés irte.`,
  yaGuardada: "Tu entrevista ya quedó guardada. Ya podés irte.",
  sesionPerdida: "Se perdió la sesión. Volvé a empezar.",
  noEscuche: "No te escuché bien.",
  resumen: "Así quedó tu día",
  etiquetaTarea: "Tarea",
  etiquetaCuando: "Cada cuánto",
  etiquetaTiempo: "Tiempo",
  etiquetaSentir: "Cómo se siente",
  etiquetaPasos: "Pasos",
  equipo: "Equipo",
  tareaNumero: (n: number) => `Tarea ${n}`,
  enviar: "Enviar",
  hablar: "Hablar",
  detener: "Detener",
  escuchando: "Te escucho",
  oyendo: "Estoy oyendo:",
  corregi: "Revisá el texto y, si hace falta, corregilo antes de enviar.",
  sinMicrofono: "En este navegador no puedo oírte. Escribime la respuesta.",
  microfonoNegado: "No me diste permiso al micrófono. Podés escribirme.",
  microfonoFallo: "No pude usar el micrófono. Escribime la respuesta.",
  cargando: "Estoy trayendo el organigrama…",
  modoLocal: "Por ahora guardo en este navegador. Con la llave de Supabase, queda en la base.",
  enter: "Enter envía. Shift+Enter baja de línea.",
  cerrarAjustes: "Cerrar",
  vozDe: "IAn",
};
