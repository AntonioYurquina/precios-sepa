/**
 * Promociones: vencimientos, leyendas recortadas y conteos para los avisos del resultado.
 * Todo con fechas ISO (YYYY-MM-DD) y sin zonas horarias: «hoy» se pasa de afuera para poder testearlo.
 */

import { formatFechaCorta } from './format';
import type { CompararResponse, PrecioSucursal } from './types';

/** Una promo que vence en esta cantidad de días (o menos) se destaca. */
export const DIAS_VENCE_PRONTO = 7;

const LARGO_LEYENDA_CORTA = 90;
const MS_POR_DIA = 24 * 60 * 60 * 1000;

function dosDigitos(n: number): string {
  return String(n).padStart(2, '0');
}

/** Fecha local de hoy en ISO (YYYY-MM-DD). */
export function fechaIsoLocal(fecha: Date = new Date()): string {
  return `${fecha.getFullYear()}-${dosDigitos(fecha.getMonth() + 1)}-${dosDigitos(fecha.getDate())}`;
}

function aDiaUtc(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(t) ? t : null;
}

/** Días entre dos fechas ISO (`hasta` - `hoy`); null si alguna no es una fecha válida. */
export function diasHasta(hastaIso: string, hoyIso: string): number | null {
  const hasta = aDiaUtc(hastaIso);
  const hoy = aDiaUtc(hoyIso);
  if (hasta === null || hoy === null) return null;
  return Math.round((hasta - hoy) / MS_POR_DIA);
}

export interface VencimientoPromo {
  /** «vence el 18/10», «vence hoy», «vence mañana» o «venció el 18/10». */
  texto: string;
  /** Días que faltan (negativo si ya venció). */
  dias: number;
  /** Vence en ≤ 7 días (o ya venció): hay que destacarla. */
  urgente: boolean;
  vencida: boolean;
}

/** Describe el vencimiento de una promo, o null si no hay fecha (o no se entiende). */
export function describirVencimiento(
  hasta: string | null | undefined,
  hoyIso: string = fechaIsoLocal(),
): VencimientoPromo | null {
  if (!hasta) return null;
  const dias = diasHasta(hasta, hoyIso);
  if (dias === null) return null;
  const corta = formatFechaCorta(hasta);
  const texto =
    dias < 0 ? `venció el ${corta}` : dias === 0 ? 'vence hoy' : dias === 1 ? 'vence mañana' : `vence el ${corta}`;
  return { texto, dias, urgente: dias <= DIAS_VENCE_PRONTO, vencida: dias < 0 };
}

export interface LeyendaRecortada {
  /** Texto a mostrar cuando está colapsado (con «…» si se cortó). */
  corto: string;
  /** Texto completo, con los espacios normalizados. */
  completo: string;
  truncada: boolean;
}

/** Recorta una leyenda larga en un límite de palabra para mostrar una versión corta. */
export function recortarLeyenda(texto: string, max: number = LARGO_LEYENDA_CORTA): LeyendaRecortada {
  const completo = texto.replace(/\s+/g, ' ').trim();
  if (completo.length <= max) return { corto: completo, completo, truncada: false };
  const hasta = completo.slice(0, max);
  const ultimoEspacio = hasta.lastIndexOf(' ');
  const corte = ultimoEspacio > max * 0.6 ? hasta.slice(0, ultimoEspacio) : hasta;
  return { corto: `${corte.replace(/[\s,;:.\-–]+$/, '')}…`, completo, truncada: true };
}

export interface PromoDeFila {
  precio: number;
  desc: string | null;
  hasta: string | null;
}

/** Promos informadas en una fila de `GET /productos/{ean}/precios` (en orden, sin las vacías). */
export function promosDeFila(fila: PrecioSucursal): PromoDeFila[] {
  const promos: PromoDeFila[] = [];
  if (fila.precio_promo1 !== null && fila.precio_promo1 !== undefined) {
    promos.push({ precio: fila.precio_promo1, desc: fila.promo1_desc, hasta: fila.promo1_hasta ?? null });
  }
  if (fila.precio_promo2 !== null && fila.precio_promo2 !== undefined) {
    promos.push({ precio: fila.precio_promo2, desc: fila.promo2_desc, hasta: fila.promo2_hasta ?? null });
  }
  return promos;
}

/** La promo que da el mejor precio de la fila, si el mejor precio es de promo. */
export function promoGanadora(fila: PrecioSucursal): PromoDeFila | null {
  if (!fila.es_promo) return null;
  return promosDeFila(fila).find((p) => p.precio === fila.mejor_precio) ?? null;
}

export interface ConteoPromos {
  enPromo: number;
  total: number;
}

/** Cuántos de los ítems usan un precio de promo. */
export function contarPromos(items: readonly { es_promo: boolean }[]): ConteoPromos {
  return { enPromo: items.filter((i) => i.es_promo).length, total: items.length };
}

/** La comparación incluyó promos (las APIs viejas no mandan el campo: se asume que sí). */
export function incluyoPromos(respuesta: Pick<CompararResponse, 'incluir_promos'>): boolean {
  return respuesta.incluir_promos !== false;
}

/** «3 de 5 productos están en promoción». */
export function textoConteoPromos({ enPromo, total }: ConteoPromos): string {
  const verbo = enPromo === 1 ? 'está' : 'están';
  return `${enPromo} de ${total} ${total === 1 ? 'producto' : 'productos'} ${verbo} en promoción`;
}
