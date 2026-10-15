/**
 * Persistencia y vigencia del último resultado de «Comparar»: así la persona vuelve a la app
 * y ve lo que había calculado, sabiendo si sigue siendo confiable.
 */

import { normalizarComparacion } from './client';
import { mismoDia, tiempoRelativo } from './tiempo';
import type { CompararResponse } from './types';

const VERSION_RESULTADO = 1;

export interface ResultadoGuardado {
  respuesta: CompararResponse;
  /** Firma del request con que se calculó (ver `firmaRequest`). */
  firma: string;
  /** Momento en que se guardó (ISO con hora). */
  guardadoEn: string;
}

export function crearResultadoGuardado(
  respuesta: CompararResponse,
  firma: string,
  ahora: Date | number = new Date(),
): ResultadoGuardado {
  return { respuesta, firma, guardadoEn: new Date(ahora).toISOString() };
}

export function serializarResultado(resultado: ResultadoGuardado): string {
  return JSON.stringify({ v: VERSION_RESULTADO, ...resultado });
}

/** Lee un resultado guardado; ante cualquier problema (formato viejo, datos rotos) devuelve null. */
export function deserializarResultado(raw: string | null | undefined): ResultadoGuardado | null {
  if (!raw) return null;
  try {
    const datos = JSON.parse(raw) as Record<string, unknown> | null;
    if (!datos || typeof datos !== 'object' || datos.v !== VERSION_RESULTADO) return null;
    const { firma, guardadoEn, respuesta } = datos;
    if (typeof firma !== 'string' || typeof guardadoEn !== 'string' || !Number.isFinite(Date.parse(guardadoEn))) {
      return null;
    }
    if (!respuesta || typeof respuesta !== 'object' || !Array.isArray((respuesta as { por_sucursal?: unknown }).por_sucursal)) {
      return null;
    }
    return { respuesta: normalizarComparacion(respuesta as Partial<CompararResponse>), firma, guardadoEn };
  } catch {
    return null;
  }
}

export type MotivoVigencia = 'actual' | 'lista' | 'dia';

export interface VigenciaResultado {
  motivo: MotivoVigencia;
  /** El resultado ya no refleja la lista actual o es de otro día. */
  desactualizado: boolean;
  /** «hace 5 minutos», «ayer», «el 03/09/2026». */
  antiguedad: string;
  /** Texto de aviso para la persona (null si el resultado está al día). */
  aviso: string | null;
}

function frase(antiguedad: string): string {
  return antiguedad.startsWith('el ') ? `del ${antiguedad.slice(3)}` : antiguedad;
}

/**
 * Decide si un resultado guardado sigue vigente:
 * - cambió la lista, la localidad o las promos -> «lista» (más grave: ya no corresponde a lo que se ve);
 * - es de otro día -> «dia» (los precios pueden haber cambiado);
 * - si no, está «actual».
 */
export function evaluarVigencia(
  guardado: Pick<ResultadoGuardado, 'firma' | 'guardadoEn'>,
  firmaActual: string,
  ahora: Date | number = new Date(),
): VigenciaResultado {
  const antiguedad = tiempoRelativo(guardado.guardadoEn, ahora);

  if (guardado.firma !== firmaActual) {
    return {
      motivo: 'lista',
      desactualizado: true,
      antiguedad,
      aviso: `Cambiaste la lista, la localidad o las promociones desde esta comparación (resultado ${frase(antiguedad)}).`,
    };
  }
  if (!mismoDia(guardado.guardadoEn, ahora)) {
    return {
      motivo: 'dia',
      desactualizado: true,
      antiguedad,
      aviso: `Resultado ${frase(antiguedad)}; los precios pueden haber cambiado.`,
    };
  }
  return { motivo: 'actual', desactualizado: false, antiguedad, aviso: null };
}
