import { describe, expect, it } from 'vitest';
import { formatCantidad, formatFecha, formatFechaCorta, formatPrecio, pluralizar } from './format';

/** Intl usa espacios no separables; los unificamos para comparar. */
const plano = (s: string) => s.replace(/[  ]/g, ' ');

describe('formatPrecio', () => {
  it('formatea en pesos argentinos con miles y coma decimal', () => {
    expect(plano(formatPrecio(15230.5))).toMatch(/^\$ ?15\.230,50$/);
    expect(plano(formatPrecio(1190))).toMatch(/^\$ ?1\.190,00$/);
    expect(plano(formatPrecio(0))).toMatch(/^\$ ?0,00$/);
  });

  it('devuelve un guion cuando no hay precio', () => {
    expect(formatPrecio(null)).toBe('—');
    expect(formatPrecio(undefined)).toBe('—');
    expect(formatPrecio(Number.NaN)).toBe('—');
  });
});

describe('formatCantidad', () => {
  it('usa coma decimal y no agrupa miles', () => {
    expect(formatCantidad(2)).toBe('2');
    expect(formatCantidad(2.5)).toBe('2,5');
    expect(formatCantidad(1234)).toBe('1234');
    expect(formatCantidad(0.125)).toBe('0,125');
  });
});

describe('formatFecha', () => {
  it('pasa de ISO a dd/mm/aaaa sin corrimientos de zona horaria', () => {
    expect(formatFecha('2026-10-15')).toBe('15/10/2026');
    expect(formatFecha('2026-01-01T00:00:00')).toBe('01/01/2026');
  });
  it('tolera vacíos y textos raros', () => {
    expect(formatFecha(null)).toBe('');
    expect(formatFecha('')).toBe('');
    expect(formatFecha('ayer')).toBe('ayer');
  });
});

describe('pluralizar', () => {
  it('elige singular o plural', () => {
    expect(pluralizar(1, 'producto', 'productos')).toBe('1 producto');
    expect(pluralizar(3, 'producto', 'productos')).toBe('3 productos');
    expect(pluralizar(0, 'producto', 'productos')).toBe('0 productos');
  });
});

describe('formatFechaCorta', () => {
  it('pasa de ISO a dd/mm', () => {
    expect(formatFechaCorta('2026-10-18')).toBe('18/10');
    expect(formatFechaCorta('2026-01-05T10:00:00')).toBe('05/01');
  });
  it('tolera vacíos y textos raros', () => {
    expect(formatFechaCorta(null)).toBe('');
    expect(formatFechaCorta(undefined)).toBe('');
    expect(formatFechaCorta('pronto')).toBe('pronto');
  });
});
