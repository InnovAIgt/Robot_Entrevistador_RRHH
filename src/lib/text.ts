import type { Persona, Sede } from "../types";

export function norm(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tidyName(value: string): string {
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (!cleaned) return cleaned;
  if (cleaned !== cleaned.toLowerCase() && cleaned !== cleaned.toUpperCase()) return cleaned;
  return cleaned
    .toLowerCase()
    .replace(/(^|[\s-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

export function sedeLabel(sede: Sede): string {
  return sede === "sv" ? "El Salvador" : "Guatemala";
}

export function parseSede(value: string): Sede | null {
  const n = norm(value);
  if (!n) return null;
  if (n === "sv" || n === "es" || n.includes("salvador")) return "sv";
  if (n === "gt" || n.includes("guate") || n.includes("guatemala")) return "gt";
  return null;
}

export function areasOf(personas: Persona[], sede: Sede): string[] {
  const seen = new Set<string>();
  const areas: string[] = [];
  for (const person of personas.filter((item) => item.sede === sede).sort((a, b) => a.orden - b.orden)) {
    if (seen.has(person.area)) continue;
    seen.add(person.area);
    areas.push(person.area);
  }
  return areas;
}

const AREA_ALIASES: Array<{ key: string; options: string[] }> = [
  { key: "servicio al cliente", options: ["Servicio al Cliente"] },
  { key: "recursos humanos", options: ["Recursos Humanos"] },
  { key: "rrhh", options: ["Recursos Humanos"] },
  { key: "comercial y marketing", options: ["Comercial y Marketing"] },
  { key: "area comercial", options: ["Área Comercial", "Ventas"] },
  { key: "it y soporte tecnico", options: ["IT y Soporte Técnico"] },
  { key: "direccion general", options: ["Dirección General"] },
  { key: "contabilidad", options: ["Contabilidad", "Finanzas"] },
  { key: "finanzas", options: ["Finanzas", "Contabilidad"] },
  { key: "activaciones", options: ["Activaciones", "Bodega"] },
  { key: "marketing", options: ["Marketing"] },
  { key: "tecnicos", options: ["Técnicos", "IT y Soporte Técnico"] },
  { key: "tecnico", options: ["Técnicos", "IT y Soporte Técnico"] },
  { key: "ventas", options: ["Ventas", "Área Comercial"] },
  { key: "cobros", options: ["Cobros", "Legal, Cobros y Servicios"] },
  { key: "legal", options: ["Legal", "Legal, Cobros y Servicios"] },
  { key: "bodega", options: ["Bodega"] },
  { key: "operaciones", options: ["Operaciones"] },
].sort((a, b) => b.key.length - a.key.length);

export function canonicalArea(value: string, areas: string[]): string {
  const n = norm(value);
  const exact = areas.find((area) => norm(area) === n);
  if (exact) return exact;
  for (const alias of AREA_ALIASES) {
    if (n === alias.key || n.includes(alias.key)) {
      const hit = alias.options
        .map((option) => areas.find((area) => norm(area) === norm(option)))
        .find(Boolean);
      if (hit) return hit;
    }
  }
  return tidyName(value);
}

export function directs(personas: Persona[], managerId: string): Persona[] {
  return personas.filter((person) => person.managerId === managerId).sort((a, b) => a.orden - b.orden);
}

export function anclaDeArea(personas: Persona[], sede: Sede, area: string, excludeId?: string): string | null {
  const na = norm(area);
  const base = personas.filter((person) => person.id !== excludeId && person.nombre);
  if (!na) return base.find((person) => person.sede === sede && !person.managerId)?.id ?? null;
  const misma = base.filter((person) => person.sede === sede && norm(person.area) === na);
  const pool = misma.length > 0 ? misma : base.filter((person) => person.sede === sede && norm(person.area).includes(na));
  if (pool.length === 0) return base.find((person) => person.sede === sede && !person.managerId)?.id ?? null;
  const ranked = pool
    .map((person) => ({ person, n: directs(personas, person.id).length }))
    .sort((a, b) => b.n - a.n || a.person.orden - b.person.orden);
  return (ranked.find((item) => item.n > 0) ?? ranked[0]).person.id;
}

export function colgarEnOrganigrama(personas: Persona[]): Persona[] {
  const ids = new Set(personas.map((person) => person.id));
  return personas.map((person) => {
    if (person.managerId && ids.has(person.managerId)) return person;
    if (person.origen !== "entrevista") return person;
    const ancla = anclaDeArea(personas, person.sede, person.area, person.id);
    if (!ancla || ancla === person.id) return person;
    return { ...person, managerId: ancla };
  });
}

function joinSpanish(parts: string[]): string {
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0];
  return `${parts.slice(0, -1).join(", ")} y ${parts[parts.length - 1]}`;
}

export function describeReports(reports: Persona[]): string {
  const groups = new Map<string, Persona[]>();
  for (const person of reports) {
    const list = groups.get(person.cargo) ?? [];
    list.push(person);
    groups.set(person.cargo, list);
  }
  const parts: string[] = [];
  for (const [cargo, people] of groups) {
    const named = people.filter((person) => person.nombre);
    const unnamed = people.length - named.length;
    if (people.length === 1 && named.length === 1) {
      parts.push(`${named[0].nombre} (${cargo})`);
    } else if (named.length === 0) {
      parts.push(
        people.length === 1 ? `${cargo} (sin nombre todavía)` : `${people.length} plazas de ${cargo} (sin nombre todavía)`,
      );
    } else if (unnamed === 0) {
      parts.push(`${named.map((person) => person.nombre).join(", ")} (${cargo})`);
    } else {
      parts.push(
        `${named.map((person) => person.nombre).join(", ")} y ${unnamed} plaza${unnamed > 1 ? "s" : ""} de ${cargo} sin nombre`,
      );
    }
  }
  return joinSpanish(parts);
}

export type NameMatch = { person: Persona; exact: boolean };

export function matchPersonas(query: string, personas: Persona[]): NameMatch[] {
  const q = norm(query);
  const qTokens = q.split(" ").filter((token) => token.length > 1);
  if (q.length < 2 || qTokens.length === 0) return [];
  const scored: Array<NameMatch & { score: number }> = [];
  for (const person of personas) {
    if (!person.nombre) continue;
    const name = norm(person.nombre);
    const nameTokens = name.split(" ");
    if (name === q) {
      scored.push({ person, exact: true, score: 100 });
      continue;
    }
    if (qTokens.length === 1) {
      const token = qTokens[0];
      if (token.length >= 3 && nameTokens.includes(token)) scored.push({ person, exact: false, score: 50 });
      continue;
    }
    if (qTokens.every((token) => nameTokens.includes(token))) {
      scored.push({ person, exact: false, score: 80 + qTokens.length });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  if (scored.length === 0) return [];
  const top = scored[0].score;
  return scored.filter((item) => item.score >= top - 5 && item.score >= 50).map(({ person, exact }) => ({ person, exact }));
}

export function isExact(value: string, phrases: string[]): boolean {
  return phrases.includes(norm(value));
}

export function isYes(value: string): boolean {
  return isExact(value, [
    "si",
    "sii",
    "si soy yo",
    "correcto",
    "exacto",
    "soy yo",
    "asi es",
    "claro",
    "afirmativo",
    "ese soy",
    "esa soy",
    "confirmo",
  ]);
}

export function isNo(value: string): boolean {
  return isExact(value, ["no", "nop", "ninguno", "ninguna", "no soy", "no soy yo", "negativo"]);
}

export function isUnknownManager(value: string): boolean {
  return isExact(value, ["no se", "no se quien", "no aplica", "nadie", "n a", "na", "ninguno", "ninguna", "no tengo", "no tengo jefe"]);
}

export function leadingYes(value: string): { rest: string } | null {
  const trimmed = value.trim();
  const n = norm(trimmed);
  if (["si", "sii", "ok", "hay otra", "otra", "si hay otra", "claro"].includes(n)) return { rest: "" };
  const match = trimmed.match(/^(s[ií]|ok|claro|correcto)\b[,.:]?\s*(.*)$/i);
  if (!match) return null;
  return { rest: match[2].trim() };
}

const FILLER_WORDS = new Set(["va", "vaya", "fijate", "pues", "entonces"]);

const LEADING_ROLES = [
  ["yo", "soy"],
  ["me", "llamo"],
  ["mi", "nombre", "es"],
  ["trabajo", "como"],
  ["me", "desempeno", "como"],
  ["mi", "cargo", "es"],
  ["el", "cargo", "es"],
  ["mi", "puesto", "es"],
  ["el", "puesto", "es"],
  ["tengo", "que"],
  ["hay", "que"],
  ["soy"],
  ["debo"],
];

function tokensOf(value: string): string[] {
  return value
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((word) => word.replace(/^[,.;:¿¡]+|[,.;:!?]+$/g, ""))
    .filter(Boolean);
}

function dropFillers(words: string[]): string[] {
  const kept: string[] = [];
  for (let index = 0; index < words.length; index += 1) {
    const current = norm(words[index]);
    const next = words[index + 1] ? norm(words[index + 1]) : "";
    if (current === "o" && next === "sea") {
      index += 1;
      continue;
    }
    if (current === "fijate" && next === "que") {
      index += 1;
      continue;
    }
    if (FILLER_WORDS.has(current)) continue;
    kept.push(words[index]);
  }
  return kept;
}

function stripLeadingRoles(words: string[]): string[] {
  let rest = words;
  let removed = true;
  while (removed && rest.length > 0) {
    removed = false;
    for (const prefix of LEADING_ROLES) {
      const head = rest.slice(0, prefix.length).map((word) => norm(word));
      if (head.length === prefix.length && head.every((word, index) => word === prefix[index])) {
        rest = rest.slice(prefix.length);
        removed = true;
        break;
      }
    }
  }
  return rest;
}

function phraseCase(value: string): string {
  const words = value
    .toLocaleLowerCase("es")
    .split(" ")
    .filter(Boolean)
    .map((word) => (["rrhh", "rh", "it", "sac"].includes(norm(word)) ? word.toLocaleUpperCase("es") : word));
  if (words.length === 0) return "";
  words[0] = words[0].charAt(0).toLocaleUpperCase("es") + words[0].slice(1);
  return words.join(" ");
}

export function withoutFillers(value: string): string {
  return dropFillers(tokensOf(value)).join(" ");
}

export function cleanPhrase(value: string): string {
  return phraseCase(withoutFillers(value));
}

export function extractCargo(value: string): string {
  return phraseCase(stripLeadingRoles(dropFillers(tokensOf(value))).join(" "));
}

export function extractPersonName(value: string): string {
  const words = stripLeadingRoles(dropFillers(tokensOf(value)));
  return tidyName(words.join(" "));
}

export function extractTasks(value: string): string[] {
  const chunks = value.split(/\s*(?:,|;|\n+)\s*/).flatMap((part) => {
    const bits = part
      .split(/\s+y\s+/i)
      .map((bit) => bit.trim())
      .filter(Boolean);
    if (bits.length > 1 && bits.every((bit) => bit.split(/\s+/).length >= 2)) return bits;
    return part.trim() ? [part.trim()] : [];
  });
  const names: string[] = [];
  for (const chunk of chunks) {
    const name = extractCargo(chunk);
    if (name.length < 2 || names.some((item) => norm(item) === norm(name))) continue;
    names.push(name);
  }
  return names;
}

export function splitSteps(value: string): string[] {
  return value
    .split(/\n+|;\s+|\.\s+|\s+(?=\d+[.)]\s)/)
    .map((part) => cleanPhrase(part.replace(/^\d+[.)\-]\s*/, "")))
    .filter((part) => part.length > 0);
}

export function personaStatusLabel(status: "completada" | "en_curso" | "pendiente"): string {
  if (status === "completada") return "Entrevistada";
  if (status === "en_curso") return "En curso";
  return "Pendiente";
}
