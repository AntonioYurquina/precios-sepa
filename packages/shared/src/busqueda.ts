/** Lógica de la pantalla de búsqueda: categorías rápidas, recientes, orden y paginación por `limit`. */

import type { ProductoResumen } from './types';
import { normalizarTexto } from './texto';

export interface CategoriaRapida {
  etiqueta: string;
  /** Texto que se busca al tocar el chip. */
  q: string;
}

export const CATEGORIAS_RAPIDAS: readonly CategoriaRapida[] = [
  { etiqueta: 'Leche', q: 'leche' },
  { etiqueta: 'Yerba', q: 'yerba' },
  { etiqueta: 'Aceite', q: 'aceite' },
  { etiqueta: 'Arroz', q: 'arroz' },
  { etiqueta: 'Fideos', q: 'fideos' },
  { etiqueta: 'Café', q: 'café' },
  { etiqueta: 'Gaseosas', q: 'gaseosa' },
  { etiqueta: 'Limpieza', q: 'detergente' },
  { etiqueta: 'Azúcar', q: 'azúcar' },
  { etiqueta: 'Harina', q: 'harina' },
];

// ---------------------------------------------------------------------------
// Recientes
// ---------------------------------------------------------------------------

export const MAX_RECIENTES = 6;
const MIN_CARACTERES_RECIENTE = 2;
const VERSION_RECIENTES = 1;

/** Agrega una búsqueda al principio, sin duplicados (ignora mayúsculas/tildes) y con tope. */
export function agregarReciente(recientes: readonly string[], q: string, max = MAX_RECIENTES): string[] {
  const limpia = q.replace(/\s+/g, ' ').trim();
  if (limpia.length < MIN_CARACTERES_RECIENTE) return [...recientes];
  const clave = normalizarTexto(limpia);
  return [limpia, ...recientes.filter((r) => normalizarTexto(r) !== clave)].slice(0, max);
}

export function quitarReciente(recientes: readonly string[], q: string): string[] {
  const clave = normalizarTexto(q);
  return recientes.filter((r) => normalizarTexto(r) !== clave);
}

export function serializarRecientes(recientes: readonly string[]): string {
  return JSON.stringify({ v: VERSION_RECIENTES, items: recientes });
}

export function deserializarRecientes(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const datos: unknown = JSON.parse(raw);
    const crudos = Array.isArray(datos) ? datos : (datos as { items?: unknown } | null)?.items;
    if (!Array.isArray(crudos)) return [];
    let resultado: string[] = [];
    for (const c of [...crudos].reverse()) {
      if (typeof c === 'string') resultado = agregarReciente(resultado, c);
    }
    return resultado;
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Orden y «ver más»
// ---------------------------------------------------------------------------

export type OrdenBusqueda = 'relevancia' | 'precio';

export function parseOrden(valor: string | null | undefined): OrdenBusqueda {
  return valor === 'precio' ? 'precio' : 'relevancia';
}

/** «Relevancia» respeta el orden del servidor; «Más barato» pone primero el menor mejor precio (sin precio, al final). */
export function ordenarProductos(productos: readonly ProductoResumen[], orden: OrdenBusqueda): ProductoResumen[] {
  if (orden === 'relevancia') return [...productos];
  return productos
    .map((p, i) => ({ p, i }))
    .sort((a, b) => {
      const pa = a.p.mejor_precio?.precio ?? Number.POSITIVE_INFINITY;
      const pb = b.p.mejor_precio?.precio ?? Number.POSITIVE_INFINITY;
      if (pa !== pb) return pa < pb ? -1 : 1;
      return a.i - b.i;
    })
    .map(({ p }) => p);
}

export const LIMITE_INICIAL = 20;
export const LIMITE_MAXIMO = 100;
const PASO_LIMITE = 20;

export function siguienteLimite(actual: number): number {
  return Math.min(LIMITE_MAXIMO, actual + PASO_LIMITE);
}

/** Hay (probablemente) más resultados: llegaron tantos como se pidieron y todavía se puede pedir más. */
export function puedeVerMas(cantidadRecibida: number, limitePedido: number): boolean {
  return cantidadRecibida >= limitePedido && limitePedido < LIMITE_MAXIMO;
}
