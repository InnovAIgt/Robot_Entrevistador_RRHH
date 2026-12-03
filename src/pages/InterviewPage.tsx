import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Robot } from "../components/Robot";
import { ACCESO_ADMIN, ADMIN_SESION, COPY, FRECUENCIAS, MODOS, PALETTE, PROGRESO, ROBOT_NAME, SENTIMIENTOS, type ModoConversacion } from "../copy/ian";
import { useRrhh } from "../context";
import { begin, respond, type EngineState, type Phase, type Suggestion } from "../lib/interview";
import { areasOf } from "../lib/text";
import { pickSpanishVoice, RECOGNITION_LANGS, SPEECH_LANG, SPEECH_PITCH, SPEECH_RATE } from "../lib/voice";
import type { Mensaje, Persona, Tarea } from "../types";

type SceneId = (typeof PROGRESO)[number]["id"];

function sceneOf(started: boolean, mode: ModoConversacion | null, phase: Phase): SceneId {
  if (!started) return "welcome";
  if (!mode) return "mode";
  if (phase === "ask_sede") return "sede";
  if (phase === "ask_name" || phase === "confirm_match" || phase === "ask_area" || phase === "ask_cargo") return "identify";
  if (phase === "done") return "close";
  return "interview";
}

function habla(mode: ModoConversacion | null, scene: SceneId): boolean {
  if (scene === "welcome") return true;
  return mode === "ambos-hablan" || mode === "ian-habla";
}

function escucha(mode: ModoConversacion | null): boolean {
  return mode === "ambos-hablan" || mode === "ian-escribe";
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
    }, 16);
    return () => {
      window.clearInterval(timer);
      onRunRef.current?.(false);
    };
  }, [text, enabled]);
  return <IanText text={text.slice(0, count)} />;
}

