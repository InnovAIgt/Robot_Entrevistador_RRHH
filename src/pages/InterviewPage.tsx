import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Robot } from "../components/Robot";
import { ACCESO_ADMIN, ADMIN_SESION, COPY, FRECUENCIAS, MODOS, PALETTE, PROGRESO, ROBOT_NAME, SENTIMIENTOS, type ModoConversacion } from "../copy/ian";
import { useRrhh } from "../context";
import { analizarTurno } from "../lib/analizar";
import { abrirEntrevista, begin, respond, type EngineState, type Phase, type Suggestion } from "../lib/interview";
import { areasOf } from "../lib/text";
import { useLlamada } from "../lib/useLlamada";
import { pickSpanishVoice, RECOGNITION_LANGS, SPEECH_LANG, SPEECH_PITCH, SPEECH_RATE } from "../lib/voice";
import type { Mensaje, Persona, Tarea } from "../types";

type SceneId = (typeof PROGRESO)[number]["id"];

function sceneOf(started: boolean, mode: ModoConversacion | null, phase: Phase): SceneId {
  if (!started) return "welcome";
  if (!mode) return "mode";
  if (phase === "ask_sede") return "sede";
  if (phase === "ask_name" || phase === "confirm_match" || phase === "ask_codigo" || phase === "ask_area" || phase === "ask_cargo" || phase === "ask_jefe" || phase === "ask_gente") return "identify";
  if (phase === "done") return "close";
  return "interview";
}

function habla(mode: ModoConversacion | null, scene: SceneId): boolean {
  if (mode !== "ian-habla") return false;
  if (scene === "welcome" || scene === "mode") return false;
  return true;
}

function escucha(mode: ModoConversacion | null): boolean {
  return mode === "ian-escribe";
}

function recognitionCtor(): (new () => SpeechRecognition) | null {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null;
}

function IanText({ text }: { text: string }) {
  const parts = text.split(ROBOT_NAME);
  return (
    <>
      {parts.map((part, index) => (
        <span key={`${index}-${part.slice(0, 12)}`}>
          {part}
          {index < parts.length - 1 && (
            <span className="ian-name">
              <span>IA</span>n
            </span>
          )}
        </span>
      ))}
    </>
  );
}

function TypedLine({ text, enabled, onRun }: { text: string; enabled: boolean; onRun?: (running: boolean) => void }) {
  const [count, setCount] = useState(enabled ? 0 : text.length);
  const onRunRef = useRef(onRun);
  onRunRef.current = onRun;
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!enabled || reduce) {
      setCount(text.length);
      onRunRef.current?.(false);
      return;
    }
    setCount(0);
    onRunRef.current?.(true);
    let current = 0;
    const timer = window.setInterval(() => {
      current += 1;
      if (current >= text.length) {
        window.clearInterval(timer);
        setCount(text.length);
        onRunRef.current?.(false);
        return;
      }
      setCount(current);
    }, 8);
    return () => {
      window.clearInterval(timer);
      onRunRef.current?.(false);
    };
  }, [text, enabled]);
  return <IanText text={text.slice(0, count)} />;
}

const NOTAS_INTERNAS = new Set(["Algo más del trabajo", "Trabajo de jefatura"]);

type TareaVisible = Pick<Tarea, "id" | "nombre" | "duracion" | "periodicidad"> & { alcance?: Tarea["alcance"] };

function unirTareas(delChat: Tarea[], deVoz: TareaVisible[]): TareaVisible[] {
  const vistas = new Set(delChat.map((tarea) => tarea.nombre.trim().toLocaleLowerCase("es")));
  const nuevas = deVoz.filter((tarea) => !vistas.has(tarea.nombre.trim().toLocaleLowerCase("es")));
  return [...delChat, ...nuevas];
}

