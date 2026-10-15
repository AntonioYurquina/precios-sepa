/**
 * Errores del cliente de API y extracción de mensajes legibles
 * a partir del `{"detail": ...}` de FastAPI.
 */

const MENSAJE_RED =
  'No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.';

export class ApiError extends Error {
  /** Código HTTP, o 0 si ni siquiera hubo respuesta (error de red). */
  readonly status: number;
  /** El `detail` crudo que mandó el servidor, si había. */
  readonly detail: unknown;

  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }

  get esNoEncontrado(): boolean {
    return this.status === 404;
  }

  get esErrorDeRed(): boolean {
    return this.status === 0;
  }
}

export function mensajeErrorDeRed(): string {
  return MENSAJE_RED;
}

/** True si el error viene de abortar un request (AbortController). */
export function esErrorDeAbort(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

function aTexto(valor: unknown): string | null {
  if (typeof valor === 'string') {
    const t = valor.trim();
    return t === '' ? null : t;
  }
  return null;
}

/**
 * Convierte el `detail` de un error de FastAPI en un mensaje legible.
 * Acepta string, lista de objetos con `msg` (validación 422) u objeto con `msg`/`message`.
 */
export function extraerMensajeDetalle(detail: unknown): string | null {
  const directo = aTexto(detail);
  if (directo) return directo;

  if (Array.isArray(detail)) {
    const mensajes = detail
      .map((d) => {
        if (typeof d === 'string') return aTexto(d);
        if (d && typeof d === 'object') {
          const msg = aTexto((d as { msg?: unknown }).msg);
          if (!msg) return null;
          const loc = (d as { loc?: unknown }).loc;
          // Nos quedamos con el último tramo de la ubicación (ej. "cantidad").
          const campo =
            Array.isArray(loc) && loc.length > 0 && typeof loc[loc.length - 1] === 'string'
              ? (loc[loc.length - 1] as string)
              : null;
          return campo && campo !== 'body' ? `${campo}: ${msg}` : msg;
        }
        return null;
      })
      .filter((m): m is string => m !== null);
    if (mensajes.length > 0) return Array.from(new Set(mensajes)).join('. ');
    return null;
  }

  if (detail && typeof detail === 'object') {
    return (
      aTexto((detail as { msg?: unknown }).msg) ??
      aTexto((detail as { message?: unknown }).message) ??
      aTexto((detail as { detail?: unknown }).detail)
    );
  }

  return null;
}

/** Mensaje de respaldo cuando el servidor no mandó un `detail` utilizable. */
export function mensajePorEstado(status: number): string {
  if (status === 404) return 'No encontramos lo que buscabas.';
  if (status === 400 || status === 422) return 'Los datos enviados no son válidos.';
  if (status === 429) return 'Hay demasiados pedidos seguidos. Esperá un momento e intentá de nuevo.';
  if (status >= 500) return 'El servidor tuvo un problema. Probá de nuevo en unos minutos.';
  return `Algo salió mal (error ${status}).`;
}

/** Devuelve un mensaje legible para cualquier cosa que se haya lanzado. */
export function mensajeDeError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return 'Ocurrió un error inesperado.';
}