function chipsFor(suggestion: Suggestion, state: EngineState, personas: Persona[]): string[] {
  switch (suggestion) {
    case "areas":
      return state.sede ? areasOf(personas, state.sede) : [];
    case "more":
      return [COPY.hayOtra, COPY.yaTermine];
    case "done":
      return [COPY.yaTermine];
    case "step":
      return [COPY.listo];
    case "tool":
      return [COPY.ninguna];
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
  const [typing, setTyping] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);
  const recognition = useRef<SpeechRecognition | null>(null);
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

  const scene = sceneOf(started, talkMode, engine.phase);
  const line =
    scene === "welcome" ? COPY.bienvenida : scene === "mode" ? COPY.comoConversamos : engine.question;
  const micAvailable = useMemo(() => recognitionCtor() !== null, []);
  const voiceIn = escucha(talkMode) && scene !== "welcome" && scene !== "mode" && scene !== "close" && scene !== "sede";
  const showComposer = scene === "identify" || scene === "interview";
  const buttonOnly =
    scene === "sede" ||
    engine.suggestion === "frequency" ||
    engine.suggestion === "feeling" ||
    (engine.phase === "confirm_match" && engine.candidates.length === 1);
  const chips = chipsFor(engine.suggestion, engine, personas);
  const talking = speaking || typing;
  const taskNumber = engine.tasks.filter((task) => task.alcance === engine.scope).length + (engine.phase === "done" ? 0 : 1);

  useEffect(() => {
    if (!habla(talkMode, scene) || typeof window === "undefined" || !window.speechSynthesis) {
      window.speechSynthesis?.cancel();
      setSpeaking(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(line);
    utterance.lang = SPEECH_LANG;
    utterance.rate = SPEECH_RATE;
    utterance.pitch = SPEECH_PITCH;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    let spoken = false;
    const speak = () => {
      if (spoken) return;
      const voices = window.speechSynthesis.getVoices();
      if (voices.length === 0) return;
      const match = pickSpanishVoice(voices);
      spoken = true;
      if (!match) {
        console.info("Voz de IAn: ninguna, solo texto");
        setSpeaking(false);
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
      window.speechSynthesis.removeEventListener("voiceschanged", speak);
      window.speechSynthesis.cancel();
      setSpeaking(false);
    };
  }, [line, talkMode, scene]);

  function stopMic() {
    recognition.current?.stop();
    recognition.current = null;
    setListening(false);
    setInterim("");
  }

  function startMic(lang: (typeof RECOGNITION_LANGS)[number]) {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setMicNote(COPY.sinMicrofono);
      return;
    }
    window.speechSynthesis?.cancel();
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      let finalText = "";
      let partial = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += piece;
        else partial += piece;
      }
      if (finalText.trim()) setDraft((current) => (current ? `${current} ${finalText.trim()}` : finalText.trim()));
      setInterim(partial);
    };
    rec.onerror = (event) => {
      if ((event.error === "language-not-supported" || event.error === "language-unavailable") && lang === "es-SV") {
        startMic("es-419");
        return;
      }
      setMicNote(event.error === "not-allowed" ? COPY.microfonoNegado : COPY.microfonoFallo);
      setListening(false);
    };
    rec.onend = () => setListening(false);
    recognition.current = rec;
    setMicNote(null);
    setListening(true);
    rec.start();
  }

  function toggleMic() {
    if (listening) {
      stopMic();
      return;
    }
    startMic("es-SV");
  }

  async function submit(text: string) {
    const trimmed = text.trim();
    const current = engineRef.current;
    if (!trimmed || busy || current.phase === "done") return;
    stopMic();
    setBusy(true);
    setBanner(null);
    const result = respond(current, trimmed, personas);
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
      <section className="scene-stage" key={scene}>
        <Robot talking={talking} />
        <article className="scene-card" key={line}>
          {scene === "interview" && engine.phase !== "done" && <p className="scene-kicker">{COPY.tareaNumero(taskNumber)}</p>}
          {notice && <p className="scene-notice">{notice}</p>}
          {error && <p className="scene-notice">{error}</p>}
          {banner && <p className="scene-notice">{banner}</p>}
          <h1 aria-live="polite">
            <TypedLine text={line} enabled onRun={setTyping} />
          </h1>

          {scene === "welcome" && (
            <button type="button" className="scene-go" onClick={() => setStarted(true)}>
              {COPY.empecemos}
            </button>
          )}

          {scene === "mode" && (
            <div className="mode-grid">
              {MODOS.map((item) => (
                <button key={item.id} type="button" className="mode-card" onClick={() => setTalkMode(item.id)}>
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
              {engine.candidates.map((person) => (
                <button key={person.id} type="button" className="choice" disabled={blocked} onClick={() => void submit(person.nombre ?? "")}>
                  <strong>{person.nombre}</strong>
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

          {showComposer && !buttonOnly && engine.phase !== "confirm_match" && (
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
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void submit(draft);
                  }
                }}
              />
              {(interim || draft) && voiceIn && <p className="scene-hint">{interim ? `${COPY.oyendo} ${interim}` : COPY.corregi}</p>}
              {micNote && <p className="scene-hint">{micNote}</p>}
              <div className="scene-actions">
                {voiceIn && (
                  <button type="button" className={`mic ${listening ? "on" : ""}`} onClick={toggleMic} disabled={!micAvailable || busy}>
                    {listening ? COPY.detener : COPY.hablar}
                  </button>
                )}
                <button type="submit" className="scene-go" disabled={blocked || !draft.trim()}>
                  {COPY.enviar}
                </button>
              </div>
              <p className="scene-hint">{COPY.enter}</p>
            </form>
          )}

          {showComposer && buttonOnly && engine.suggestion === "yesno" && (
            <div className="choice-row">
              {chips.map((chip) => (
                <button key={chip} type="button" className="choice" disabled={blocked} onClick={() => void submit(chip)}>
                  {chip}
                </button>
              ))}
            </div>
          )}

          {scene === "close" && (
            <div className="summary">
              <h2>{COPY.resumen}</h2>
              {engine.tasks.map((task: Tarea) => (
                <article key={task.id}>
                  <strong>
                    {task.alcance === "equipo" ? `${COPY.equipo}: ` : ""}
                    {task.nombre}
                  </strong>
                  <p>
                    {COPY.etiquetaCuando}: {task.periodicidad}
                  </p>
                  <p>
                    {COPY.etiquetaTiempo}: {task.duracion}
                  </p>
                  <p>
                    {COPY.etiquetaSentir}: {task.sentimiento}
                  </p>
                  {task.pasos.length > 0 && (
                    <p>
                      {COPY.etiquetaPasos}: {task.pasos.join(" · ")}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
          {mode === "local" && scene === "welcome" && <p className="scene-hint">{COPY.modoLocal}</p>}
        </article>
      </section>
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
