import type { EntrevistaEstado, Persona, Sesion } from "../types";
import { colgarEnOrganigrama, personaStatusLabel } from "../lib/text";

function seatMeta(person: Persona): string {
  const base = person.reportaATexto ? `Reporta a ${person.reportaATexto}` : person.area;
  return person.origen === "entrevista" ? `${base} · Sumada en la entrevista` : base;
}

function statusOf(personaId: string, sesiones: Sesion[]): EntrevistaEstado {
  const own = sesiones.filter((sesion) => sesion.personaId === personaId);
  if (own.some((sesion) => sesion.estado === "completada")) return "completada";
  if (own.some((sesion) => sesion.estado === "en_curso")) return "en_curso";
  return "pendiente";
}

function OrgNode({
  person,
  childrenByManager,
  sesiones,
  onSelect,
}: {
  person: Persona;
  childrenByManager: Map<string, Persona[]>;
  sesiones: Sesion[];
  onSelect: (person: Persona) => void;
}) {
  const kids = childrenByManager.get(person.id) ?? [];
  const status = statusOf(person.id, sesiones);
  return (
    <li>
      <button type="button" className={`seat status-${status} ${person.nombre ? "named" : "vacant"}`} onClick={() => onSelect(person)}>
        <span className="seat-status">{personaStatusLabel(status)}</span>
        <strong>{person.nombre ?? "Plaza sin nombre"}</strong>
        <em>{person.cargo}</em>
        <small>{seatMeta(person)}</small>
      </button>
      {kids.length > 0 && (
        <ul>
          {kids.map((kid) => (
            <OrgNode key={kid.id} person={kid} childrenByManager={childrenByManager} sesiones={sesiones} onSelect={onSelect} />
          ))}
        </ul>
      )}
    </li>
  );
}

export function OrgChart({
  people,
  sesiones,
  onSelect,
}: {
  people: Persona[];
  sesiones: Sesion[];
  onSelect: (person: Persona) => void;
}) {
  const placed = colgarEnOrganigrama(people);
  const ids = new Set(placed.map((person) => person.id));
  const childrenByManager = new Map<string, Persona[]>();
  const roots: Persona[] = [];
  const loose: Persona[] = [];
  for (const person of [...placed].sort((a, b) => a.orden - b.orden)) {
    if (person.managerId && ids.has(person.managerId)) {
      const list = childrenByManager.get(person.managerId) ?? [];
      list.push(person);
      childrenByManager.set(person.managerId, list);
    } else if (!person.managerId) roots.push(person);
    else loose.push(person);
  }

  return (
    <div className="org-scroll">
      {roots.map((root) => (
        <ul className="org-tree" key={root.id}>
          <OrgNode person={root} childrenByManager={childrenByManager} sesiones={sesiones} onSelect={onSelect} />
        </ul>
      ))}
      {loose.length > 0 && (
        <div className="loose">
          <h3>Sin ubicar en el árbol</h3>
          <div className="loose-grid">
            {loose.map((person) => (
              <button key={person.id} type="button" className="seat named" onClick={() => onSelect(person)}>
                <strong>{person.nombre ?? "Plaza sin nombre"}</strong>
                <em>{person.cargo}</em>
                <small>{seatMeta(person)}</small>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
