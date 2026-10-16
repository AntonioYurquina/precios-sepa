/**
 * Elección del precio de una fila (lista vs promos) y vigencia de las promos.
 * Port 1:1 de `apps/api/app/promos.py`. Las fechas son ISO (YYYY-MM-DD) y se comparan como texto.
 */
import { sinTildes } from './texto';

// «Hasta el 18/10/2026», «hasta 18/10/2026», «vence el 18.10.2026»... (día/mes/año).
const RE_HASTA = /\b(?:hasta|vence|vto|vencimiento)\b\.?:?\s*(?:el\s+|dia\s+)?(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{4}|\d{2})\b/i;

export function parsearVigencia(leyenda: string | null | undefined): string | null {
  if (!leyenda) return null;
  const m = RE_HASTA.exec(sinTildes(leyenda));
  if (!m) return null;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  let anio = Number(m[3]);
  if (anio < 100) anio += 2000;
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (fecha.getUTCFullYear() !== anio || fecha.getUTCMonth() !== mes - 1 || fecha.getUTCDate() !== dia) return null;
  return `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

export const MAX_UNIDADES_PROMO = 99;

const RE_LLEVANDO = /\b(?:llevando|lleve|llevan)\s+(\d{1,6})\b/i;
const RE_A_PARTIR = /\b(?:a partir de|desde|minimo|min\.?)\s+(\d{1,6})\s+unidades?\b/i;
/**
 * Se arman con `new RegExp` porque un literal con «lookbehind» (`(?<!…)`) es un error de sintaxis en Safari/iOS < 16.4 y
 * tumbaría toda la página; así, si el navegador no lo soporta, se usa una variante equivalente que consume el carácter previo.
 */
function regex(conLookbehind: string, sinLookbehind: string, flags = ''): RegExp {
  try {
    return new RegExp(conLookbehind, flags);
  } catch {
    return new RegExp(sinLookbehind, flags);
  }
}
const RE_NXM = regex(String.raw`(?<![\w.,])([2-9])\s*[xX]\s*([1-8])(?![\w.,])`, String.raw`(?:^|[^\w.,])([2-9])\s*[xX]\s*([1-8])(?![\w.,])`);
const RE_SEGUNDA = regex(
  String.raw`(?<![\w.,])(?:2\s*(?:do|da|nd|º|°|ª)|segund[oa])\s*(?:unidad\s*)?(?:al\s*)?\d{1,3}\s*%`,
  String.raw`(?:^|[^\w.,])(?:2\s*(?:do|da|nd|º|°|ª)|segund[oa])\s*(?:unidad\s*)?(?:al\s*)?\d{1,3}\s*%`,
  'i',
);

/** Unidades que hay que llevar para que valga el precio de la promo, o null si no hay condición. */
export function cantidadMinima(leyenda: string | null | undefined): number | null {
  if (!leyenda) return null;
  const texto = sinTildes(leyenda);
  for (const patron of [RE_LLEVANDO, RE_A_PARTIR]) {
    const m = patron.exec(texto);
    if (m) return Number(m[1]);
  }
  const nxm = RE_NXM.exec(texto);
  if (nxm && Number(nxm[2]) < Number(nxm[1])) return Number(nxm[1]);
  if (RE_SEGUNDA.test(texto)) return 2;
  return null;
}

function promoAbsurda(leyenda: string | null | undefined): boolean {
  const n = cantidadMinima(leyenda);
  return n !== null && n > MAX_UNIDADES_PROMO;
}

/** Sin fecha en la leyenda se considera vigente; con fecha, hasta ese día inclusive. */
export function promoVigente(leyenda: string | null | undefined, hoy: string): boolean {
  const hasta = parsearVigencia(leyenda);
  return hasta === null || hasta >= hoy;
}

/** Promo que no existe a efectos prácticos: vencida o con una condición de cantidad absurda. */
export function promoIgnorada(leyenda: string | null | undefined, hoy: string): boolean {
  return !promoVigente(leyenda, hoy) || promoAbsurda(leyenda);
}

export interface PrecioElegido {
  /** Por unidad (si la promo cubre solo parte de las unidades, es el promedio). */
  precio: number;
  esPromo: boolean;
  promoDesc: string | null;
  promoHasta: string | null;
}

function aplicarCondicion(
  precio: number,
  leyenda: string | null,
  lista: number | null,
  cantidad: number,
): [number, string | null] | null {
  const n = cantidadMinima(leyenda);
  if (n === null || n <= 1) return [precio, leyenda];
  if (cantidad < n) return null;
  const cubiertas = Math.floor(cantidad / n) * n;
  if (cubiertas === cantidad || lista === null) return [precio, leyenda];
  const promedio = (cubiertas * precio + (cantidad - cubiertas) * lista) / cantidad;
  const aclaracion = `la promo cubre ${cubiertas} de las ${cantidad} unidades`;
  return [promedio, leyenda ? `${leyenda} (${aclaracion})` : aclaracion];
}

export interface OpcionesPrecio {
  hoy: string;
  incluirPromos?: boolean;
  cantidad?: number;
}

/** Precio unitario que se usa para una fila de precios, o null si no hay ninguno válido. */
export function elegirPrecio(
  lista: number | null,
  promo1: number | null,
  promo1Desc: string | null,
  promo2: number | null,
  promo2Desc: string | null,
  { hoy, incluirPromos = true, cantidad = 1 }: OpcionesPrecio,
): PrecioElegido | null {
  const listaOk = lista !== null && lista > 0 ? lista : null;
  if (!incluirPromos && listaOk !== null) {
    return { precio: listaOk, esPromo: false, promoDesc: null, promoHasta: null };
  }

  const promos: { precio: number; mostrar: string | null; original: string | null }[] = [];
  for (const [precio, desc] of [
    [promo1, promo1Desc],
    [promo2, promo2Desc],
  ] as const) {
    if (precio === null || precio <= 0 || promoIgnorada(desc, hoy)) continue;
    const aplicada = aplicarCondicion(precio, desc, listaOk, cantidad);
    if (aplicada) promos.push({ precio: aplicada[0], mostrar: aplicada[1], original: desc });
  }

  let mejor: (typeof promos)[number] | null = null;
  for (const p of promos) if (mejor === null || p.precio < mejor.precio) mejor = p; // empate: la primera
  if (mejor !== null && (listaOk === null || mejor.precio < listaOk)) {
    return { precio: mejor.precio, esPromo: true, promoDesc: mejor.mostrar, promoHasta: parsearVigencia(mejor.original) };
  }
  if (listaOk !== null) return { precio: listaOk, esPromo: false, promoDesc: null, promoHasta: null };
  return null;
}
