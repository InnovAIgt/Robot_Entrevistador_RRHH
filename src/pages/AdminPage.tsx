import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { GeneralTabla } from "../components/GeneralTabla";
import { OrgChart } from "../components/OrgChart";
import { ACCESO_ADMIN, ADMIN_SESION, COPY, ROBOT_NAME } from "../copy/ian";
import { useRrhh } from "../context";
import { colgarEnOrganigrama, describeReports, directs, personaStatusLabel, sedeLabel } from "../lib/text";
import type { EntrevistaEstado, Mensaje, Persona, Sede, Sesion, Tarea } from "../types";

function statusOf(personaId: string, sesiones: Sesion[]): EntrevistaEstado {
  const own = sesiones.filter((sesion) => sesion.personaId === personaId);
  if (own.some((sesion) => sesion.estado === "completada")) return "completada";
  if (own.some((sesion) => sesion.estado === "en_curso")) return "en_curso";
  return "pendiente";
}

function formatWhen(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("es-SV", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/El_Salvador",
  }).format(new Date(value));
}

function tally(people: Persona[], sesiones: Sesion[]) {
  let entrevistadas = 0;
  let pendientes = 0;
  let sinNombre = 0;
  let sumadas = 0;
  for (const person of people) {
    if (!person.nombre) sinNombre += 1;
    if (person.origen === "entrevista") sumadas += 1;
    if (statusOf(person.id, sesiones) === "completada") entrevistadas += 1;
    else pendientes += 1;
  }
  return { entrevistadas, pendientes, sinNombre, sumadas, total: people.length };
}

function fileStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

