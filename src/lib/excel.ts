import writeXlsxFile from "write-excel-file";
import type { Cell } from "write-excel-file";
import { etiquetaPerfil, perfilDe } from "./interview";
import { sedeLabel } from "./text";
import type { Persona, Tarea } from "../types";

const ROJO = "#D4001A";
const AZUL = "#0B1F4D";
const TINTA = "#142033";
const LINEA = "#D9DEE8";
const FONDO = "#F4F7FF";
const BLANCO = "#FFFFFF";

export type FilaTarea = {
  sede: string;
  nombre: string;
  cargo: string;
  area: string;
  jefe: string;
  perfil: string;
  tarea: string;
  pasos: string;
  herramientas: string;
  verificacion: string;
  tiempo: string;
  periodicidad: string;
  sentimiento: string;
  fuente: string;
  comentario: string;
};

const COLUMNAS: Array<{ titulo: string; ancho: number; campo: keyof FilaTarea }> = [
  { titulo: "Sede", ancho: 16, campo: "sede" },
  { titulo: "Nombre", ancho: 34, campo: "nombre" },
  { titulo: "Cargo", ancho: 36, campo: "cargo" },
  { titulo: "Área", ancho: 26, campo: "area" },
  { titulo: "Jefe", ancho: 32, campo: "jefe" },
  { titulo: "Perfil", ancho: 18, campo: "perfil" },
  { titulo: "Tarea", ancho: 34, campo: "tarea" },
  { titulo: "Pasos", ancho: 52, campo: "pasos" },
  { titulo: "Herramientas", ancho: 28, campo: "herramientas" },
  { titulo: "Verificación", ancho: 32, campo: "verificacion" },
  { titulo: "Tiempo", ancho: 16, campo: "tiempo" },
  { titulo: "Periodicidad", ancho: 16, campo: "periodicidad" },
  { titulo: "Sentimiento", ancho: 20, campo: "sentimiento" },
  { titulo: "Fuente", ancho: 36, campo: "fuente" },
  { titulo: "Comentarios", ancho: 36, campo: "comentario" },
];

function pasosTexto(pasos: string[]): string {
  return pasos.map((paso, index) => `${index + 1}. ${paso}`).join("\n");
}

function jefeDe(person: Persona, personas: Persona[], task?: Tarea): string {
  if (task?.jefe) return task.jefe;
  if (person.reportaATexto) return person.reportaATexto;
  const boss = personas.find((item) => item.id === person.managerId);
  return boss?.nombre || boss?.cargo || "";
}

function filaBase(person: Persona, personas: Persona[], task?: Tarea): FilaTarea {
  return {
    sede: sedeLabel(person.sede),
    nombre: person.nombre ?? "Plaza sin nombre",
    cargo: person.cargo,
    area: person.area,
    jefe: jefeDe(person, personas, task),
    perfil: task?.perfil || etiquetaPerfil(perfilDe(person, personas)),
    tarea: task ? (task.alcance === "equipo" ? `Equipo: ${task.nombre}` : task.nombre) : "",
    pasos: task ? pasosTexto(task.pasos) : "",
    herramientas: task?.herramientas ?? "",
    verificacion: task?.verificacion ?? "",
    tiempo: task?.duracion ?? "",
    periodicidad: task?.periodicidad ?? "",
    sentimiento: task?.sentimiento ?? "",
    fuente: task?.fuente || (task?.alcance === "equipo" ? "Equipo" : ""),
    comentario: task?.comentario ?? "",
  };
}

export function filasDeTareas(personas: Persona[], tareas: Tarea[]): FilaTarea[] {
  const ordenadas = [...personas].sort(
    (a, b) =>
      sedeLabel(a.sede).localeCompare(sedeLabel(b.sede), "es") ||
      (a.nombre ?? "").localeCompare(b.nombre ?? "", "es") ||
      a.cargo.localeCompare(b.cargo, "es"),
  );
  const filas: FilaTarea[] = [];
  const vistos = new Set<string>();
  for (const person of ordenadas) {
    vistos.add(person.id);
    const propias = tareas.filter((task) => task.personaId === person.id).sort((a, b) => a.orden - b.orden);
    if (propias.length === 0) {
      filas.push(filaBase(person, personas));
      continue;
    }
    for (const task of propias) filas.push(filaBase(person, personas, task));
  }
  const sueltas = tareas
    .filter((task) => !vistos.has(task.personaId))
    .sort((a, b) => a.sede.localeCompare(b.sede) || a.orden - b.orden);
  for (const task of sueltas) {
    filas.push({
      sede: sedeLabel(task.sede),
      nombre: "",
      cargo: "",
      area: "",
      jefe: task.jefe ?? "",
      perfil: task.perfil ?? "",
      tarea: task.alcance === "equipo" ? `Equipo: ${task.nombre}` : task.nombre,
      pasos: pasosTexto(task.pasos),
      herramientas: task.herramientas ?? "",
      verificacion: task.verificacion ?? "",
      tiempo: task.duracion ?? "",
      periodicidad: task.periodicidad ?? "",
      sentimiento: task.sentimiento ?? "",
      fuente: task.fuente || (task.alcance === "equipo" ? "Equipo" : ""),
      comentario: task.comentario ?? "",
    });
  }
  return filas;
}

