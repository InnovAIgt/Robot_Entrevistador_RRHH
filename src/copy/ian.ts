/**
 * Voz de IAn y colores de la entrevista.
 * No es una llamada a un modelo: el texto sale de estas constantes.
 * Voseo centroamericano, frases cortas, cálido, un emoji de vez en cuando.
 */
export const IAN_PERSONA =
  "Entrevistador de Recursos Humanos de RED Intelfon. Habla de vos, corto y cálido, con un emoji solo de vez en cuando. Nunca en inglés.";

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
  visor: "#07111F",
  card: "#F7F8FC",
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
  bienvenida: "¡Hola! Soy IAn, el entrevistador de Recursos Humanos de RED Intelfon 💛",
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
    `No te tengo en la lista de ${sede} todavía, ${nombre}, y está bien 💛 Te anoto. ¿En qué departamento trabajás?`,
  noSos: (nombre: string) => `Va, ${nombre}. Te anoto como persona nueva. ¿En qué departamento trabajás?`,
  phDepartamento: "Tu departamento",
  preguntarCargo: "Gracias. ¿Cuál es tu cargo?",
  phCargo: "Tu cargo",
  opcionNo: "No logré ubicar esa opción. Probá otra vez.",
  gusto: (nombre: string) => `Qué gusto, ${nombre}.`,
  quedaste: (nombre: string, area: string, cargo: string) =>
    `Listo, ${nombre}. Ya quedaste en ${area}, como ${cargo}.`,
  preguntaTareaPropia: "¿Cuál es una tarea de tu día o de tu semana?",
  preguntaTareaJefe:
    "Primero una tarea tuya. Al final vemos a tu equipo. ¿Cómo la llamarías?",
  phTarea: "El nombre de la tarea",
  tareaCorta: "Decime el nombre, aunque sea corto.",
  decimeNombre: "Decime el nombre de la tarea.",
  primerPaso: (tarea: string) => `Vamos a abrir «${tarea}». ¿Cuál es el primer paso?`,
  siguientePaso: "Anotado. ¿Qué sigue? Si ya no hay más, decí «listo».",
  unPaso: (tarea: string) => `Aunque sea en una frase: ¿cómo empezás «${tarea}»? Si de verdad no tiene pasos, decí «listo» otra vez.`,
  phPaso: "Un paso concreto",
  listo: "Listo",
  pasosAlcanzan: (tarea: string) => `Con esos pasos alcanza. ¿Con qué herramienta hacés «${tarea}»?`,
  queHerramienta: (tarea: string) => `¿Con qué herramienta hacés «${tarea}»? Un sistema, Excel, el teléfono…`,
  phHerramienta: "La herramienta, o ninguna",
  ninguna: "Ninguna",
  pasoHerramienta: (nombre: string) => `Herramienta: ${nombre}`,
  cuantoTiempo: (tarea: string) => `¿Cuánto tiempo te lleva «${tarea}» cada vez?`,
  phTiempo: "Por ejemplo: 20 minutos",
  cadaCuanto: (tarea: string) => `¿Cada cuánto hacés «${tarea}»?`,
  phFrecuencia: "Diaria, semanal, mensual o eventual",
  comoSentis: (tarea: string) => `¿Cómo te sentís haciendo «${tarea}»? Sé franco.`,
  phSentir: "Me gusta, me estresa…",
  otraTarea: "Quedó registrada. ¿Hay otra tarea tuya? Si ya está, decí «ya terminé».",
  otraDelEquipo: "Quedó registrada. ¿Hay otra del equipo? Si ya está, decí «ya terminé».",
  phOtra: "Otra tarea, o «ya terminé»",
  yaTermine: "Ya terminé",
  hayOtra: "Sí, hay otra",
  comoSeLlama: "Dale. ¿Cómo se llama esa tarea?",
  cerrarVacio: "Todavía no anoté ninguna. ¿Cerramos así? Decí «confirmo», o contame la primera.",
  phConfirmo: "Confirmo, o el nombre de la tarea",
  confirmo: "Confirmo",
  quieroAnotar: "Quiero anotar una",
  ahoraEquipo: (equipo: string) =>
    `Con lo tuyo cerramos. Ahora tu equipo: ${equipo}. ¿Qué tarea de ellos dejamos? Si no hay más, decí «ya terminé».`,
  phEquipo: "Tarea del equipo, o «ya terminé»",
  gracias: (nombre: string, cantidad: number) =>
    `Gracias, ${nombre}. Guardé ${cantidad} ${cantidad === 1 ? "tarea" : "tareas"}. Que te vaya muy bien 💛`,
  yaGuardada: "La entrevista ya quedó guardada. Si querés hacer otra, recargá la página.",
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
