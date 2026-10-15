/**
 * Cadenas de supermercados: nombre canónico, color/inicial para el avatar (sin assets externos)
 * y agrupación de sucursales por cadena.
 */

import { normalizarTexto } from './texto';
import type { PrecioSucursal, ResultadoSucursal } from './types';

export interface EstiloCadena {
  /** Clave estable para agrupar (nombre canónico normalizado). */
  clave: string;
  /** Nombre para mostrar («Hipermercado Carrefour» -> «Carrefour»). */
  nombre: string;
  /** Letra del avatar. */
  inicial: string;
  /** Color de fondo del avatar. Todos dan contraste AA con texto blanco. */
  color: string;
}

interface CadenaConocida {
  nombre: string;
  patron: RegExp;
  color: string;
}

/** Sobre `normalizarTexto` (minúsculas, sin tildes). Los colores evocan la marca y dan ≥4.5:1 con blanco. */
const CONOCIDAS: readonly CadenaConocida[] = [
  { nombre: 'Carrefour', patron: /carrefour/, color: '#1d4ed8' },
  { nombre: 'Jumbo', patron: /\bjumbo\b/, color: '#15803d' },
  { nombre: 'Vea', patron: /\bvea\b/, color: '#c2410c' },
  { nombre: 'Disco', patron: /\bdisco\b/, color: '#0e7490' },
  { nombre: 'DIA', patron: /\bdia\b/, color: '#dc2626' },
  { nombre: 'Changomás', patron: /chango ?mas/, color: '#b45309' },
  { nombre: 'La Anónima', patron: /\banonima\b/, color: '#0369a1' },
  { nombre: 'Coto', patron: /\bcoto\b/, color: '#9f1239' },
];

const PREFIJOS_GENERICOS = /^(?:(?:super|hiper)(?:mercados?)?|mini(?:mercado)?s?|autoservicios?)\s+/;

/** Hash FNV-1a de 32 bits: estable entre sesiones, sin dependencias. */
function hash(texto: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function inicialDe(texto: string): string {
  const m = /\p{L}/u.exec(texto);
  return m ? m[0].toUpperCase() : '?';
}

/** Estilo del avatar de una cadena: conocidas con su color, el resto con color por hash del nombre. */
export function estiloCadena(bandera: string): EstiloCadena {
  const limpio = bandera.trim();
  const normal = normalizarTexto(limpio);
  const conocida = CONOCIDAS.find((c) => c.patron.test(normal));
  if (conocida) {
    return {
      clave: normalizarTexto(conocida.nombre),
      nombre: conocida.nombre,
      inicial: inicialDe(conocida.nombre),
      color: conocida.color,
    };
  }
  const sinPrefijo = normal.replace(PREFIJOS_GENERICOS, '') || normal;
  const hue = hash(normal) % 360;
  return {
    clave: normal || 'sin-nombre',
    nombre: limpio || 'Sin nombre',
    inicial: inicialDe(sinPrefijo),
    // Luminosidad baja y fija: con texto blanco da contraste AA en cualquier tono.
    color: `hsl(${hue} 55% 30%)`,
  };
}

export function nombreCadena(bandera: string): string {
  return estiloCadena(bandera).nombre;
}

export function claveCadena(bandera: string): string {
  return estiloCadena(bandera).clave;
}

// ---------------------------------------------------------------------------
// Agrupar por cadena
// ---------------------------------------------------------------------------

export interface GrupoCadena {
  clave: string;
  nombre: string;
  /** La sucursal mejor posicionada de la cadena (la primera del ranking). */
  mejor: ResultadoSucursal;
  /** Todas las sucursales de la cadena, en orden de ranking (la primera es `mejor`). */
  sucursales: ResultadoSucursal[];
}

/**
 * Agrupa el ranking de sucursales por cadena conservando el orden: cada cadena aparece donde
 * aparece su mejor sucursal.
 */
export function agruparPorCadena(ranking: readonly ResultadoSucursal[]): GrupoCadena[] {
  const grupos = new Map<string, GrupoCadena>();
  for (const r of ranking) {
    const estilo = estiloCadena(r.sucursal.bandera);
    const existente = grupos.get(estilo.clave);
    if (existente) {
      existente.sucursales.push(r);
    } else {
      grupos.set(estilo.clave, { clave: estilo.clave, nombre: estilo.nombre, mejor: r, sucursales: [r] });
    }
  }
  return Array.from(grupos.values());
}

export interface GrupoPrecios {
  clave: string;
  nombre: string;
  /** La sucursal más barata de la cadena para este producto. */
  mejor: PrecioSucursal;
  /** Todas las sucursales de la cadena, de la más barata a la más cara. */
  filas: PrecioSucursal[];
  precioMin: number;
  precioMax: number;
  /** Cuántas sucursales de la cadena tienen exactamente el mejor precio. */
  conMejorPrecio: number;
}

/** Agrupa los precios de un producto por cadena; las cadenas quedan ordenadas por su mejor precio. */
export function agruparPreciosPorCadena(precios: readonly PrecioSucursal[]): GrupoPrecios[] {
  const ordenadas = [...precios].sort((a, b) => a.mejor_precio - b.mejor_precio);
  const grupos = new Map<string, GrupoPrecios>();
  for (const fila of ordenadas) {
    const estilo = estiloCadena(fila.sucursal.bandera);
    const existente = grupos.get(estilo.clave);
    if (existente) {
      existente.filas.push(fila);
      existente.precioMax = Math.max(existente.precioMax, fila.mejor_precio);
      if (fila.mejor_precio === existente.precioMin) existente.conMejorPrecio++;
    } else {
      grupos.set(estilo.clave, {
        clave: estilo.clave,
        nombre: estilo.nombre,
        mejor: fila,
        filas: [fila],
        precioMin: fila.mejor_precio,
        precioMax: fila.mejor_precio,
        conMejorPrecio: 1,
      });
    }
  }
  return Array.from(grupos.values());
}
