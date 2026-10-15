/** Helpers de formato para la UI (es-AR). */

const LOCALE = 'es-AR';

let formatoPrecio: Intl.NumberFormat | undefined;
let formatoCantidad: Intl.NumberFormat | undefined;

/** Precio en pesos argentinos: `$ 1.234,50`. Devuelve "—" si no hay valor. */
export function formatPrecio(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return '—';
  formatoPrecio ??= new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return formatoPrecio.format(valor);
}

/** Cantidad con hasta 3 decimales y coma decimal: `2`, `2,5`. */
export function formatCantidad(valor: number): string {
  if (!Number.isFinite(valor)) return '';
  formatoCantidad ??= new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
    useGrouping: false,
  });
  return formatoCantidad.format(valor);
}

/** `2026-10-15` -> `15/10/2026`. Si no es una fecha ISO, devuelve el texto original. */
export function formatFecha(iso: string | null | undefined): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** `2026-10-18` -> `18/10` (para vencimientos de promos). */
export function formatFechaCorta(iso: string | null | undefined): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}` : iso;
}

/** "1 producto" / "3 productos". */
export function pluralizar(n: number, singular: string, plural: string): string {
  return `${formatCantidad(n)} ${n === 1 ? singular : plural}`;
}
