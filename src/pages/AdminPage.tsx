import { useEffect, useMemo, useState } from "react";
import { OrgChart } from "../components/OrgChart";
import { useRrhh } from "../context";
import { adminPassword } from "../lib/store";
import { describeReports, directs, personaStatusLabel, sedeLabel } from "../lib/text";
import type { EntrevistaEstado, Mensaje, Persona, Sede, Sesion, Tarea } from "../types";

const PASS_KEY = "rrhh_admin_pass";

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

export function AdminPage() {
  const { store, personas, loading, error, reload, mode } = useRrhh();
  const [authed, setAuthed] = useState(() => sessionStorage.getItem(PASS_KEY) === adminPassword());
  const [password, setPassword] = useState("");
  const [passError, setPassError] = useState<string | null>(null);
  const [sede, setSede] = useState<Sede>("sv");
  const [sesiones, setSesiones] = useState<Sesion[]>([]);
  const [tareas, setTareas] = useState<Tarea[]>([]);
  const [selected, setSelected] = useState<Persona | null>(null);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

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

  const people = useMemo(() => personas.filter((person) => person.sede === sede), [personas, sede]);
  const counts = useMemo(() => {
    let done = 0;
    let pending = 0;
    for (const person of people) {
      if (statusOf(person.id, sesiones) === "completada") done += 1;
      else pending += 1;
    }
    return { done, pending, total: people.length };
  }, [people, sesiones]);

  const boss = selected?.managerId ? personas.find((person) => person.id === selected.managerId) : null;
  const team = selected ? directs(personas, selected.id) : [];
  const ownTasks = selected ? tareas.filter((task) => task.personaId === selected.id) : [];
  const ownSessions = selected ? sesiones.filter((sesion) => sesion.personaId === selected.id) : [];

  if (!authed) {
    return (
      <main className="gate">
        <form
          className="gate-card"
          onSubmit={(event) => {
            event.preventDefault();
            if (password === adminPassword()) {
              sessionStorage.setItem(PASS_KEY, password);
              setAuthed(true);
              setPassError(null);
            } else setPassError("La clave no coincide.");
          }}
        >
          <p className="eyebrow">Panel interno</p>
          <h1>Recursos Humanos</h1>
          <p>La clave vive solo en esta sesión del navegador y se compara con VITE_ADMIN_PASSWORD.</p>
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Clave del panel" autoFocus />
          {passError && <p className="interim">{passError}</p>}
          <button type="submit" className="send">
            Entrar
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="admin">
      <div className="admin-bar">
        <div>
          <p className="eyebrow">Organigrama</p>
          <h1>{sedeLabel(sede)}</h1>
          <p className="quiet">
            {counts.total} plazas · {counts.done} entrevistadas · {counts.pending} pendientes
            {mode === "local" ? " · modo local" : ""}
          </p>
        </div>
        <div className="admin-actions">
          <div className="sede-switch">
            <button type="button" className={sede === "sv" ? "on" : ""} onClick={() => { setSede("sv"); setSelected(null); }}>
              El Salvador
            </button>
            <button type="button" className={sede === "gt" ? "on" : ""} onClick={() => { setSede("gt"); setSelected(null); }}>
              Guatemala
            </button>
          </div>
          <button type="button" className="ghost" onClick={() => void reload()}>
            Actualizar
          </button>
          <button
            type="button"
            className="send"
            disabled={exporting}
            onClick={() => {
              setExporting(true);
              void import("../lib/excel")
                .then(({ exportExcel }) => exportExcel(personas, tareas))
                .finally(() => setExporting(false));
            }}
          >
            {exporting ? "Armando Excel…" : "Descargar Excel"}
          </button>
          <button
            type="button"
            className="ghost"
            onClick={() => {
              sessionStorage.removeItem(PASS_KEY);
              setAuthed(false);
            }}
          >
            Salir
          </button>
        </div>
      </div>
      {(error || detailError) && <div className="banner error">{error || detailError}</div>}
      {loading ? <p className="quiet">Cargando organigrama…</p> : <OrgChart people={people} sesiones={sesiones} onSelect={setSelected} />}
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
          <dl className="facts">
            <div>
              <dt>Correo</dt>
              <dd>{selected.email ?? "Sin correo en el organigrama"}</dd>
            </div>
            <div>
              <dt>Reporta a</dt>
              <dd>{boss ? boss.nombre ?? boss.cargo : selected.reportaATexto ?? "No definido"}</dd>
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
          <h3>Transcripción</h3>
          {mensajes.length === 0 && <p className="quiet">Sin mensajes todavía.</p>}
          <div className="transcript">
            {mensajes.map((mensaje) => (
              <article key={mensaje.id} className={`bubble ${mensaje.rol}`}>
                <span>
                  {mensaje.rol === "robot" ? "Robot" : selected.nombre ?? "Persona"} · {formatWhen(mensaje.creadoEn)}
                </span>
                {mensaje.texto}
              </article>
            ))}
          </div>
        </aside>
      )}
    </main>
  );
}