function TareasAnotadas({ tareas }: { tareas: TareaVisible[] }) {
  const [abierto, setAbierto] = useState(true);
  const lista = tareas.filter((tarea) => tarea.nombre && !NOTAS_INTERNAS.has(tarea.nombre));
  return (
    <aside className="tareas-panel" aria-label={COPY.panelTareas}>
      <button type="button" className="tareas-resumen" aria-expanded={abierto} onClick={() => setAbierto((valor) => !valor)}>
        <span>{COPY.panelTareas}</span>
        <b>{lista.length}</b>
      </button>
      {abierto &&
        (lista.length === 0 ? (
          <p className="tareas-vacio">{COPY.panelVacio}</p>
        ) : (
          <ol>
            {lista.map((tarea) => {
              const titulo = tarea.alcance === "equipo" ? `${COPY.equipo}: ${tarea.nombre}` : tarea.nombre;
              return (
                <li key={tarea.id}>
                  <strong>{titulo}</strong>
                  {(tarea.duracion || tarea.periodicidad) && (
                    <small>
                      {tarea.duracion && (
                        <span>
                          {COPY.etiquetaTiempo}: {tarea.duracion}
                        </span>
                      )}
                      {tarea.periodicidad && (
                        <span>
                          {COPY.etiquetaCuando}: {tarea.periodicidad}
                        </span>
                      )}
                    </small>
                  )}
                </li>
              );
            })}
          </ol>
        ))}
    </aside>
  );
}

function chipsFor(suggestion: Suggestion, state: EngineState, personas: Persona[]): string[] {
  switch (suggestion) {
    case "areas":
      return state.sede ? areasOf(personas, state.sede) : [];
    case "more":
    case "sino":
      return [COPY.siCierre, COPY.noCierre];
    case "bloque":
      return state.perfil === "gerente" || state.perfil === "director" ? [COPY.misTareas, COPY.misAreas] : [COPY.misTareas, COPY.miEquipo];
    case "done":
    case "step":
    case "tool":
      return [];
    case "yesno":
      return state.phase === "confirm_empty" ? [COPY.confirmo, COPY.quieroAnotar] : [COPY.siSoy, COPY.noSoy];
    default:
      return [];
  }
}

