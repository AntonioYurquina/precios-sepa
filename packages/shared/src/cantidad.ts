/** Cantidades de la lista de compras: parseo, límites y redondeo. */

export const CANTIDAD_MIN = 0.001;
export const CANTIDAD_MAX = 9999;

/**
 * Normaliza una cantidad numérica: redondea a 3 decimales y valida el rango.
 * Devuelve `null` si no es una cantidad utilizable (NaN, <= 0, infinita).
 */
export function normalizarCantidad(valor: number): number | null {
  if (!Number.isFinite(valor)) return null;
  const redondeado = Math.round(valor * 1000) / 1000;
  if (redondeado < CANTIDAD_MIN) return null;
  return Math.min(redondeado, CANTIDAD_MAX);
}

/**
 * Parsea una cantidad escrita por una persona. Acepta "2", "2,5", "2.5",
 * "1.000,5" y "1,000.5" (el último separador es el decimal). Devuelve `null` si no se entiende.
 */
export function parseCantidad(texto: string): number | null {
  let t = texto.trim().replace(/\s+/g, '');
  if (t === '') return null;
  if (!/^\d[\d.,]*$/.test(t)) return null;

  const ultimaComa = t.lastIndexOf(',');
  const ultimoPunto = t.lastIndexOf('.');

  if (ultimaComa !== -1 && ultimoPunto !== -1) {
    // Hay ambos: el que aparece último es el decimal y el otro es separador de miles.
    const decimal = ultimaComa > ultimoPunto ? ',' : '.';
    const miles = decimal === ',' ? '.' : ',';
    t = t.split(miles).join('').replace(decimal, '.');
  } else if (ultimaComa !== -1) {
    // Solo comas: una sola es decimal; varias son miles ("1,000,000").
    t = t.indexOf(',') === ultimaComa ? t.replace(',', '.') : t.split(',').join('');
  } else if (ultimoPunto !== -1 && t.indexOf('.') !== ultimoPunto) {
    // Varios puntos: miles ("1.000.000").
    t = t.split('.').join('');
  }

  const numero = Number(t);
  if (!Number.isFinite(numero)) return null;
  return normalizarCantidad(numero);
}