export function AdminPage() {
  const { store, personas, setPersonas, loading, error, reload, mode } = useRrhh();
  const [authed, setAuthed] = useState(() => sessionStorage.getItem(ADMIN_SESION) === "1");
  const [usuario, setUsuario] = useState("");
  const [clave, setClave] = useState("");
  const [passError, setPassError] = useState<string | null>(null);
  const [pestana, setPestana] = useState<"organigrama" | "general">("organigrama");
  const [sesiones, setSesiones] = useState<Sesion[]>([]);
  const [tareas, setTareas] = useState<Tarea[]>([]);
  const [selected, setSelected] = useState<Persona | null>(null);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);

  useEffect(() => {
    if (!authed || personas.length === 0) return;
    const placed = colgarEnOrganigrama(personas);
    const changed = placed.filter((person, index) => person.managerId !== personas[index]?.managerId);
    if (changed.length === 0) return;
    void (async () => {
      try {
        for (const person of changed) await store.upsertPersona(person);
        setPersonas(placed);
      } catch (cause) {
        setDetailError(cause instanceof Error ? cause.message : "No se pudo ubicar a la persona en el organigrama.");
      }
    })();
  }, [authed, personas, setPersonas, store]);

  useEffect(() => {
    if (!authed) return;
    void (async () => {
      try {
        const [nextSesiones, nextTareas] = await Promise.all([store.listSesiones(), store.listTareas()]);
        setSesiones(nextSesiones);
        setTareas(nextTareas);
      } catch (cause) {
        setDetailError(cause instanceof Error ? cause.message : "No se pudieron leer las entrevistas.");
      }
    })();
  }, [authed, store, personas]);

  useEffect(() => {
    if (!selected) return;
    void (async () => {
      try {
        setMensajes(await store.listMensajes(selected.id));
      } catch (cause) {
        setDetailError(cause instanceof Error ? cause.message : "No se pudo leer la transcripción.");
      }
    })();
  }, [selected, store]);

  const bySede = useMemo(
    () => ({
      sv: personas.filter((person) => person.sede === "sv"),
      gt: personas.filter((person) => person.sede === "gt"),
    }),
    [personas],
  );

  const boss = selected?.managerId ? personas.find((person) => person.id === selected.managerId) : null;
  const team = selected ? directs(personas, selected.id) : [];
  const ownTasks = selected ? tareas.filter((task) => task.personaId === selected.id) : [];
  const ownSessions = selected ? sesiones.filter((sesion) => sesion.personaId === selected.id) : [];

  async function download(people: Persona[], key: string, fileName: string) {
    setExporting(key);
    try {
      const { exportExcel } = await import("../lib/excel");
      await exportExcel(people, tareas, fileName);
    } finally {
      setExporting(null);
    }
  }

  if (!authed) {
    return (
      <main className="gate">
        <form
          className="gate-card"
          onSubmit={(event) => {
            event.preventDefault();
            if (usuario.trim() === ACCESO_ADMIN.usuario && clave === ACCESO_ADMIN.clave) {
              sessionStorage.setItem(ADMIN_SESION, "1");
              setAuthed(true);
              setPassError(null);
            } else setPassError(COPY.accesoMal);
          }}
        >
          <p className="eyebrow">Panel interno</p>
          <h1>Recursos Humanos</h1>
          <label>
            {COPY.usuario}
            <input value={usuario} onChange={(event) => setUsuario(event.target.value)} autoComplete="username" autoFocus />
          </label>
          <label>
            {COPY.clave}
            <input type="password" value={clave} onChange={(event) => setClave(event.target.value)} autoComplete="current-password" />
          </label>
          {passError && <p className="interim">{passError}</p>}
          <button type="submit" className="send">
            {COPY.entrar}
          </button>
          <Link to="/">{COPY.volverEntrevista}</Link>
        </form>
      </main>
    );
  }

  const countries: Sede[] = ["sv", "gt"];

  return (
    <main className="admin">
      <div className="admin-bar">
        <div>
          <p className="eyebrow">Organigramas</p>
          <h1>El Salvador y Guatemala</h1>
          <p className="quiet">{mode === "local" ? "Modo local de este navegador." : "Datos de la entrevista."}</p>
        </div>
        <div className="admin-actions">
          <button type="button" className="ghost" onClick={() => void reload()}>
            Actualizar
          </button>
          <Link to="/" className="ghost">
            {COPY.volverEntrevista}
          </Link>
          <button
            type="button"
            className="ghost"
            onClick={() => {
              sessionStorage.removeItem(ADMIN_SESION);
              setAuthed(false);
            }}
          >
            Salir
          </button>
        </div>
      </div>
      {(error || detailError) && <div className="banner error">{error || detailError}</div>}
      <div className="admin-tabs" role="tablist" aria-label="Vistas del administrador">
        <button type="button" role="tab" aria-selected={pestana === "organigrama"} className={pestana === "organigrama" ? "on" : ""} onClick={() => setPestana("organigrama")}>
          Organigrama
        </button>
        <button type="button" role="tab" aria-selected={pestana === "general"} className={pestana === "general" ? "on" : ""} onClick={() => setPestana("general")}>
          General
        </button>
      </div>
      {pestana === "general" && loading && <p className="quiet">Cargando organigrama…</p>}
      {pestana === "general" && !loading && (
        <GeneralTabla personas={personas} sesiones={sesiones} tareas={tareas} store={store} />
      )}
      {pestana === "organigrama" && (
      <>
      <p className="legend">
        <span className="status-completada">Entrevistada</span>
        <span className="status-en_curso">En curso</span>
        <span className="status-pendiente">Pendiente</span>
        <span>Plaza sin nombre: todavía no se entrevista</span>
        <span>Sumada en la entrevista: no estaba en el organigrama</span>
      </p>
      {loading && <p className="quiet">Cargando organigrama…</p>}
      {countries.map((sede) => {
        const people = bySede[sede];
        const counts = tally(people, sesiones);
        const slug = sede === "sv" ? "el-salvador" : "guatemala";
        return (
          <section key={sede} className="country-block">
            <div className="admin-bar">
              <div>
                <h2>{sedeLabel(sede)}</h2>
                <p className="quiet">
                  {counts.total} personas · {counts.entrevistadas} entrevistadas · {counts.pendientes} pendientes · {counts.sinNombre}{" "}
                  sin nombre · {counts.sumadas} sumadas en la entrevista
                </p>
              </div>
              <button
                type="button"
                className="send"
                disabled={exporting !== null}
                onClick={() => void download(people, sede, `entrevistas-rrhh-${slug}-${fileStamp()}.xlsx`)}
              >
                {exporting === sede ? "Armando Excel…" : `Excel de ${sedeLabel(sede)}`}
              </button>
            </div>
            <OrgChart people={people} sesiones={sesiones} onSelect={setSelected} />
          </section>
        );
      })}
      {selected && (
        <aside className="drawer">
          <button type="button" className="ghost close" onClick={() => setSelected(null)}>
            Cerrar
          </button>
          <p className="eyebrow">{sedeLabel(selected.sede)}</p>
          <h2>{selected.nombre ?? "Plaza sin nombre"}</h2>
          <p className="role-line">
            {selected.cargo} · {selected.area}
          </p>
          <p className={`pill status-${statusOf(selected.id, sesiones)}`}>{personaStatusLabel(statusOf(selected.id, sesiones))}</p>
          {selected.origen === "entrevista" && <p className="quiet">Sumada en la entrevista. No estaba en el organigrama.</p>}
          <button
            type="button"
            className="send"
            disabled={exporting !== null}
            onClick={() =>
              void download(
                [selected],
                selected.id,
                `entrevistas-rrhh-${(selected.nombre ?? "persona").toLowerCase().replace(/\s+/g, "-")}-${fileStamp()}.xlsx`,
              )
            }
          >
            {exporting === selected.id ? "Armando Excel…" : "Excel de esta persona"}
          </button>
          <dl className="facts">
            <div>
              <dt>Correo</dt>
              <dd>{selected.email ?? "Sin correo en el organigrama"}</dd>
            </div>
            <div>
              <dt>Reporta a</dt>
              <dd>{boss ? (boss.nombre ?? boss.cargo) : (selected.reportaATexto ?? "No definido")}</dd>
            </div>
            <div>
              <dt>Personas a cargo</dt>
              <dd>{team.length > 0 ? describeReports(team) : "Ninguna registrada"}</dd>
            </div>
          </dl>
          <h3>Resumen</h3>
          {ownSessions.length === 0 && <p className="quiet">Todavía no hay entrevista guardada.</p>}
          {ownSessions.map((sesion) => (
            <p key={sesion.id} className="quiet">
              {sesion.estado === "completada" ? "Cerrada" : "En curso"} · inició {formatWhen(sesion.iniciadaEn)}
              {sesion.cerradaEn ? ` · cerró ${formatWhen(sesion.cerradaEn)}` : ""}
            </p>
          ))}
          {ownTasks.length === 0 && ownSessions.length > 0 && <p className="quiet">La entrevista no dejó tareas.</p>}
          {ownTasks.map((task) => (
            <article key={task.id} className="task-card">
              <h4>
                {task.alcance === "equipo" ? "Equipo: " : ""}
                {task.nombre}
              </h4>
              <p>
                <b>Periodicidad.</b> {task.periodicidad || "—"}
              </p>
              <p>
                <b>Duración.</b> {task.duracion || "—"}
              </p>
              <p>
                <b>Sentimiento.</b> {task.sentimiento || "—"}
              </p>
              {task.pasos.length > 0 && (
                <ol>
                  {task.pasos.map((paso) => (
                    <li key={paso}>{paso}</li>
                  ))}
                </ol>
              )}
            </article>
          ))}
          <h3>Lo que se dijo</h3>
          {mensajes.length === 0 && <p className="quiet">Sin mensajes todavía.</p>}
          <div className="transcript">
            {mensajes.map((mensaje) => (
              <article key={mensaje.id} className={`bubble ${mensaje.rol}`}>
                <span>
                  {mensaje.rol === "robot" ? ROBOT_NAME : (selected.nombre ?? "Persona")} · {formatWhen(mensaje.creadoEn)}
                </span>
                {mensaje.texto}
              </article>
            ))}
          </div>
        </aside>
      )}
      </>
      )}
    </main>
  );
}
