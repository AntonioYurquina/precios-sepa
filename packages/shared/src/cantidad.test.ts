import { describe, expect, it } from 'vitest';
import { CANTIDAD_MAX, normalizarCantidad, parseCantidad } from './cantidad';

describe('parseCantidad', () => {
  it('entiende enteros y decimales con coma o punto', () => {
    expect(parseCantidad('2')).toBe(2);
    expect(parseCantidad('2,5')).toBe(2.5);
    expect(parseCantidad('2.5')).toBe(2.5);
    expect(parseCantidad(' 0,75 ')).toBe(0.75);
  });

  it('maneja separadores de miles', () => {
    expect(parseCantidad('1.000,5')).toBe(1000.5);
    expect(parseCantidad('1,000.5')).toBe(1000.5);
    expect(parseCantidad('1.000.000')).toBe(CANTIDAD_MAX);
  });

  it('rechaza lo que no es una cantidad válida', () => {
    expect(parseCantidad('')).toBeNull();
    expect(parseCantidad('abc')).toBeNull();
    expect(parseCantidad('-1')).toBeNull();
    expect(parseCantidad('0')).toBeNull();
    expect(parseCantidad('2 kg')).toBeNull();
    expect(parseCantidad('1,2,3x')).toBeNull();
  });
});

describe('normalizarCantidad', () => {
  it('redondea a 3 decimales y acota el máximo', () => {
    expect(normalizarCantidad(1.23456)).toBe(1.235);
    expect(normalizarCantidad(100000)).toBe(CANTIDAD_MAX);
  });
  it('descarta valores no positivos o no finitos', () => {
    expect(normalizarCantidad(0)).toBeNull();
    expect(normalizarCantidad(-3)).toBeNull();
    expect(normalizarCantidad(Number.NaN)).toBeNull();
    expect(normalizarCantidad(Number.POSITIVE_INFINITY)).toBeNull();
  });
});
