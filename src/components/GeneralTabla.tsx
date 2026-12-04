import { useEffect, useMemo, useState } from "react";
import { etiquetaPerfil, perfilDe } from "../lib/interview";
import type { Store } from "../lib/store";
import { describeReports, directs, norm, sedeLabel } from "../lib/text";
import type { Mensaje, Persona, Sesion, Tarea } from "../types";

type Filtros = {
  nombre: string;
  cargo: string;
  area: string;
  entrevistado: string;
  pais: string;
};

const VACIO: Filtros = { nombre: "", cargo: "", area: "", entrevistado: "", pais: "" };

function entrevistadoDe(personaId: string, sesiones: Sesion[]): "sí" | "no" {
  return sesiones.some((sesion) => sesion.personaId === personaId) ? "sí" : "no";
}

function nombreDe(person: Persona): string {
  return person.nombre ?? "Plaza sin nombre";
}

function opciones(values: string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b, "es"));
}

function Campo({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <p>
      <b>{etiqueta}.</b> {valor || "—"}
    </p>
  );
}

export function GeneralTabla({
  personas,
  sesiones,
  tareas,
  store,
}: {
  personas: Persona[];
  sesiones: Sesion[];
  tareas: Tarea[];
  store: Store;
}) {
  const [busqueda, setBusqueda] = useState("");
  const [filtros, setFiltros] = useState<Filtros>(VACIO);
  const [elegidaId, setElegidaId] = useState<string | null>(null);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);

  const filas = useMemo(
    () =>
      [...personas]
        .map((person) => ({
          person,
          nombre: nombreDe(person),
          cargo: person.cargo,
          area: person.area,
          entrevistado: entrevistadoDe(person.id, sesiones),
          pais: sedeLabel(person.sede),
        }))
        .sort((a, b) => a.pais.localeCompare(b.pais, "es") || a.nombre.localeCompare(b.nombre, "es")),
    [personas, sesiones],
  );

  const consulta = norm(busqueda);
  const visibles = filas.filter((fila) => {
    if (filtros.nombre && fila.nombre !== filtros.nombre) return false;
    if (filtros.cargo && fila.cargo !== filtros.cargo) return false;
    if (filtros.area && fila.area !== filtros.area) return false;
    if (filtros.entrevistado && fila.entrevistado !== filtros.entrevistado) return false;
    if (filtros.pais && fila.pais !== filtros.pais) return false;
    if (!consulta) return true;
    const texto = norm(`${fila.nombre} ${fila.cargo} ${fila.area} ${fila.entrevistado} ${fila.pais}`);
    return texto.includes(consulta);
  });

  const elegida = filas.find((fila) => fila.person.id === elegidaId) ?? null;

  useEffect(() => {
    if (!elegida) return;
    void (async () => {
      try {
        setMensajes(await store.listMensajes(elegida.person.id));
      } catch {
        setMensajes([]);
      }
    })();
  }, [elegida, store]);

  function poner(campo: keyof Filtros, valor: string) {
    setFiltros((actual) => ({ ...actual, [campo]: valor }));
  }

  const sesionesPropias = elegida ? sesiones.filter((sesion) => sesion.personaId === elegida.person.id) : [];
  const idsSesion = new Set(sesionesPropias.map((sesion) => sesion.id));
  const tareasPropias = elegida ? tareas.filter((task) => idsSesion.has(task.sesionId) && task.alcance !== "equipo") : [];
  const tareasEquipo = elegida ? tareas.filter((task) => idsSesion.has(task.sesionId) && task.alcance === "equipo") : [];
  const perfil = elegida ? perfilDe(elegida.person, personas) : null;
  const jefe = perfil !== null && perfil !== "colaborador";

  return (
    <section className="general">
      <div className="general-top">
        <label className="general-search">
          Buscar
          <input
            value={busqueda}
            placeholder="Nombre, cargo, área o país"
            onChange={(event) => setBusqueda(event.target.value)}
          />
        </label>
        <p className="quiet">
          {visibles.length} de {filas.length}
        </p>
        <button type="button" className="ghost" onClick={() => { setBusqueda(""); setFiltros(VACIO); }}>
          Limpiar filtros
        </button>
      </div>
      <div className="general-scroll">
        <table className="general-table">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Cargo</th>
              <th>Área</th>
              <th>Entrevistado</th>
              <th>País</th>
            </tr>
            <tr className="filters">
              <th>
                <select aria-label="Filtrar por nombre" value={filtros.nombre} onChange={(event) => poner("nombre", event.target.value)}>
                  <option value="">Todos</option>
                  {opciones(filas.map((fila) => fila.nombre)).map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </th>
              <th>
                <select aria-label="Filtrar por cargo" value={filtros.cargo} onChange={(event) => poner("cargo", event.target.value)}>
                  <option value="">Todos</option>
                  {opciones(filas.map((fila) => fila.cargo)).map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </th>
              <th>
                <select aria-label="Filtrar por área" value={filtros.area} onChange={(event) => poner("area", event.target.value)}>
                  <option value="">Todas</option>
                  {opciones(filas.map((fila) => fila.area)).map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </th>
              <th>
                <select aria-label="Filtrar por entrevistado" value={filtros.entrevistado} onChange={(event) => poner("entrevistado", event.target.value)}>
                  <option value="">Todos</option>
                  <option value="sí">sí</option>
                  <option value="no">no</option>
                </select>
              </th>
              <th>
                <select aria-label="Filtrar por país" value={filtros.pais} onChange={(event) => poner("pais", event.target.value)}>
                  <option value="">Todos</option>
                  {opciones(filas.map((fila) => fila.pais)).map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((fila) => (
              <tr
                key={fila.person.id}
                className={fila.person.id === elegidaId ? "on" : ""}
                onClick={() => setElegidaId(fila.person.id)}
              >
                <td>{fila.nombre}</td>
                <td>{fila.cargo}</td>
                <td>{fila.area}</td>
                <td>{fila.entrevistado}</td>
                <td>{fila.pais}</td>
              </tr>
            ))}
            {visibles.length === 0 && (
              <tr>
                <td colSpan={5}>Nadie coincide con esos filtros.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {elegida && (
        <article className="general-detail" id="detalle-general">
          <div className="admin-bar">
            <div>
              <p className="eyebrow">{elegida.pais}</p>
              <h2>{elegida.nombre}</h2>
              <p className="role-line">
                {elegida.cargo} · {elegida.area}
                {perfil ? ` · ${etiquetaPerfil(perfil)}` : ""}
              </p>
            </div>
            <button type="button" className="ghost" onClick={() => setElegidaId(null)}>
              Cerrar
            </button>
          </div>
          <dl className="facts">
            <div>
              <dt>Correo</dt>
              <dd>{elegida.person.email ?? "Sin correo en el organigrama"}</dd>
            </div>
            <div>
              <dt>Reporta a</dt>
              <dd>
                {personas.find((person) => person.id === elegida.person.managerId)?.nombre ??
                  elegida.person.reportaATexto ??
                  "No definido"}
              </dd>
            </div>
            <div>
              <dt>Personas a cargo</dt>
              <dd>
                {directs(personas, elegida.person.id).length > 0
                  ? describeReports(directs(personas, elegida.person.id))
                  : "Ninguna registrada"}
              </dd>
            </div>
            <div>
              <dt>Entrevistado</dt>
              <dd>{elegida.entrevistado}</dd>
            </div>
          </dl>
          {elegida.entrevistado === "no" && <p className="quiet">Aún no hay entrevista. Estos son los datos del organigrama.</p>}
          {sesionesPropias.map((sesion) => (
            <p key={sesion.id} className="quiet">
              {sesion.estado === "completada" ? "Entrevista guardada" : "Entrevista en curso"}
            </p>
          ))}
          {elegida.entrevistado === "sí" && (
            <>
              <h3>Tareas</h3>
              {tareasPropias.length === 0 && <p className="quiet">No dejó tareas propias.</p>}
              {tareasPropias.map((task) => (
                <TareaFicha key={task.id} task={task} personas={personas} />
              ))}
              {jefe && (
                <>
                  <h3>Equipo o áreas</h3>
                  {tareasEquipo.length === 0 && <p className="quiet">No dejó notas del equipo ni de las áreas.</p>}
                  {tareasEquipo.map((task) => (
                    <TareaFicha key={task.id} task={task} personas={personas} />
                  ))}
                </>
              )}
              <h3>Lo que se dijo</h3>
              {mensajes.length === 0 && <p className="quiet">Sin mensajes todavía.</p>}
              <div className="transcript">
                {mensajes.map((mensaje) => (
                  <article key={mensaje.id} className={`bubble ${mensaje.rol}`}>
                    <span>{mensaje.rol === "robot" ? "IAn" : elegida.nombre}</span>
                    {mensaje.texto}
                  </article>
                ))}
              </div>
            </>
          )}
        </article>
      )}
    </section>
  );
}

function TareaFicha({ task, personas }: { task: Tarea; personas: Persona[] }) {
  const sujeto = personas.find((person) => person.id === task.personaId);
  return (
    <article className="task-card">
      <h4>
        {task.alcance === "equipo" ? "Equipo o área: " : ""}
        {task.nombre}
      </h4>
      {task.alcance === "equipo" && sujeto && <Campo etiqueta="Sobre" valor={sujeto.nombre ?? sujeto.cargo} />}
      {task.pasos.length > 0 ? (
        <ol>
          {task.pasos.map((paso, indice) => (
            <li key={`${task.id}-${indice}`}>{paso}</li>
          ))}
        </ol>
      ) : (
        <Campo etiqueta="Pasos" valor="" />
      )}
      <Campo etiqueta="Herramientas" valor={task.herramientas} />
      <Campo etiqueta="Verificación" valor={task.verificacion} />
      <Campo etiqueta="Tiempo" valor={task.duracion} />
      <Campo etiqueta="Periodicidad" valor={task.periodicidad} />
      <Campo etiqueta="Sentimiento" valor={task.sentimiento} />
      <Campo etiqueta="Fuente" valor={task.fuente} />
      <Campo etiqueta="Comentarios" valor={task.comentario} />
    </article>
  );
}
