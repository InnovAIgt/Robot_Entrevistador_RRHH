import raw from "./orgSeed.json";
import type { Origen, Persona, Sede } from "../types";

type RawSeed = {
  id: string;
  sede: Sede;
  nombre: string | null;
  cargo: string;
  area: string;
  email: string | null;
  managerId: string | null;
  reportaATexto?: string | null;
  orden: number;
};

export const ORG_SEED: Persona[] = (raw as RawSeed[]).map((row) => ({
  id: row.id,
  sede: row.sede,
  nombre: row.nombre,
  cargo: row.cargo,
  area: row.area,
  email: row.email,
  managerId: row.managerId,
  reportaATexto: row.reportaATexto ?? null,
  origen: "organigrama" satisfies Origen,
  orden: row.orden,
}));
