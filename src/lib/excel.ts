import writeXlsxFile from "write-excel-file";
import type { Persona, Tarea } from "../types";
import { sedeLabel } from "./text";

type ExcelRow = {
  sede: string;
  cargo: string;
  nombre: string;
  tareas: string;
  periodicidad: string;
  duracion: string;
  pasos: string;
  sentimiento: string;
  area: string;
};

const schema = [
  { column: "Sede", type: String, value: (row: ExcelRow) => row.sede, width: 16 },
  { column: "Cargo", type: String, value: (row: ExcelRow) => row.cargo, width: 38 },
  { column: "Nombre", type: String, value: (row: ExcelRow) => row.nombre, width: 34 },
  { column: "Lista de tareas", type: String, value: (row: ExcelRow) => row.tareas, width: 42 },
  { column: "Periodicidad", type: String, value: (row: ExcelRow) => row.periodicidad, width: 24 },
  { column: "Duración", type: String, value: (row: ExcelRow) => row.duracion, width: 18 },
  { column: "Pasos", type: String, value: (row: ExcelRow) => row.pasos, width: 56 },
  { column: "Sentimiento", type: String, value: (row: ExcelRow) => row.sentimiento, width: 22 },
  { column: "Área", type: String, value: (row: ExcelRow) => row.area, width: 28 },
];

function pasosTexto(pasos: string[]): string {
  return pasos.map((paso, index) => `${index + 1}. ${paso}`).join("\n");
}

export async function exportExcel(personas: Persona[], tareas: Tarea[], fileName?: string): Promise<void> {
  const ordered = [...personas].sort((a, b) => a.sede.localeCompare(b.sede) || a.orden - b.orden || a.cargo.localeCompare(b.cargo));
  const rows: ExcelRow[] = [];
  for (const person of ordered) {
    const own = tareas
      .filter((task) => task.personaId === person.id)
      .sort((a, b) => a.orden - b.orden);
    const base = {
      sede: sedeLabel(person.sede),
      cargo: person.cargo,
      nombre: person.nombre ?? "",
      area: person.area,
    };
    if (own.length === 0) {
      rows.push({ ...base, tareas: "", periodicidad: "", duracion: "", pasos: "", sentimiento: "" });
      continue;
    }
    for (const task of own) {
      const titulo = task.alcance === "equipo" ? `Equipo: ${task.nombre}` : task.nombre;
      rows.push({
        ...base,
        tareas: titulo,
        periodicidad: task.periodicidad,
        duracion: task.duracion,
        pasos: pasosTexto(task.pasos),
        sentimiento: task.sentimiento,
      });
    }
  }
  const stamp = new Date().toISOString().slice(0, 10);
  await writeXlsxFile(rows, {
    schema,
    fileName: fileName ?? `entrevistas-rrhh-${stamp}.xlsx`,
    sheet: "Tareas",
    fontFamily: "Calibri",
    fontSize: 11,
  });
}
