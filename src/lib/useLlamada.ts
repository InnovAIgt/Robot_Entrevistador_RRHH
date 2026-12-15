import { useCallback, useRef, useState } from "react";
import { COPY } from "../copy/ian";
import type { Store } from "./store";
import { guionDeVoz } from "./guionVoz";
import { armarLlamada, type EntrevistaVoz, type LineaVoz } from "./guardarLlamada";
import type { Persona, Tarea } from "../types";

type Fase = "idle" | "conectando" | "viva" | "guardando" | "lista";

type DatosLlamada = {
  call_id: string;
  access_token: string;
  transport?: "gateway" | "livekit";
  ice_servers?: RTCIceServer[];
};

function volumen(muestras: Float32Array): number {
  let suma = 0;
  const paso = 32;
  let cuenta = 0;
  for (let index = 0; index < muestras.length; index += paso) {
    suma += muestras[index] * muestras[index];
    cuenta += 1;
  }
  return cuenta ? Math.sqrt(suma / cuenta) : 0;
}

export function useLlamada({
  personas,
  store,
  setPersonas,
  onLista,
  onFallo,
  onAviso,
}: {
  personas: Persona[];
  store: Store;
  setPersonas: (value: Persona[] | ((lista: Persona[]) => Persona[])) => void;
  onLista: (pregunta: string, tareas: Tarea[]) => void;
  onFallo: (mensaje: string) => void;
  onAviso: (mensaje: string) => void;
}) {
  const [fase, setFase] = useState<Fase>("idle");
  const [hablando, setHablando] = useState(false);
  const [tareas, setTareas] = useState<TareaViva[]>([]);
  const personasRef = useRef(personas);
  const storeRef = useRef(store);
  const onListaRef = useRef(onLista);
  const onFalloRef = useRef(onFallo);
  const onAvisoRef = useRef(onAviso);
  const setPersonasRef = useRef(setPersonas);
  personasRef.current = personas;
  storeRef.current = store;
  onListaRef.current = onLista;
  onFalloRef.current = onFallo;
  onAvisoRef.current = onAviso;
  setPersonasRef.current = setPersonas;
  const clientRef = useRef<{ stopCall: () => void } | null>(null);
  const corriendo = useRef(false);
  const cortada = useRef(false);
  const guardar = useRef(true);
  const viva = useRef(false);
  const cerrando = useRef(false);
  const callId = useRef("");
  const ultimo = useRef<{ lineas: LineaVoz[]; entrevista: EntrevistaVoz | null } | null>(null);
  const sondeo = useRef<number | null>(null);

  const pararSondeo = () => {
    if (sondeo.current) {
      window.clearInterval(sondeo.current);
      sondeo.current = null;
    }
  };

  const sondear = useCallback(async (id: string) => {
    try {
      const respuesta = await fetch("/api/voz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "tareas", call_id: id }),
      });
      if (!respuesta.ok) return;
      const datos = (await respuesta.json()) as { tareas?: Array<{ nombre?: string; duracion?: string; periodicidad?: string }> };
      if (!Array.isArray(datos.tareas)) return;
      const siguientes = datos.tareas
        .map((tarea) => ({
          id: `viva:${(tarea.nombre || "").trim().toLocaleLowerCase("es")}`,
          nombre: String(tarea.nombre || "").trim(),
          duracion: String(tarea.duracion || "").trim(),
          periodicidad: String(tarea.periodicidad || "").trim(),
          alcance: "propia" as const,
        }))
        .filter((tarea) => tarea.nombre && tarea.duracion && tarea.periodicidad);
      setTareas((actual) => {
        if (actual.length === siguientes.length && actual.every((tarea, index) => tarea.id === siguientes[index]?.id)) return actual;
        return siguientes;
      });
    } catch {
      // El siguiente sondeo vuelve a intentar. La llamada sigue.
    }
  }, []);

  const empezarSondeo = useCallback(
    (id: string) => {
      pararSondeo();
      void sondear(id);
      sondeo.current = window.setInterval(() => void sondear(id), 1500);
    },
    [sondear],
  );

  const soltar = (permiso: Promise<MediaStream> | null) => {
    permiso?.then((stream) => stream.getTracks().forEach((track) => track.stop())).catch(() => undefined);
  };

  const persistir = useCallback(async (lineas: LineaVoz[], entrevista: EntrevistaVoz | null) => {
    const armada = armarLlamada(personasRef.current, lineas, entrevista);
    if (!armada) {
      onFalloRef.current(COPY.vozSinNombre);
      return;
    }
    if (armada.nueva) {
      await storeRef.current.upsertPersona(armada.persona);
      setPersonasRef.current((lista) =>
        lista.some((item) => item.id === armada.persona.id)
          ? lista.map((item) => (item.id === armada.persona.id ? armada.persona : item))
          : [...lista, armada.persona],
      );
    }
    await storeRef.current.clearInterview(armada.persona.id);
    await storeRef.current.ensureSession(armada.sesion);
    for (const task of armada.tareas) await storeRef.current.saveTask(task);
    if (armada.mensajes.length > 0) await storeRef.current.addMensajes(armada.mensajes);
    await storeRef.current.completeSession(armada.sesion.id);
    setFase("lista");
    onListaRef.current(COPY.gracias(armada.persona.nombre ?? "", armada.tareas.length), armada.tareas);
  }, []);

  const cerrar = useCallback(async (id: string) => {
    if (cerrando.current || !guardar.current) return;
    cerrando.current = true;
    setFase("guardando");
    setHablando(false);
    let lineas: LineaVoz[] = [];
    let entrevista: EntrevistaVoz | null = null;
    try {
      for (let intento = 0; intento < 4; intento += 1) {
        const respuesta = await fetch("/api/voz", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accion: "cerrar", call_id: id }),
        });
        if (!respuesta.ok) break;
        const datos = (await respuesta.json()) as { listo?: boolean; lineas?: LineaVoz[]; entrevista?: EntrevistaVoz | null };
        lineas = Array.isArray(datos.lineas) ? datos.lineas : lineas;
        entrevista = datos.entrevista ?? entrevista;
        if (datos.listo) break;
        await new Promise((resolve) => window.setTimeout(resolve, 1500));
      }
      ultimo.current = { lineas, entrevista };
      await persistir(lineas, entrevista);
    } catch (error) {
      setFase("idle");
      onAvisoRef.current(error instanceof Error ? error.message : COPY.vozFallo);
    } finally {
      corriendo.current = false;
    }
  }, [persistir]);

  const start = useCallback(() => {
    if (corriendo.current) return;
    window.speechSynthesis?.cancel();
    corriendo.current = true;
    cortada.current = false;
    setTareas([]);
    pararSondeo();
    guardar.current = true;
    viva.current = false;
    cerrando.current = false;
    setFase("conectando");
    const permiso = navigator.mediaDevices?.getUserMedia ? navigator.mediaDevices.getUserMedia({ audio: true }) : null;
    const modulo = import("retell-client-js-sdk");
    void (async () => {
      try {
        const { inicio, guion } = guionDeVoz(personasRef.current);
        const respuesta = await fetch("/api/voz", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accion: "empezar", inicio, guion }),
        });
        const stream = await permiso;
        stream?.getTracks().forEach((track) => track.stop());
        if (cortada.current) {
          corriendo.current = false;
          return;
        }
        if (!respuesta.ok) throw new Error("voz");
        const datos = (await respuesta.json()) as DatosLlamada;
        if (!datos.call_id || !datos.access_token || (datos.transport && datos.transport !== "gateway")) throw new Error("voz");
        const { RetellWebClient } = await modulo;
        const client = new RetellWebClient();
        clientRef.current = client;
        callId.current = datos.call_id;
        client.on("call_started", () => {
          viva.current = true;
          setFase("viva");
          if (callId.current) empezarSondeo(callId.current);
        });
        client.on("audio", (muestras: Float32Array) => {
          setHablando(volumen(muestras) > 0.02);
        });
        client.on("error", () => {
          if (!viva.current) {
            pararSondeo();
            guardar.current = false;
            client.stopCall();
            corriendo.current = false;
            onFalloRef.current(COPY.vozFallo);
          }
        });
        client.on("call_ended", () => {
          pararSondeo();
          setHablando(false);
          if (guardar.current && callId.current) void cerrar(callId.current);
          else corriendo.current = false;
        });
        await client.startCall({
          accessToken: datos.access_token,
          callId: datos.call_id,
          transport: "gateway",
          iceServers: datos.ice_servers,
          emitRawAudioSamples: true,
        });
        try {
          await client.startAudioPlayback();
        } catch {
          // La llamada ya está abierta. Si el audio no se reanuda, no la cortamos.
        }
      } catch {
        pararSondeo();
        soltar(permiso);
        corriendo.current = false;
        if (!cortada.current) onFalloRef.current(COPY.vozFallo);
      }
    })();
  }, [cerrar, empezarSondeo]);

  const terminar = useCallback(() => {
    const client = clientRef.current;
    if (!client || !viva.current) {
      cortada.current = true;
      guardar.current = false;
      client?.stopCall();
      corriendo.current = false;
      onFalloRef.current(COPY.vozFallo);
      return;
    }
    guardar.current = true;
    client.stopCall();
  }, []);

  const cortar = useCallback(() => {
    cortada.current = true;
    guardar.current = viva.current;
    pararSondeo();
    clientRef.current?.stopCall();
    if (!viva.current) corriendo.current = false;
  }, []);

  const reintentar = useCallback(() => {
    if (!ultimo.current) return;
    setFase("guardando");
    void persistir(ultimo.current.lineas, ultimo.current.entrevista).catch((error: unknown) => {
      setFase("idle");
      onAvisoRef.current(error instanceof Error ? error.message : COPY.vozFallo);
    });
  }, [persistir]);

  return { fase, hablando, tareas, start, terminar, cortar, reintentar };
}

export type TareaViva = {
  id: string;
  nombre: string;
  duracion: string;
  periodicidad: string;
  alcance: "propia";
};
