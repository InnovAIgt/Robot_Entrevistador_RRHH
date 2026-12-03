import { createContext, useCallback, useContext, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { createStore, type Store } from "./lib/store";
import type { Persona } from "./types";

type RrhhContext = {
  store: Store;
  personas: Persona[];
  setPersonas: Dispatch<SetStateAction<Persona[]>>;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  mode: Store["mode"];
};

const Context = createContext<RrhhContext | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const store = useMemo(() => createStore(), []);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setPersonas(await store.loadPersonas());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cargar el organigrama.");
    } finally {
      setLoading(false);
    }
  }, [store]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const value = useMemo(
    () => ({ store, personas, setPersonas, loading, error, reload, mode: store.mode }),
    [store, personas, loading, error, reload],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useRrhh(): RrhhContext {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("useRrhh debe usarse dentro de StoreProvider");
  return ctx;
}