function celda(valor: string, extra: Partial<Cell> = {}): Cell {
  return {
    value: valor,
    type: String,
    fontFamily: "Calibri",
    fontSize: 11,
    color: TINTA,
    alignVertical: "top",
    wrap: true,
    borderColor: LINEA,
    borderStyle: "thin",
    ...extra,
  };
}

function hoja(filas: FilaTarea[]): Cell[][] {
  const ancho = COLUMNAS.length;
  const titulo: Cell[] = [
    celda("", {
      backgroundColor: AZUL,
      alignVertical: "center",
      height: 64,
      borderColor: AZUL,
    }),
    celda("RED Intelfon\nLevantamiento de tareas", {
      fontWeight: "bold",
      fontSize: 18,
      color: BLANCO,
      backgroundColor: AZUL,
      alignVertical: "center",
      span: ancho - 1,
      borderColor: AZUL,
    }),
  ];
  const franja: Cell[] = [
    celda("", {
      backgroundColor: ROJO,
      height: 8,
      span: ancho,
      borderColor: ROJO,
    }),
  ];
  const encabezado = COLUMNAS.map((columna) =>
    celda(columna.titulo, {
      fontWeight: "bold",
      color: BLANCO,
      backgroundColor: AZUL,
      alignVertical: "center",
      height: 22,
      borderColor: AZUL,
    }),
  );
  let persona = "";
  let grupo = 0;
  const datos = filas.map((fila) => {
    const clave = `${fila.sede}|${fila.nombre}|${fila.cargo}`;
    if (clave !== persona) {
      persona = clave;
      grupo += 1;
    }
    const fondo = grupo % 2 === 0 ? FONDO : BLANCO;
    const alto = Math.min(78, 18 * Math.max(1, fila.pasos.split("\n").filter(Boolean).length));
    return COLUMNAS.map((columna) => celda(fila[columna.campo], { backgroundColor: fondo, height: alto }));
  });
  return [titulo, franja, encabezado, ...datos];
}

async function logo(): Promise<ArrayBuffer | null> {
  if (typeof fetch !== "function" || typeof document === "undefined") return null;
  try {
    const respuesta = await fetch("/logo-red.png");
    if (!respuesta.ok) return null;
    const original = await respuesta.blob();
    const bitmap = await createImageBitmap(original);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return await original.arrayBuffer();
    ctx.drawImage(bitmap, 0, 0);
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const px = frame.data;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i] < 24 && px[i + 1] < 24 && px[i + 2] < 24) px[i + 3] = 0;
    }
    ctx.putImageData(frame, 0, 0);
    const limpio = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    return limpio ? await limpio.arrayBuffer() : await original.arrayBuffer();
  } catch {
    return null;
  }
}

export async function exportExcel(personas: Persona[], tareas: Tarea[], fileName?: string): Promise<void> {
  const filas = filasDeTareas(personas, tareas);
  const imagen = await logo();
  const stamp = new Date().toISOString().slice(0, 10);
  await writeXlsxFile(hoja(filas), {
    columns: COLUMNAS.map((columna) => ({ width: columna.ancho })),
    fileName: fileName ?? `entrevistas-rrhh-${stamp}.xlsx`,
    sheet: "Tareas",
    fontFamily: "Calibri",
    fontSize: 11,
    stickyRowsCount: 3,
    ...(imagen
      ? {
          images: [
            {
              content: imagen,
              contentType: "image/png",
              width: 48,
              height: 48,
              dpi: 96,
              anchor: { row: 1, column: 1 },
              offsetX: 14,
              offsetY: 16,
              title: "RED",
              description: "Logo de RED Intelfon",
            },
          ],
        }
      : {}),
  });
}
