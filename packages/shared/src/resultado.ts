/**
 * Helpers para interpretar la respuesta de `POST /listas/comparar` y para mostrar
 * sucursales y localidades. Sin React ni DOM.
 */

import { capitalizarPalabras } from './texto';
import type {
  CompararResponse,
  ItemNoEncontrado,
  ResultadoSucursal,
  Sucursal,
  SucursalComparada,
} from './types';

/** Diferencias menores a un centavo se consideran ruido de redondeo. */
const UMBRAL_AHORRO = 0.005;

/** Devuelve el ahorro solo si es una cifra positiva y significativa. */
export function ahorroSignificativo(valor: number | null | undefined): number | null {
  return typeof valor === 'number' && Number.isFinite(valor) && valor > UMBRAL_AHORRO ? valor : null;
}

/**
 * Solo acepta enlaces http(s): evita que un `javascript:` o `data:` que llegue por la API
 * termine como `href`. Devuelve `null` si no hay un enlace usable.
 */
export function urlSegura(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parseada = new URL(url.trim());
    return parseada.protocol === 'http:' || parseada.protocol === 'https:' ? parseada.toString() : null;
  } catch {
    return null;
  }
}

/** Sucursal recomendada: la que indica `recomendacion` o, si no, la primera del ranking. */
export function sucursalRecomendada(respuesta: CompararResponse): ResultadoSucursal | null {
  const primera = respuesta.por_sucursal[0] ?? null;
  const id = respuesta.recomendacion?.sucursal_id;
  if (!id) return primera;
  return respuesta.por_sucursal.find((s) => s.sucursal.id === id) ?? primera;
}

/** «Dirección, Localidad» (lo que haya). */
export function ubicacionSucursal(sucursal: Pick<SucursalComparada, 'direccion' | 'localidad'>): string {
  const partes = [sucursal.direccion, sucursal.localidad]
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p));
  // Evita «Salta, Salta» cuando la dirección ya termina con la localidad.
  if (partes.length === 2 && partes[0]!.toLowerCase().endsWith(partes[1]!.toLowerCase())) {
    return partes[0]!;
  }
  return partes.join(', ');
}

/** Mapa EAN -> descripción con todo lo que sabemos de la comparación. */
export function descripcionesPorEan(respuesta: CompararResponse): Map<string, string> {
  const mapa = new Map<string, string>();
  for (const r of respuesta.resueltos) mapa.set(r.ean, r.descripcion);
  for (const s of respuesta.por_sucursal) {
    for (const d of s.detalle) if (!mapa.has(d.ean)) mapa.set(d.ean, d.descripcion);
  }
  for (const g of respuesta.mejor_combinacion?.por_bandera ?? []) {
    for (const i of g.items) if (!mapa.has(i.ean)) mapa.set(i.ean, i.descripcion);
  }
  return mapa;
}

/** Total de productos que se intentaron comparar en una sucursal. */
export function totalProductosSucursal(s: ResultadoSucursal): number {
  return s.items_encontrados + s.items_faltantes.length;
}

/** Texto de un ítem no encontrado: su descripción o su EAN. */
export function etiquetaNoEncontrado(item: ItemNoEncontrado): string {
  return item.q?.trim() || (item.ean ? `EAN ${item.ean}` : 'Producto sin identificar');
}

// ---------------------------------------------------------------------------
// Localidades (derivadas de GET /sucursales)
// ---------------------------------------------------------------------------

export interface OpcionLocalidad {
  /** Valor exacto que se manda a la API. */
  valor: string;
  /** Texto para mostrar. */
  etiqueta: string;
}

/** "SALTA" -> "Salta"; lo que ya viene en minúsculas/mixto se deja igual. */
export function etiquetaLocalidad(valor: string): string {
  const v = valor.trim();
  return v === v.toUpperCase() && v !== v.toLowerCase() ? capitalizarPalabras(v) : v;
}

/** Localidades distintas (por valor exacto), ordenadas alfabéticamente en español. */
export function localidadesDeSucursales(
  sucursales: readonly Pick<Sucursal, 'localidad'>[],
): OpcionLocalidad[] {
  const valores = new Set<string>();
  for (const s of sucursales) {
    const v = s.localidad?.trim();
    if (v) valores.add(v);
  }
  return Array.from(valores)
    .map((valor) => ({ valor, etiqueta: etiquetaLocalidad(valor) }))
    .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es', { sensitivity: 'base' }));
}