export function InterviewPage() {
  const navigate = useNavigate();
  const { store, personas, setPersonas, loading, error, mode } = useRrhh();
  const [acceder, setAcceder] = useState(false);
  const [usuario, setUsuario] = useState("");
  const [clave, setClave] = useState("");
  const [accesoError, setAccesoError] = useState<string | null>(null);
  const [engine, setEngine] = useState<EngineState>(() => begin());
  const [started, setStarted] = useState(false);
  const [talkMode, setTalkMode] = useState<ModoConversacion | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [interim, setInterim] = useState("");
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);
  const recognition = useRef<SpeechRecognition | null>(null);
  const wantListen = useRef(false);
  const silenceTimer = useRef<number | null>(null);
  const draftRef = useRef("");
  const interimRef = useRef("");
  const submitRef = useRef<(text: string) => void>(() => {});
  const backlog = useRef<Mensaje[]>([
    {
      id: crypto.randomUUID(),
      sesionId: "pendiente",
      sede: "sv",
      personaId: "pendiente",
      rol: "robot",
      texto: begin().question,
      creadoEn: new Date().toISOString(),
    },
  ]);
  const engineRef = useRef(engine);
  engineRef.current = engine;
  const personasRef = useRef(personas);
  personasRef.current = personas;
  const codigoToken = useRef("");
  const codigoEnviado = useRef("");

  const voz = useLlamada({
    personas,
    store,
    setPersonas,
    onLista: (pregunta, tareas) => {
      setEngine((estado) => ({
        ...estado,
        phase: "done",
        question: pregunta,
        placeholder: "",
        suggestion: null,
        tasks: tareas.length > 0 ? tareas : estado.tasks,
      }));
      setBanner(null);
    },
    onFallo: (mensaje) => {
      setTalkMode("chat");
      setBanner(mensaje);
    },
    onAviso: (mensaje) => setBanner(mensaje),
  });
  const enVoz = talkMode === "ambos-hablan" && engine.phase !== "done";
  const scene = enVoz ? "interview" : sceneOf(started, talkMode, engine.phase);
  const line = enVoz
    ? voz.fase === "guardando"
      ? COPY.guardandoLlamada
      : voz.fase === "viva"
        ? COPY.enLlamada
        : COPY.conectandoLlamada
    : scene === "welcome"
      ? COPY.bienvenida
      : scene === "mode"
        ? COPY.comoConversamos
        : engine.question;
  const speechKey = `${scene}\n${talkMode ?? ""}\n${line}`;
  const speechDone = readyKey === speechKey;
  const voiceIn = escucha(talkMode) && scene !== "welcome" && scene !== "mode" && scene !== "close" && scene !== "sede";
  const showComposer = !enVoz && (scene === "identify" || scene === "interview" || scene === "close");
  const personaEscribe = talkMode === "ian-habla" || talkMode === "chat" || scene === "close";
  const historia = useRef<Array<{ rol: string; texto: string }>>([]);
  const chips = chipsFor(engine.suggestion, engine, personas);
  const talking = speaking || typing || voz.hablando;

  useEffect(() => {
    if (!habla(talkMode, scene) || typeof window === "undefined" || !window.speechSynthesis) {
      window.speechSynthesis?.cancel();
      setSpeaking(false);
      setReadyKey(speechKey);
      return;
    }
    let cancelled = false;
    const utterance = new SpeechSynthesisUtterance(line);
    utterance.lang = SPEECH_LANG;
    utterance.rate = SPEECH_RATE;
    utterance.pitch = SPEECH_PITCH;
    utterance.onstart = () => {
      if (!cancelled) setSpeaking(true);
    };
    const finish = () => {
      if (cancelled) return;
      setSpeaking(false);
      setReadyKey(speechKey);
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    let spoken = false;
    const speak = () => {
      if (spoken || cancelled) return;
      const voices = window.speechSynthesis.getVoices();
      if (voices.length === 0) return;
      const match = pickSpanishVoice(voices);
      spoken = true;
      if (!match) {
        console.info("Voz de IAn: ninguna, solo texto");
        finish();
        return;
      }
      utterance.voice = match;
      utterance.lang = SPEECH_LANG;
      console.info("Voz de IAn:", match.name);
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    };
    speak();
    window.speechSynthesis.addEventListener("voiceschanged", speak);
    return () => {
      cancelled = true;
      window.speechSynthesis.removeEventListener("voiceschanged", speak);
      window.speechSynthesis.cancel();
      setSpeaking(false);
    };
  }, [line, talkMode, scene, speechKey]);

  function clearSilence() {
    if (silenceTimer.current) {
      window.clearTimeout(silenceTimer.current);
      silenceTimer.current = null;
    }
  }

  function stopMic() {
    wantListen.current = false;
    clearSilence();
    recognition.current?.stop();
    recognition.current = null;
    interimRef.current = "";
    setInterim("");
    setListening(false);
  }

  function heardText(): string {
    return [draftRef.current, interimRef.current].filter(Boolean).join(" ").trim();
  }

  function armSilence() {
    clearSilence();
    silenceTimer.current = window.setTimeout(() => {
      const text = heardText();
      if (!text || !wantListen.current) return;
      wantListen.current = false;
      void submitRef.current(text);
    }, 2500);
  }

  function startMic(lang: (typeof RECOGNITION_LANGS)[number]) {
    if (recognition.current || !wantListen.current) return;
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setMicNote(COPY.sinMicrofono);
      return;
    }
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      let finalText = "";
      let partial = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const piece = event.results[index][0].transcript;
        if (event.results[index].isFinal) finalText += piece;
        else partial += piece;
      }
      if (finalText.trim()) {
        const next = draftRef.current ? `${draftRef.current} ${finalText.trim()}` : finalText.trim();
        draftRef.current = next;
        setDraft(next);
      }
      interimRef.current = partial.trim();
      setInterim(partial);
      if (heardText()) armSilence();
    };
    rec.onerror = (event) => {
      if ((event.error === "language-not-supported" || event.error === "language-unavailable") && lang === "es-SV") {
        recognition.current = null;
        startMic("es-419");
        return;
      }
      if (event.error === "no-speech" || event.error === "aborted") return;
      setMicNote(event.error === "not-allowed" ? COPY.microfonoNegado : COPY.microfonoFallo);
      wantListen.current = false;
      setListening(false);
    };
    rec.onend = () => {
      if (recognition.current === rec) recognition.current = null;
      setListening(false);
      if (wantListen.current && !recognition.current) startMic(lang);
    };
    recognition.current = rec;
    setMicNote(null);
    setListening(true);
    rec.start();
  }

  useEffect(() => {
    if (!voiceIn || busy || speaking || typing || !speechDone) {
      wantListen.current = false;
      clearSilence();
      recognition.current?.stop();
      recognition.current = null;
      setListening(false);
      return;
    }
    wantListen.current = true;
    startMic("es-SV");
    return () => {
      wantListen.current = false;
      clearSilence();
      recognition.current?.stop();
      recognition.current = null;
    };
  }, [voiceIn, busy, speaking, typing, speechDone, line]);

  useEffect(() => {
    if (engine.phase !== "ask_codigo" || !engine.persona) {
      if (engine.phase !== "ask_codigo") {
        codigoEnviado.current = "";
        codigoToken.current = "";
      }
      return;
    }
    if (codigoEnviado.current === engine.persona.id) return;
    const personaId = engine.persona.id;
    codigoEnviado.current = personaId;
    void (async () => {
      let aviso: string | null = null;
      let token = "";
      try {
        const respuesta = await fetch("/api/correo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accion: "enviar", personaId }),
        });
        const datos = (await respuesta.json()) as { necesario?: boolean; token?: string; error?: string; correo?: string };
        if (datos.necesario && typeof datos.token === "string") token = datos.token;
        else if (datos.error) aviso = COPY.codigoSinEnvio;
        const correo = typeof datos.correo === "string" ? datos.correo.trim() : "";
        if (token && correo.includes("@") && !/\s/.test(correo) && correo.length <= 120) {
          aviso = COPY.codigoEnviado(correo);
        }
      } catch {
        aviso = COPY.codigoSinEnvio;
      }
      if (engineRef.current.phase !== "ask_codigo" || engineRef.current.persona?.id !== personaId) return;
      if (token) {
        codigoToken.current = token;
        const dicho = aviso && aviso !== COPY.codigoSinEnvio ? aviso : COPY.pedirCodigo;
        setEngine((prev) => (prev.phase === "ask_codigo" ? { ...prev, question: dicho } : prev));
        return;
      }
      try {
        const abierto = abrirEntrevista(engineRef.current, personasRef.current);
        for (const effect of abierto.effects) {
          if (effect.type === "ensureSession") {
            await store.clearInterview(effect.session.personaId);
            await store.ensureSession(effect.session);
          }
        }
        if (aviso) setBanner(aviso);
        setEngine({ ...abierto.state, sessionPersisted: Boolean(abierto.state.sessionId) });
      } catch (cause) {
        setBanner(cause instanceof Error ? cause.message : COPY.codigoSinEnvio);
      }
    })();
  }, [engine.phase, engine.persona?.id, store]);

  async function submit(text: string) {
    const trimmed = text.trim();
    const current = engineRef.current;
    if (!trimmed || busy) return;
    if (current.phase === "done") {
      const result = respond(current, trimmed, personas);
      setEngine(result.state);
      draftRef.current = "";
      setDraft("");
      return;
    }
    if (current.phase === "ask_codigo") {
      draftRef.current = "";
      interimRef.current = "";
      stopMic();
      setBusy(true);
      setBanner(null);
      try {
        if (!codigoToken.current) {
          setBanner(COPY.codigoEspera);
          return;
        }
        const respuesta = await fetch("/api/correo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accion: "verificar", token: codigoToken.current, codigo: trimmed }),
        });
        const datos = (await respuesta.json()) as { reintento?: boolean; token?: string; coincide?: boolean; seguir?: boolean };
        if (datos.reintento) {
          if (typeof datos.token === "string") codigoToken.current = datos.token;
          setEngine({ ...current, question: COPY.codigoMal });
          setDraft("");
          return;
        }
        const abierto = abrirEntrevista(current, personas);
        for (const effect of abierto.effects) {
          if (effect.type === "ensureSession") {
            await store.clearInterview(effect.session.personaId);
            await store.ensureSession(effect.session);
          }
        }
        setEngine({ ...abierto.state, sessionPersisted: Boolean(abierto.state.sessionId) });
        setNotice(null);
        setDraft("");
      } catch (cause) {
        setBanner(cause instanceof Error ? cause.message : COPY.codigoSinEnvio);
      } finally {
        setBusy(false);
      }
      return;
    }
    draftRef.current = "";
    interimRef.current = "";
    stopMic();
    setBusy(true);
    setBanner(null);
    const analysis = await analizarTurno({
      texto: trimmed,
      rol: current.perfil,
      fase: current.phase,
      slot: current.slot,
      tareaActual: current.draft.taskName,
      historial: historia.current.slice(-6),
      sede: current.sede,
      tareasYa: current.tasks.map((task) => task.nombre),
    });
    const result = respond(current, trimmed, personas, analysis);
    historia.current = [...historia.current, { rol: "persona", texto: trimmed }, { rol: "robot", texto: result.robotText }].slice(-8);
    const sessionId = result.state.sessionId;
    const persona = result.state.persona;
    try {
      for (const effect of result.effects) {
        if (effect.type === "upsertPersona") {
          await store.upsertPersona(effect.persona);
          setPersonas((list) =>
            list.some((item) => item.id === effect.persona.id)
              ? list.map((item) => (item.id === effect.persona.id ? effect.persona : item))
              : [...list, effect.persona],
          );
        } else if (effect.type === "ensureSession") {
          await store.clearInterview(effect.session.personaId);
          await store.ensureSession(effect.session);
        }
        else if (effect.type === "saveTask") await store.saveTask(effect.task);
        else if (effect.type === "completeSession") await store.completeSession(effect.sessionId);
      }
      if (sessionId && persona) {
        const now = Date.now();
        const fresh: Mensaje[] = [
          {
            id: crypto.randomUUID(),
            sesionId: sessionId,
            sede: persona.sede,
            personaId: persona.id,
            rol: "persona",
            texto: trimmed,
            creadoEn: new Date(now).toISOString(),
          },
          {
            id: crypto.randomUUID(),
            sesionId: sessionId,
            sede: persona.sede,
            personaId: persona.id,
            rol: "robot",
            texto: result.robotText,
            creadoEn: new Date(now + 1).toISOString(),
          },
        ];
        const batch = [...backlog.current, ...fresh].map((mensaje) => ({
          ...mensaje,
          sesionId: sessionId,
          sede: persona.sede,
          personaId: persona.id,
        }));
        await store.addMensajes(batch);
        backlog.current = [];
      } else {
        const stamp = new Date().toISOString();
        backlog.current.push(
          {
            id: crypto.randomUUID(),
            sesionId: "pendiente",
            sede: result.state.sede ?? "sv",
            personaId: "pendiente",
            rol: "persona",
            texto: trimmed,
            creadoEn: stamp,
          },
          {
            id: crypto.randomUUID(),
            sesionId: "pendiente",
            sede: result.state.sede ?? "sv",
            personaId: "pendiente",
            rol: "robot",
            texto: result.robotText,
            creadoEn: stamp,
          },
        );
      }
      setEngine({ ...result.state, sessionPersisted: result.state.sessionId ? true : result.state.sessionPersisted });
      setNotice(result.robotText === result.state.question ? null : result.robotText.replace(result.state.question, "").trim() || null);
      draftRef.current = "";
      setDraft("");
    } catch (cause) {
      if (result.state.sessionId && !current.sessionId) setEngine({ ...current, sessionId: result.state.sessionId });
      setBanner(cause instanceof Error ? cause.message : "No se pudo guardar. Intentá de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  const progressIndex = PROGRESO.findIndex((item) => item.id === scene);
  const blocked = busy || loading || Boolean(error);
  submitRef.current = submit;

  return (
    <main
      className="scene-root"
      style={{
        ["--red" as string]: PALETTE.red,
        ["--navy" as string]: PALETTE.navy,
        ["--ink" as string]: PALETTE.ink,
        ["--card" as string]: PALETTE.card,
        ["--muted" as string]: PALETTE.muted,
        ["--white" as string]: PALETTE.white,
        ["--page" as string]: PALETTE.page,
      }}
    >
      <header className="scene-top">
        <img src="/logo-red.png" alt={COPY.logo} className="scene-logo" />
        <span className="ian-name scene-word">
          <span>IA</span>n
        </span>
        <span className="scene-spacer" />
        {talkMode && (
          <button type="button" className="scene-gear" aria-label={COPY.cambiarModo} onClick={() => setSettingsOpen((open) => !open)}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path
                fill="currentColor"
                d="M19.4 13.5a7.7 7.7 0 0 0 .1-1.5 7.7 7.7 0 0 0-.1-1.5l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.6-1.5L14 2h-4l-.4 2.5a7.6 7.6 0 0 0-2.6 1.5l-2.4-1-2 3.4 2 1.6a7.7 7.7 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2.6 1.5L10 22h4l.4-2.5a7.6 7.6 0 0 0 2.6-1.5l2.4 1 2-3.4-2-1.6ZM12 15.2A3.2 3.2 0 1 1 15.2 12 3.2 3.2 0 0 1 12 15.2Z"
              />
            </svg>
          </button>
        )}
      </header>
      {settingsOpen && talkMode && (
        <div className="scene-pop" role="dialog" aria-label={COPY.cambiarModo}>
          {MODOS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={item.id === talkMode ? "on" : ""}
              onClick={() => {
                if (item.id === "ambos-hablan") {
                  if (loading) {
                    setBanner(COPY.cargando);
                    setSettingsOpen(false);
                    return;
                  }
                  setTalkMode(item.id);
                  setSettingsOpen(false);
                  stopMic();
                  voz.start();
                  return;
                }
                voz.cortar();
                setTalkMode(item.id);
                setSettingsOpen(false);
                stopMic();
              }}
            >
              <strong>{item.titulo}</strong>
              <small>{item.detalle}</small>
            </button>
          ))}
          <button type="button" className="scene-pop-close" onClick={() => setSettingsOpen(false)}>
            {COPY.cerrarAjustes}
          </button>
        </div>
      )}
      <div className="scene-progress" aria-hidden="true">
        {PROGRESO.map((item, index) => (
          <span key={item.id} className={index === progressIndex ? "now" : index < progressIndex ? "did" : ""}>
            {index === progressIndex ? item.label : ""}
          </span>
        ))}
      </div>
      <div className={talkMode ? "scene-body" : "scene-body sola"}>
      <section className="scene-stage" key={scene}>
        <Robot talking={talking} />
        <article className="scene-card" key={line}>
          {notice && <p className="scene-notice">{notice}</p>}
          {error && <p className="scene-notice">{error}</p>}
          {banner && <p className="scene-notice">{banner}</p>}
          <h1 aria-live="polite">
            <TypedLine text={line} enabled onRun={setTyping} />
          </h1>
          {enVoz && (
            <div className="voz-call">
              <button
                type="button"
                className="scene-go"
                disabled={voz.fase === "guardando"}
                onClick={() => (voz.fase === "idle" ? voz.reintentar() : voz.terminar())}
              >
                {voz.fase === "guardando" ? COPY.guardandoLlamada : voz.fase === "idle" ? COPY.guardarDeNuevo : COPY.terminarLlamada}
              </button>
            </div>
          )}

          {voiceIn && listening && !showComposer && <p className="scene-hint">{COPY.escuchando}</p>}

          {scene === "welcome" && (
            <button type="button" className="scene-go" onClick={() => setStarted(true)}>
              {COPY.empecemos}
            </button>
          )}

          {scene === "mode" && (
            <div className="mode-grid">
              {MODOS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="mode-card"
                  onClick={() => {
                    if (item.id === "ambos-hablan") {
                      if (loading) {
                        setBanner(COPY.cargando);
                        return;
                      }
                      setTalkMode(item.id);
                      voz.start();
                      return;
                    }
                    setTalkMode(item.id);
                  }}
                >
                  <strong>{item.titulo}</strong>
                  <span>{item.detalle}</span>
                </button>
              ))}
            </div>
          )}

          {scene === "sede" && (
            <div className="choice-row">
              <button type="button" className="choice" disabled={blocked} onClick={() => void submit(COPY.salvador)}>
                {COPY.salvador}
              </button>
              <button type="button" className="choice" disabled={blocked} onClick={() => void submit(COPY.guatemala)}>
                {COPY.guatemala}
              </button>
            </div>
          )}

          {engine.phase === "confirm_match" && engine.candidates.length > 1 && (
            <div className="choice-col">
              {engine.candidates.map((person, index) => (
                <button key={person.id} type="button" className="choice" disabled={blocked} onClick={() => void submit(String(index + 1))}>
                  <strong>{index + 1}. {person.nombre}</strong>
                  <span>{person.area}</span>
                </button>
              ))}
              <button type="button" className="choice ghost" disabled={blocked} onClick={() => void submit(COPY.ninguno)}>
                {COPY.ninguno}
              </button>
            </div>
          )}

          {engine.suggestion === "frequency" && (
            <div className="choice-grid">
              {FRECUENCIAS.map((item) => (
                <button key={item} type="button" className="choice" disabled={blocked} onClick={() => void submit(item)}>
                  {item}
                </button>
              ))}
            </div>
          )}

          {engine.suggestion === "feeling" && (
            <div className="choice-grid">
              {SENTIMIENTOS.map((item) => (
                <button key={item} type="button" className="choice" disabled={blocked} onClick={() => void submit(item)}>
                  {item}
                </button>
              ))}
            </div>
          )}

          {showComposer && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void submit(draft);
              }}
            >
              {chips.length > 0 && (
                <div className="choice-grid">
                  {chips.map((chip) => (
                    <button key={chip} type="button" className="choice" disabled={blocked} onClick={() => void submit(chip)}>
                      {chip}
                    </button>
                  ))}
                </div>
              )}
              <textarea
                value={draft}
                placeholder={loading ? COPY.cargando : engine.placeholder}
                disabled={blocked}
                rows={3}
                onChange={(event) => {
                  draftRef.current = event.target.value;
                  setDraft(event.target.value);
                  clearSilence();
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void submit(draft);
                  }
                }}
              />
              {voiceIn && listening && <p className="scene-hint">{COPY.escuchando}</p>}
              {(interim || draft) && voiceIn && <p className="scene-hint">{interim ? `${COPY.oyendo} ${interim}` : COPY.corregi}</p>}
              {micNote && <p className="scene-hint">{micNote}</p>}
              {personaEscribe && (
                <div className="scene-actions">
                  <button type="submit" className="scene-go" disabled={blocked || !draft.trim()}>
                    {COPY.enviar}
                  </button>
                </div>
              )}
              {personaEscribe && <p className="scene-hint">{COPY.enter}</p>}
            </form>
          )}

          {mode === "local" && scene === "welcome" && <p className="scene-hint">{COPY.modoLocal}</p>}
        </article>
      </section>
      {talkMode && (
        <TareasAnotadas
          tareas={talkMode === "ambos-hablan" && engine.phase !== "done" ? unirTareas(engine.tasks, voz.tareas) : engine.tasks}
        />
      )}
      </div>
      <button type="button" className="acceder" onClick={() => setAcceder(true)}>
        {COPY.acceder}
      </button>
      {acceder && (
        <div className="acceder-veil" role="presentation" onClick={() => setAcceder(false)}>
          <form
            className="acceder-card"
            role="dialog"
            aria-label={COPY.acceder}
            onClick={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              if (usuario.trim() === ACCESO_ADMIN.usuario && clave === ACCESO_ADMIN.clave) {
                sessionStorage.setItem(ADMIN_SESION, "1");
                navigate("/admin");
                return;
              }
              setAccesoError(COPY.accesoMal);
            }}
          >
            <h2>{COPY.acceder}</h2>
            <label>
              {COPY.usuario}
              <input value={usuario} onChange={(event) => setUsuario(event.target.value)} autoComplete="username" autoFocus />
            </label>
            <label>
              {COPY.clave}
              <input type="password" value={clave} onChange={(event) => setClave(event.target.value)} autoComplete="current-password" />
            </label>
            {accesoError && <p className="scene-notice">{accesoError}</p>}
            <button type="submit" className="scene-go">
              {COPY.entrar}
            </button>
            <button type="button" className="scene-pop-close" onClick={() => setAcceder(false)}>
              {COPY.cerrarAjustes}
            </button>
          </form>
        </div>
      )}
    </main>
  );
}
