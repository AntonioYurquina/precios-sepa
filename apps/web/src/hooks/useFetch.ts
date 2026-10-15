import { useCallback, useEffect, useState, type DependencyList } from 'react';
import { ApiError, esErrorDeAbort, mensajeDeError } from '../api';

export interface EstadoFetch<T> {
  data: T | null;
  /** Mensaje legible del error, o null. */
  error: string | null;
  /** Error original (por si hace falta mirar el status). */
  errorOriginal: unknown;
  cargando: boolean;
  /** Vuelve a pedir los datos. */
  recargar: () => void;
}

interface Opciones {
  /** Si es false no se hace el pedido y se limpia el estado. */
  habilitado?: boolean;
}

/**
 * Pide datos con AbortController: cancela el request anterior al cambiar las dependencias
 * o al desmontar, y nunca pisa el estado con una respuesta vieja.
 */
export function useFetch<T>(
  pedir: (signal: AbortSignal) => Promise<T>,
  deps: DependencyList,
  { habilitado = true }: Opciones = {},
): EstadoFetch<T> {
  const [estado, setEstado] = useState<{
    data: T | null;
    error: string | null;
    errorOriginal: unknown;
    cargando: boolean;
  }>({ data: null, error: null, errorOriginal: null, cargando: habilitado });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    if (!habilitado) {
      setEstado({ data: null, error: null, errorOriginal: null, cargando: false });
      return;
    }
    const controlador = new AbortController();
    setEstado((previo) => ({ ...previo, error: null, errorOriginal: null, cargando: true }));
    pedir(controlador.signal).then(
      (data) => {
        if (controlador.signal.aborted) return;
        setEstado({ data, error: null, errorOriginal: null, cargando: false });
      },
      (error: unknown) => {
        if (controlador.signal.aborted || esErrorDeAbort(error)) return;
        setEstado({ data: null, error: mensajeDeError(error), errorOriginal: error, cargando: false });
      },
    );
    return () => controlador.abort();
    // `pedir` se redefine en cada render; las dependencias reales las pasa quien llama.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, habilitado, intento]);

  const recargar = useCallback(() => setIntento((n) => n + 1), []);
  return { ...estado, recargar };
}

export function esNoEncontrado(error: unknown): boolean {
  return error instanceof ApiError && error.esNoEncontrado;
}
