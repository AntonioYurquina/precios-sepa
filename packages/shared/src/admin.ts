/**
 * Administración: tipos del contrato `/admin/*` y lógica de presentación del estado de actualización
 * (fases, tiempos, programación, detección de fin de corrida). Sin React ni DOM.
 */

import { ApiError } from './errors';
import { formatDuracion, formatProxima } from './tiempo';

export type FaseActualizacion = 'consultando' | 'descargando' | 'cargando' | 'limpiando' | 'listo';
export type EstadoCorrida = 'en_curso' | 'ok' | 'error' | 'interrumpida';

export interface ProgresoActualizacion {
  fase: FaseActualizacion;
  /** 0–100, o null si la fase no permite estimarlo. */
  porcentaje: number | null;
  mensaje: string;
  iniciada_en: string;
  origen: 'manual' | 'automatica';
}

export interface Corrida {
  id: number;
  fecha_datos: string | null;
  estado: EstadoCorrida;
  origen: string | null;
  filas_precios: number | null;
  detalle: string | null;
  creado_en: string;
  finalizado_en: string | null;
  duracion_s: number | null;
}

export interface ProgramacionAdmin {
  automatica_activa: boolean;
  /** «HH:MM» en la zona horaria indicada. */
  hora: string;
  zona_horaria: string;
  proxima: string | null;
  reintento_min: number;
}

export interface PoliticaAdmin {
  conservar_dias: number;
}

export interface TotalesAdmin {
  sucursales: number;
  productos: number;
  precios: number;
  fecha_datos: string | null;
}

/** `GET /admin/estado`. */
export interface EstadoAdmin {
  en_curso: boolean;
  progreso: ProgresoActualizacion | null;
  ultima: Corrida | null;
  ultima_exitosa: Corrida | null;
  historial: Corrida[];
  programacion: ProgramacionAdmin;
  politica: PoliticaAdmin;
  totales: TotalesAdmin;
}

/** `POST /admin/actualizar` (202). */
export interface RespuestaActualizar {
  iniciada: boolean;
  origen: 'manual';
}

// ---------------------------------------------------------------------------
// Polling
// ---------------------------------------------------------------------------

export const POLLING_EN_CURSO_MS = 2_000;
export const POLLING_REPOSO_MS = 30_000;

/** Cada cuánto consultar el estado: rápido mientras corre una actualización, lento en reposo. */
export function intervaloPolling(enCurso: boolean): number {
  return enCurso ? POLLING_EN_CURSO_MS : POLLING_REPOSO_MS;
}

// ---------------------------------------------------------------------------
// Etiquetas
// ---------------------------------------------------------------------------

const ETIQUETAS_FASE: Record<FaseActualizacion, string> = {
  consultando: 'Consultando SEPA',
  descargando: 'Descargando los datos',
  cargando: 'Cargando los precios',
  limpiando: 'Limpiando datos viejos',
  listo: 'Listo',
};

export function etiquetaFase(fase: FaseActualizacion): string {
  return ETIQUETAS_FASE[fase] ?? 'Actualizando';
}

export type TonoCorrida = 'ok' | 'error' | 'curso' | 'aviso';

export interface EtiquetaEstado {
  texto: string;
  tono: TonoCorrida;
}

export function etiquetaEstadoCorrida(estado: EstadoCorrida): EtiquetaEstado {
  switch (estado) {
    case 'ok':
      return { texto: 'Correcta', tono: 'ok' };
    case 'error':
      return { texto: 'Con error', tono: 'error' };
    case 'en_curso':
      return { texto: 'En curso', tono: 'curso' };
    case 'interrumpida':
      return { texto: 'Interrumpida', tono: 'aviso' };
    default:
      return { texto: String(estado), tono: 'aviso' };
  }
}

export function etiquetaOrigen(origen: string | null | undefined): string {
  if (origen === 'manual') return 'Manual';
  if (origen === 'automatica') return 'Automática';
  return origen ? origen : '—';
}

/** Porcentaje entero acotado a 0–100, o null si es indeterminado. */
export function porcentajeVisible(progreso: Pick<ProgresoActualizacion, 'porcentaje'> | null): number | null {
  const p = progreso?.porcentaje;
  if (typeof p !== 'number' || !Number.isFinite(p)) return null;
  return Math.max(0, Math.min(100, Math.round(p)));
}

