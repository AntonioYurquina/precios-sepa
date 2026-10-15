/** Tiempos relativos y formatos de fecha/hora en español rioplatense. */

const MIN = 60_000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;

function aMs(fecha: Date | number | string): number {
  if (fecha instanceof Date) return fecha.getTime();
  if (typeof fecha === 'number') return fecha;
  return Date.parse(fecha);
}

function dosDigitos(n: number): string {
  return String(n).padStart(2, '0');
}

function aFechaLocal(fecha: Date | number | string): { y: number; m: number; d: number } | null {
  const ms = aMs(fecha);
  if (!Number.isFinite(ms)) return null;
  const f = new Date(ms);
  return { y: f.getFullYear(), m: f.getMonth(), d: f.getDate() };
}

/** ¿Las dos fechas caen el mismo día (calendario local)? */
export function mismoDia(a: Date | number | string, b: Date | number | string): boolean {
  const fa = aFechaLocal(a);
  const fb = aFechaLocal(b);
  return fa !== null && fb !== null && fa.y === fb.y && fa.m === fb.m && fa.d === fb.d;
}

function diasDeCalendario(desde: Date | number | string, hasta: Date | number | string): number | null {
  const fa = aFechaLocal(desde);
  const fb = aFechaLocal(hasta);
  if (!fa || !fb) return null;
  return Math.round((Date.UTC(fb.y, fb.m, fb.d) - Date.UTC(fa.y, fa.m, fa.d)) / DIA);
}

/**
 * «hace unos segundos», «hace 5 minutos», «hace 2 horas», «ayer», «hace 3 días»…
 * Si la fecha es inválida devuelve una cadena vacía.
 */
export function tiempoRelativo(fecha: Date | number | string, ahora: Date | number = new Date()): string {
  const t = aMs(fecha);
  const n = aMs(ahora);
  if (!Number.isFinite(t) || !Number.isFinite(n)) return '';
  const diff = n - t;
  if (diff < 45_000) return 'hace unos segundos';
  if (diff < 90_000) return 'hace 1 minuto';
  if (diff < HORA) return `hace ${Math.round(diff / MIN)} minutos`;

  const dias = diasDeCalendario(t, n);
  if (diff < 6 * HORA || dias === 0) {
    const horas = Math.max(1, Math.round(diff / HORA));
    return horas === 1 ? 'hace 1 hora' : `hace ${horas} horas`;
  }
  if (dias === 1) return 'ayer';
  if (dias !== null && dias < 30) return `hace ${dias} días`;
  return `el ${formatFechaCompleta(t)}`;
}

function formatFechaCompleta(fecha: Date | number | string): string {
  const f = aFechaLocal(fecha);
  return f ? `${dosDigitos(f.d)}/${dosDigitos(f.m + 1)}/${f.y}` : '';
}

/** «dd/mm/aaaa hh:mm» en hora local. */
export function formatFechaHora(fecha: Date | number | string | null | undefined): string {
  if (fecha === null || fecha === undefined) return '—';
  const ms = aMs(fecha);
  if (!Number.isFinite(ms)) return '—';
  const f = new Date(ms);
  return `${formatFechaCompleta(f)} ${dosDigitos(f.getHours())}:${dosDigitos(f.getMinutes())}`;
}

/** «45 s», «1 min», «1 min 12 s». */
export function formatDuracion(segundos: number | null | undefined): string {
  if (segundos === null || segundos === undefined || !Number.isFinite(segundos) || segundos < 0) return '—';
  const total = Math.round(segundos);
  if (total < 1) return 'menos de 1 s';
  if (total < 60) return `${total} s`;
  const min = Math.floor(total / 60);
  const seg = total % 60;
  return seg === 0 ? `${min} min` : `${min} min ${seg} s`;
}

function partesEnZona(ms: number, zona?: string): { y: number; m: number; d: number; hh: string; mm: string } | null {
  try {
    const partes = new Intl.DateTimeFormat('en-CA', {
      timeZone: zona,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(ms));
    const get = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '';
    return { y: Number(get('year')), m: Number(get('month')), d: Number(get('day')), hh: get('hour'), mm: get('minute') };
  } catch {
    return null;
  }
}

/**
 * Describe un momento futuro: «hoy a las 13:30», «mañana a las 13:30» o «el 18/10 a las 13:30».
 * La hora y el día se calculan en la zona indicada (por defecto, la del dispositivo).
 */
export function formatProxima(
  iso: string | number | Date,
  ahora: Date | number = new Date(),
  zona?: string,
): string {
  const ms = aMs(iso);
  if (!Number.isFinite(ms)) return '—';
  const objetivo = partesEnZona(ms, zona) ?? partesEnZona(ms);
  const base = partesEnZona(aMs(ahora), zona) ?? partesEnZona(aMs(ahora));
  if (!objetivo || !base) return formatFechaHora(ms);
  const hora = `${objetivo.hh}:${objetivo.mm}`;
  const dias = Math.round(
    (Date.UTC(objetivo.y, objetivo.m - 1, objetivo.d) - Date.UTC(base.y, base.m - 1, base.d)) / DIA,
  );
  if (dias === 0) return `hoy a las ${hora}`;
  if (dias === 1) return `mañana a las ${hora}`;
  return `el ${dosDigitos(objetivo.d)}/${dosDigitos(objetivo.m)} a las ${hora}`;
}
