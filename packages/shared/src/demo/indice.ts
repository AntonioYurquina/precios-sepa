/**
 * Índice de productos de la captura y búsqueda por texto en el navegador.
 *
 * La API real usa `word_similarity` de pg_trgm; acá se aproxima con cobertura de palabras
 * (exacta, por prefijo o con un error de tipeo), que rinde parecido para búsquedas de supermercado.
 */
import { esBusquedaPorEan, normalizar, palabras, palabrasConsulta } from './texto';

/** [ean, descripcion, marca, presentacion, ean_valido(0|1), sucursales, precio, bandera, sucursal_id, es_promo(0|1)] */
export type FilaProducto = [
  string,
  string,
  string | null,
  string | null,
  number,
  number,
  number | null,
  string | null,
  string | null,
  number,
];

export interface IndiceProductos {
  filas: readonly FilaProducto[];
  palabrasDesc: string[][];
  porEan: Map<string, number>;
}

export function construirIndice(filas: readonly FilaProducto[]): IndiceProductos {
  const porEan = new Map<string, number>();
  const palabrasDesc = filas.map((f, i) => {
    porEan.set(f[0], i);
    return palabras(`${f[1]} ${f[2] ?? ''}`);
  });
  return { filas, palabrasDesc, porEan };
}

/** ¿Difieren en a lo sumo una inserción, borrado o sustitución? */
function distanciaMaxima1(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (i === a.length || i === b.length) return Math.abs(a.length - b.length) <= 1;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

function puntajePalabra(t: string, descripcion: readonly string[]): number {
  let mejor = 0;
  for (const d of descripcion) {
    if (d === t) return 1;
    if (t.length >= 3 && d.startsWith(t)) mejor = Math.max(mejor, 0.9);
    else if (d.length >= 4 && t.startsWith(d)) mejor = Math.max(mejor, 0.85);
    else if (t.length >= 6 && d.length >= 6 && distanciaMaxima1(t, d)) mejor = Math.max(mejor, 0.7);
  }
  return mejor;
}

/** Qué parte de la consulta está en la descripción (0 a 1). */
export function puntaje(consulta: readonly string[], descripcion: readonly string[]): number {
  if (consulta.length === 0) return 0;
  let suma = 0;
  for (const t of consulta) suma += puntajePalabra(t, descripcion);
  return suma / consulta.length;
}

export const UMBRAL_BUSQUEDA = 0.7;
export const UMBRAL_CANDIDATO = 0.45;
export const UMBRAL_RESUELTO = 0.85;
export const MAX_CANDIDATOS = 3;

export interface Coincidencia {
  indice: number;
  puntaje: number;
}

function coincidencias(indice: IndiceProductos, q: string, minimo: number): Coincidencia[] {
  const consulta = palabrasConsulta(q);
  if (consulta.length === 0) return [];
  const salida: Coincidencia[] = [];
  for (let i = 0; i < indice.filas.length; i++) {
    const p = puntaje(consulta, indice.palabrasDesc[i]!);
    if (p >= minimo) salida.push({ indice: i, puntaje: p });
  }
  return salida;
}

/** Búsqueda de `GET /productos`: EAN exacto, o texto ordenado por parecido (y descripción más corta). */
export function buscar(indice: IndiceProductos, q: string, limite: number): FilaProducto[] {
  const texto = q.trim();
  if (!texto) return [];
  if (esBusquedaPorEan(texto)) {
    const ean = /^int-/i.test(texto) ? `INT-${texto.slice(4)}` : texto;
    const i = indice.porEan.get(ean);
    return i === undefined ? [] : [indice.filas[i]!];
  }
  const umbral = palabrasConsulta(texto).length > 1 ? 0.6 : UMBRAL_BUSQUEDA;
  return coincidencias(indice, texto, umbral)
    .sort((a, b) => {
      const fa = indice.filas[a.indice]!;
      const fb = indice.filas[b.indice]!;
      return b.puntaje - a.puntaje || fa[1].length - fb[1].length || (fa[1] < fb[1] ? -1 : fa[1] > fb[1] ? 1 : 0);
    })
    .slice(0, limite)
    .map((c) => indice.filas[c.indice]!);
}

export interface CandidatoDemo {
  ean: string;
  descripcion: string;
  puntaje: number;
}

/** Candidatos para un renglón sin EAN: por parecido, y a igualdad el que está en más sucursales. */
export function candidatos(indice: IndiceProductos, q: string): CandidatoDemo[] {
  return coincidencias(indice, q, UMBRAL_CANDIDATO)
    .sort((a, b) => {
      const fa = indice.filas[a.indice]!;
      const fb = indice.filas[b.indice]!;
      return b.puntaje - a.puntaje || fb[5] - fa[5] || fa[1].length - fb[1].length || (fa[0] < fb[0] ? -1 : 1);
    })
    .slice(0, MAX_CANDIDATOS + 2)
    .map((c) => ({ ean: indice.filas[c.indice]![0], descripcion: indice.filas[c.indice]![1], puntaje: c.puntaje }));
}

export { normalizar };
