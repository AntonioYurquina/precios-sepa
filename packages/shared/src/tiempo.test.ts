import { describe, expect, it } from 'vitest';
import { formatDuracion, formatFechaHora, formatProxima, mismoDia, tiempoRelativo } from './tiempo';

const AHORA = new Date(2026, 9, 15, 15, 0, 0); // 15/10/2026 15:00 local
const antes = (ms: number) => new Date(AHORA.getTime() - ms);
const S = 1000;
const MIN = 60 * S;
const H = 60 * MIN;

describe('tiempoRelativo', () => {
  it('segundos y minutos', () => {
    expect(tiempoRelativo(antes(10 * S), AHORA)).toBe('hace unos segundos');
    expect(tiempoRelativo(antes(60 * S), AHORA)).toBe('hace 1 minuto');
    expect(tiempoRelativo(antes(5 * MIN), AHORA)).toBe('hace 5 minutos');
    expect(tiempoRelativo(antes(59 * MIN), AHORA)).toBe('hace 59 minutos');
  });
  it('horas', () => {
    expect(tiempoRelativo(antes(60 * MIN), AHORA)).toBe('hace 1 hora');
    expect(tiempoRelativo(antes(2 * H + 10 * MIN), AHORA)).toBe('hace 2 horas');
    expect(tiempoRelativo(new Date(2026, 9, 15, 9, 0), AHORA)).toBe('hace 6 horas');
  });
  it('ayer y días', () => {
    expect(tiempoRelativo(new Date(2026, 9, 14, 8, 0), AHORA)).toBe('ayer');
    expect(tiempoRelativo(new Date(2026, 9, 12, 20, 0), AHORA)).toBe('hace 3 días');
  });
  it('cruzando la medianoche con pocas horas de diferencia sigue siendo «hace N horas»', () => {
    const ahora = new Date(2026, 9, 15, 1, 0);
    expect(tiempoRelativo(new Date(2026, 9, 14, 22, 0), ahora)).toBe('hace 3 horas');
  });
  it('mucho tiempo: fecha completa', () => {
    expect(tiempoRelativo(new Date(2026, 7, 3, 10, 0), AHORA)).toBe('el 03/08/2026');
  });
  it('acepta strings ISO y tolera inválidos', () => {
    expect(tiempoRelativo(antes(2 * H).toISOString(), AHORA)).toBe('hace 2 horas');
    expect(tiempoRelativo('nunca', AHORA)).toBe('');
  });
  it('un reloj levemente adelantado no da «hace -3 segundos»', () => {
    expect(tiempoRelativo(new Date(AHORA.getTime() + 3 * S), AHORA)).toBe('hace unos segundos');
  });
});

describe('mismoDia', () => {
  it('compara por calendario local', () => {
    expect(mismoDia(new Date(2026, 9, 15, 0, 1), new Date(2026, 9, 15, 23, 59))).toBe(true);
    expect(mismoDia(new Date(2026, 9, 15, 23, 59), new Date(2026, 9, 16, 0, 1))).toBe(false);
    expect(mismoDia('basura', AHORA)).toBe(false);
  });
});

describe('formatFechaHora y formatDuracion', () => {
  it('dd/mm/aaaa hh:mm', () => {
    expect(formatFechaHora(new Date(2026, 0, 5, 9, 7))).toBe('05/01/2026 09:07');
    expect(formatFechaHora(null)).toBe('—');
    expect(formatFechaHora('x')).toBe('—');
  });
  it('duraciones', () => {
    expect(formatDuracion(0.2)).toBe('menos de 1 s');
    expect(formatDuracion(45)).toBe('45 s');
    expect(formatDuracion(60)).toBe('1 min');
    expect(formatDuracion(72.4)).toBe('1 min 12 s');
    expect(formatDuracion(null)).toBe('—');
    expect(formatDuracion(-3)).toBe('—');
  });
});

describe('formatProxima (en la zona indicada)', () => {
  const zona = 'America/Argentina/Salta'; // UTC-3 todo el año
  const ahora = new Date('2026-10-15T15:00:00-03:00');
  it('hoy, mañana y fechas lejanas', () => {
    expect(formatProxima('2026-10-15T18:00:00-03:00', ahora, zona)).toBe('hoy a las 18:00');
    expect(formatProxima('2026-10-16T13:30:00-03:00', ahora, zona)).toBe('mañana a las 13:30');
    expect(formatProxima('2026-10-18T13:30:00-03:00', ahora, zona)).toBe('el 18/10 a las 13:30');
  });
  it('convierte desde UTC a la zona antes de decidir el día', () => {
    // 01:30 UTC del 16 = 22:30 del 15 en Salta -> «hoy»
    expect(formatProxima('2026-10-16T01:30:00Z', ahora, zona)).toBe('hoy a las 22:30');
  });
  it('tolera fechas inválidas y zonas desconocidas', () => {
    expect(formatProxima('nada', ahora, zona)).toBe('—');
    expect(formatProxima('2026-10-16T13:30:00-03:00', ahora, 'Zona/Inexistente')).toMatch(/a las \d{2}:\d{2}$/);
  });
});
