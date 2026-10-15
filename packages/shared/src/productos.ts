/** Presentación de datos de productos y sucursales (los datos SEPA vienen en MAYÚSCULAS y con unidades crudas). */

const MINUSCULAS = new Set([
  'de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'o', 'u', 'a', 'al', 'en', 'con', 'sin', 'para', 'por', 'x',
]);

/** Siglas y marcas cortas que se dejan en mayúsculas. */
const SIGLAS = new Set(['dia', 'uht', 'pet', 'sa', 'srl', 'led', 'tv', 'usb', 'pvc', 'ph']);

function capitalizarToken(token: string): string {
  // Con números (1L, 2.25L, 500G) va todo en mayúscula; el resto, «Capitalizado» (también tras / - ( .).
  if (/\d/.test(token)) return token.toUpperCase();
  if (SIGLAS.has(token)) return token.toUpperCase();
  return token.replace(/(^|[/\-(.])(\p{L})/gu, (_m, previo: string, letra: string) => previo + letra.toUpperCase());
}

/**
 * «MERMELADA DE DURAZNO» -> «Mermelada de Durazno». Solo toca los textos que vienen todo en mayúsculas:
 * si ya tienen mayúsculas y minúsculas mezcladas se respetan tal cual.
 */
export function formatearNombre(texto: string | null | undefined): string {
  const limpio = (texto ?? '').replace(/\s+/g, ' ').trim();
  if (limpio === '') return '';
  if (limpio !== limpio.toUpperCase()) return limpio;

  return limpio
    .toLowerCase()
    .split(' ')
    .map((t, i) => (i > 0 && MINUSCULAS.has(t) ? t : capitalizarToken(t)))
    .join(' ');
}

const UNIDADES: Record<string, string> = {
  gr: 'g', grm: 'g', g: 'g', gs: 'g', grs: 'g',
  kg: 'kg', kgm: 'kg', kgs: 'kg',
  l: 'L', lt: 'L', lts: 'L', ltr: 'L', lit: 'L',
  ml: 'ml', cc: 'ml', cmq: 'ml', cm3: 'ml',
  un: 'u', uni: 'u', unid: 'u', unidad: 'u', unidades: 'u', u: 'u', unt: 'u',
};

function numeroLindo(n: number): string {
  return new Intl.NumberFormat('es-AR', { maximumFractionDigits: 3, useGrouping: false }).format(n);
}

/** «454.00 GR» -> «454 g»; «0.052 KG» -> «52 g»; «1.0 LTR» -> «1 L»; «900.0 CMQ» -> «900 ml». */
export function formatPresentacion(texto: string | null | undefined): string {
  const limpio = (texto ?? '').trim();
  if (limpio === '') return '';
  const m = /^(\d+(?:[.,]\d+)?)\s*([A-Za-z0-9]+)$/.exec(limpio);
  if (!m) return limpio;
  const unidad = UNIDADES[m[2]!.toLowerCase()];
  let valor = Number(m[1]!.replace(',', '.'));
  if (!unidad || !Number.isFinite(valor)) return limpio;

  let u = unidad;
  if (u === 'kg' && valor < 1) {
    valor = Math.round(valor * 1000 * 1000) / 1000;
    u = 'g';
  } else if (u === 'L' && valor < 1) {
    valor = Math.round(valor * 1000 * 1000) / 1000;
    u = 'ml';
  }
  return `${numeroLindo(valor)} ${u}`;
}

export interface CoordenadasSucursal {
  lat?: number | null;
  lng?: number | null;
}

/** Enlace de Google Maps a las coordenadas de la sucursal; null si no hay coordenadas válidas. */
export function urlComoLlegar(sucursal: CoordenadasSucursal | null | undefined): string | null {
  const lat = sucursal?.lat;
  const lng = sucursal?.lng;
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  if (lat === 0 && lng === 0) return null;
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}
