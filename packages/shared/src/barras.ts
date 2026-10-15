/** Datos para las barras comparativas de totales por cadena (el dibujo lo hace la UI con CSS). */

import type { GrupoCadena } from './cadenas';

export interface BarraComparativa {
  clave: string;
  etiqueta: string;
  total: number;
  /** Ancho de la barra (0–100) relativo al total más alto de las barras mostradas. */
  anchoPct: number;
  /** Es la primera del ranking (la recomendada). */
  esMejor: boolean;
  /** Total de esta opción menos el de la mejor (puede ser negativo si tiene menos productos). */
  diferencia: number;
  /** Diferencia relativa a la mejor, en % redondeado. */
  diferenciaPct: number;
  encontrados: number;
  faltantes: number;
  /** Tiene todos los productos de la lista. */
  completa: boolean;
}

const ANCHO_MINIMO_PCT = 8;

/**
 * Barras de las `max` mejores cadenas (en orden de ranking), cada una con su diferencia contra la mejor.
 * Las cadenas con productos faltantes se marcan: su total más bajo no es comparable.
 */
export function barrasComparativas(grupos: readonly GrupoCadena[], max = 5): BarraComparativa[] {
  const elegidos = grupos.slice(0, Math.max(0, max));
  const mejor = elegidos[0]?.mejor.total ?? 0;
  const techo = Math.max(0, ...elegidos.map((g) => g.mejor.total));

  return elegidos.map((g, i) => {
    const total = g.mejor.total;
    const diferencia = Math.round((total - mejor) * 100) / 100;
    return {
      clave: g.clave,
      etiqueta: g.nombre,
      total,
      anchoPct: techo > 0 ? Math.max(ANCHO_MINIMO_PCT, Math.round((total / techo) * 1000) / 10) : 0,
      esMejor: i === 0,
      diferencia,
      diferenciaPct: mejor > 0 ? Math.round((diferencia / mejor) * 100) : 0,
      encontrados: g.mejor.items_encontrados,
      faltantes: g.mejor.items_faltantes.length,
      completa: g.mejor.items_faltantes.length === 0,
    };
  });
}
