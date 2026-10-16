/**
 * Normalización de texto de la demo (port de `apps/api/app/textos.py` y `busqueda.py`).
 * La demo corre sin servidor: la búsqueda y la comparación se resuelven en el navegador.
 */

export function sinTildes(texto: string): string {
  return texto.normalize('NFKD').replace(/[̀-ͯ]/g, '');
}

/** Minúsculas, sin tildes (ñ → n), espacios colapsados y recortados. */
export function normalizar(texto: string): string {
  return sinTildes(texto).toLowerCase().replace(/\s+/g, ' ').trim();
}

const PALABRAS_VACIAS = new Set('de del la las el los lo y e o u para a al en un una por'.split(' '));

/** Consulta sin palabras vacías ni repetidas (si todo eran vacías, el texto normalizado tal cual). */
export function normalizarConsulta(q: string): string {
  const base = normalizar(q);
  const tokens = [...new Set(base.split(' '))].filter((t) => !PALABRAS_VACIAS.has(t));
  return tokens.join(' ') || base;
}

/** Palabras sueltas (letras y dígitos) de un texto ya normalizable. */
export function palabras(texto: string): string[] {
  return normalizar(texto)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Palabras de la consulta que cuentan para buscar: sin vacías, sin repetidas y de 2+ caracteres. */
export function palabrasConsulta(q: string): string[] {
  return [...new Set(palabras(normalizarConsulta(q)))].filter((t) => t.length >= 2);
}

/** EAN «puro» (8 a 14 dígitos) o código interno de cadena (`INT-<comercio>-<código>`). */
export function esBusquedaPorEan(q: string): boolean {
  return /^[0-9]{8,14}$/.test(q) || /^INT-[0-9A-Za-z]+-\S+$/i.test(q);
}

/** Redondeo a centavos (mitad hacia arriba). */
export function dinero(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}