/** «Descargando los datos · 45 %» o solo la fase si el porcentaje es indeterminado. */
export function textoProgreso(progreso: ProgresoActualizacion): string {
  const pct = porcentajeVisible(progreso);
  return pct === null ? etiquetaFase(progreso.fase) : `${etiquetaFase(progreso.fase)} · ${pct} %`;
}

/** Frase de programación: «Se actualiza solo todos los días desde las 13:30 (zona); próxima: mañana a las 13:30». */
export function describirProgramacion(
  programacion: ProgramacionAdmin,
  ahora: Date | number = new Date(),
): string {
  if (!programacion.automatica_activa) return 'La actualización automática está desactivada.';
  const base = `Se actualiza solo todos los días desde las ${programacion.hora} (${programacion.zona_horaria})`;
  const proxima = programacion.proxima
    ? `; próxima: ${formatProxima(programacion.proxima, ahora, programacion.zona_horaria)}`
    : '';
  const reintento =
    programacion.reintento_min > 0 ? ` Si falla, reintenta cada ${programacion.reintento_min} min.` : '';
  return `${base}${proxima}.${reintento}`;
}

/** Resumen de una corrida terminada, para toasts y filas del historial. */
export function resumenCorrida(corrida: Corrida): string {
  if (corrida.estado === 'ok') {
    const filas = corrida.filas_precios !== null ? `${new Intl.NumberFormat('es-AR').format(corrida.filas_precios)} precios` : 'precios';
    const dur = corrida.duracion_s !== null ? ` en ${formatDuracion(corrida.duracion_s)}` : '';
    return `Precios actualizados: ${filas}${dur}.`;
  }
  if (corrida.estado === 'interrumpida') {
    return `La actualización se interrumpió${corrida.detalle ? `: ${corrida.detalle}` : '.'}`;
  }
  if (corrida.estado === 'error') {
    return `La actualización falló${corrida.detalle ? `: ${corrida.detalle}` : '.'}`;
  }
  return 'La actualización sigue en curso.';
}

export interface FinDeCorrida {
  resultado: 'ok' | 'error';
  corrida: Corrida | null;
  mensaje: string;
}

/**
 * Detecta el momento en que termina una actualización: pasó de «en curso» a «en reposo».
 * Devuelve null mientras nada cambió (o si todavía no teníamos un estado previo).
 */
export function detectarFinDeCorrida(previo: EstadoAdmin | null, actual: EstadoAdmin): FinDeCorrida | null {
  if (!previo || !previo.en_curso || actual.en_curso) return null;
  const corrida = actual.ultima;
  if (!corrida) return { resultado: 'ok', corrida: null, mensaje: 'La actualización terminó.' };
  return { resultado: corrida.estado === 'ok' ? 'ok' : 'error', corrida, mensaje: resumenCorrida(corrida) };
}

// ---------------------------------------------------------------------------
// Errores
// ---------------------------------------------------------------------------

export type TipoErrorAdmin = 'token' | 'en_curso' | 'deshabilitada' | 'red' | 'otro';

export const VARIABLE_TOKEN_ADMIN = 'ADMIN_TOKEN';

/** Clasifica un error de los endpoints de administración para decidir qué mostrar. */
export function clasificarErrorAdmin(error: unknown): TipoErrorAdmin {
  if (!(error instanceof ApiError)) return 'otro';
  if (error.status === 0) return 'red';
  if (error.status === 401 || error.status === 403) return 'token';
  if (error.status === 409) return 'en_curso';
  if (error.status === 503) return 'deshabilitada';
  return 'otro';
}

/** Mensaje claro para cada tipo de error de administración. */
export function mensajeErrorAdmin(error: unknown): string {
  const detalle = error instanceof ApiError ? error.message : null;
  switch (clasificarErrorAdmin(error)) {
    case 'token':
      return 'El token no es válido. Revisalo e intentá de nuevo.';
    case 'en_curso':
      return 'Ya hay una actualización en curso. Te mostramos cómo va.';
    case 'deshabilitada':
      return `La administración está deshabilitada en el servidor. Definí el token (${VARIABLE_TOKEN_ADMIN}) en el .env de la API y reiniciala.${detalle ? ` (${detalle})` : ''}`;
    case 'red':
      return 'No pudimos conectar con la API. Revisá que esté en marcha e intentá de nuevo.';
    default:
      return detalle ?? 'Ocurrió un error inesperado.';
  }
}
