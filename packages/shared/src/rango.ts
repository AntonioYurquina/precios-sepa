import { formatPrecio } from './format';

export interface RangoPrecios {
  min: number;
  max: number;
  diferencia: number;
  /** Diferencia entre el más caro y el más barato, en % del más barato (entero). */
  diferenciaPct: number;
  /** Hay diferencia real entre el mínimo y el máximo. */
  hayRango: boolean;
}

/** Rango de precios (mejor precio de cada sucursal). Null si no hay precios. */
export function rangoDePrecios(precios: readonly { mejor_precio: number }[]): RangoPrecios | null {
  if (precios.length === 0) return null;
  const valores = precios.map((p) => p.mejor_precio);
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const diferencia = Math.round((max - min) * 100) / 100;
  return {
    min,
    max,
    diferencia,
    diferenciaPct: min > 0 ? Math.round((diferencia / min) * 100) : 0,
    hayRango: diferencia > 0.005,
  };
}

/** «de $ 2.800,00 a $ 3.500,00 (diferencia 25 %)» o «mismo precio en todas las sucursales». */
export function textoRangoPrecios(rango: RangoPrecios): string {
  if (!rango.hayRango) return 'Mismo precio en todas las sucursales';
  return `de ${formatPrecio(rango.min)} a ${formatPrecio(rango.max)} (diferencia ${rango.diferenciaPct} %)`;
}
