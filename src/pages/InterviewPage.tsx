import { useEffect, useMemo, useRef, useState } from "react";
import { Robot } from "../components/Robot";
import { useRrhh } from "../context";
import { begin, respond, type EngineState, type Suggestion } from "../lib/interview";
import type { Mensaje, Persona } from "../types";
import { areasOf, sedeLabel } from "../lib/text";

const FEELINGS = ["Me gusta", "Me motiva", "Es rutinaria", "Me estresa", "Es pesada", "Me aburre", "Depende del día"];
const FREQUENCIES = ["Todos los días", "Varias veces al día", "Una vez por semana", "Varias veces por semana", "Una vez al mes", "Cuando se solicita"];

function chipsFor(suggestion: Suggestion, state: EngineState, personas: Persona[]): string[] {
  switch (suggestion) {
    case "sede":
      return ["El Salvador", "Guatemala"];
    case "areas":
      return state.sede ? areasOf(personas, state.sede) : [];
    case "yesno":
      return ["Sí", "No"];
    case "frequency":
      return FREQUENCIES;
    case "feeling":
      return FEELINGS;
    case "more":
      return ["Sí, hay otra", "Ya terminé"];
    case "done":
      return ["Ya terminé"];
    case "step":
      return ["Listo, no hay más pasos"];
    case "managers": {
      if (!state.sede) return ["No sé"];
      const leaders = personas.filter(
        (person) => person.sede === state.sede && personas.some((child) => child.managerId === person.id),
      );
      return [...leaders.map((person) => person.nombre ?? person.cargo), "No sé"];
    }
    default:
      return [];
  }
}

type Bubble = { id: string; rol: "robot" | "persona"; texto: string };

function recognitionCtor(): (new () => SpeechRecognition) | null {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null;
}

export function InterviewPage() {
  const { store, personas, setPersonas, loading, error, mode } = useRrhh();
  const [engine, setEngine] = useState<EngineState>(() => begin());
  const [bubbles, setBubbles] = useState<Bubble[]>(() => [{ id: crypto.randomUUID(), rol: "robot", texto: begin().question }]);
  const [draft, setDraft] = useState("");
  const [interim, setInterim] = useState("");
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [voice, setVoice] = useState(true);
  const [listening, setListening] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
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

  const micAvailable = useMemo(() => recognitionCtor() !== null, []);
  const chips = chipsFor(engine.suggestion, engine, personas);
  const mood = listening ? "listen" : engine.phase === "done" ? "happy" : voice ? "talk" : "idle";

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [bubbles, engine.question]);

  useEffect(() => {
    if (!voice || typeof window === "undefined" || !window.speechSynthesis) return;
    const utterance = new SpeechSynthesisUtterance(engine.question);
    utterance.lang = "es-SV";
    utterance.rate = 1.02;
    let spoken = false;
    const speak = () => {
      if (spoken) return;
      const voices = window.speechSynthesis.getVoices();
      if (voices.length === 0) return;
      const preferred = ["es-SV", "es-MX", "es-US", "es-419", "es-ES", "es"];
      const match = preferred
        .map((code) => voices.find((item) => item.lang.toLowerCase().startsWith(code.toLowerCase())))
        .find(Boolean);
      if (match) utterance.voice = match;
      spoken = true;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    };
    speak();
    window.speechSynthesis.addEventListener("voiceschanged", speak);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", speak);
      window.speechSynthesis.cancel();
    };
  }, [engine.question, voice]);

  function stopMic() {
    recognition.current?.stop();
    recognition.current = null;
    setListening(false);
    setInterim("");
  }

  function toggleMic() {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setMicNote("El micrófono funciona en Chrome. Igual podés escribir la respuesta.");
      return;
    }
    if (listening) {
      stopMic();
      return;
    }
    window.speechSynthesis?.cancel();
    const rec = new Ctor();
    rec.lang = "es-SV";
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
      if (finalText.trim()) {
        setDraft((current) => (current ? `${current} ${finalText.trim()}` : finalText.trim()));
      }
      setInterim(partial);
    };
    rec.onerror = (event) => {
      setMicNote(
        event.error === "not-allowed"
          ? "El navegador no dio permiso al micrófono. Podés escribir la respuesta."
          : "No pude usar el micrófono. Podés escribir la respuesta.",
      );
      setListening(false);
    };
    rec.onend = () => setListening(false);
    recognition.current = rec;
    setMicNote(null);
    setListening(true);
    rec.start();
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
          setPersonas((current) =>
            current.some((item) => item.id === effect.persona.id)
              ? current.map((item) => (item.id === effect.persona.id ? effect.persona : item))
              : [...current, effect.persona],
          );
        } else if (effect.type === "ensureSession") await store.ensureSession(effect.session);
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
      setBubbles((items) => [
        ...items,
        { id: crypto.randomUUID(), rol: "persona", texto: trimmed },
        { id: crypto.randomUUID(), rol: "robot", texto: result.robotText },
      ]);
      setDraft("");
    } catch (cause) {
      if (result.state.sessionId && !current.sessionId) {
        setEngine({ ...current, sessionId: result.state.sessionId });
      }
      setBanner(cause instanceof Error ? cause.message : "No se pudo guardar. Intentá de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="interview">
      <section className="robot-panel">
        <Robot mood={mood} />
        <p className="robot-caption">
          {listening ? "Te estoy escuchando." : engine.phase === "done" ? "Entrevista guardada." : "Te hago una pregunta a la vez."}
        </p>
        <label className="switch">
          <input type="checkbox" checked={voice} onChange={(event) => setVoice(event.target.checked)} />
          El robot habla
        </label>
        {mode === "local" && (
          <p className="note">
            Modo local de este navegador. Para guardar en Supabase, poné la anon key en <code>.env.local</code> y ejecutá el SQL.
          </p>
        )}
      </section>
      <section className="conversation">
        {error && <div className="banner error">{error}</div>}
        {banner && <div className="banner error">{banner}</div>}
        <div className="thread" ref={scroller}>
          {bubbles.map((bubble) => (
            <article key={bubble.id} className={`bubble ${bubble.rol}`}>
              <span>{bubble.rol === "robot" ? "Robot" : "Vos"}</span>
              {bubble.texto}
            </article>
          ))}
        </div>
        <div className="ask">
          <p className="eyebrow">Pregunta actual{engine.sede ? ` · ${sedeLabel(engine.sede)}` : ""}</p>
          <h2>{engine.question}</h2>
          {chips.length > 0 && engine.phase !== "done" && (
            <div className="chips">
              {chips.map((chip) => (
                <button key={chip} type="button" disabled={busy || loading || Boolean(error)} onClick={() => void submit(chip)}>
                  {chip}
                </button>
              ))}
            </div>
          )}
          {engine.phase !== "done" && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void submit(draft);
              }}
            >
              <textarea
                value={draft}
                placeholder={loading ? "Cargando organigrama…" : engine.placeholder}
                disabled={busy || loading || Boolean(error)}
                rows={3}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void submit(draft);
                  }
                }}
              />
              {interim && <p className="interim">Escuchando: {interim}</p>}
              {micNote && <p className="interim">{micNote}</p>}
              <div className="composer">
                <button type="button" className={`mic ${listening ? "on" : ""}`} onClick={toggleMic} disabled={!micAvailable || busy}>
                  {listening ? "Detener micrófono" : "Hablar"}
                </button>
                <button type="submit" className="send" disabled={busy || loading || !draft.trim()}>
                  Enviar
                </button>
              </div>
              <p className="hint">Enter envía. Shift+Enter baja de línea. Revisá el texto del micrófono antes de enviarlo.</p>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
