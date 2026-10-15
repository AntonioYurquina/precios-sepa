import { describe, expect, it } from 'vitest';
import { formatearNombre, formatPresentacion, urlComoLlegar } from './productos';

describe('formatearNombre', () => {
  it('pasa a Título los textos que vienen todo en mayúsculas', () => {
    expect(formatearNombre('MERMELADA DE DURAZNO')).toBe('Mermelada de Durazno');
    expect(formatearNombre('DULCOR MERMELADA DE')).toBe('Dulcor Mermelada de');
    expect(formatearNombre('MERMELADA D/ARANDANO')).toBe('Mermelada D/Arandano');
    expect(formatearNombre('LECHE ENTERA LARGA VIDA 1L')).toBe('Leche Entera Larga Vida 1L');
    expect(formatearNombre('COCA-COLA 2.25L')).toBe('Coca-Cola 2.25L');
  });
  it('respeta los textos que ya tienen minúsculas', () => {
    expect(formatearNombre('Aceite Cañuelas girasol 1.5 L')).toBe('Aceite Cañuelas girasol 1.5 L');
  });
  it('deja las siglas conocidas en mayúscula y tolera vacíos', () => {
    expect(formatearNombre('DIA')).toBe('DIA');
    expect(formatearNombre('LECHE UHT')).toBe('Leche UHT');
    expect(formatearNombre('  ')).toBe('');
    expect(formatearNombre(null)).toBe('');
  });
  it('colapsa espacios', () => {
    expect(formatearNombre('  ARROZ    GALLO ')).toBe('Arroz Gallo');
  });
});

describe('formatPresentacion', () => {
  it('normaliza unidades y números', () => {
    expect(formatPresentacion('454.00 GR')).toBe('454 g');
    expect(formatPresentacion('1.0 LTR')).toBe('1 L');
    expect(formatPresentacion('900.0 CMQ')).toBe('900 ml');
    expect(formatPresentacion('1.5 L')).toBe('1,5 L');
    expect(formatPresentacion('2 UN')).toBe('2 u');
  });
  it('pasa a gramos o mililitros cuando es menos de 1 kg / 1 L', () => {
    expect(formatPresentacion('0.052 KG')).toBe('52 g');
    expect(formatPresentacion('0.5 LT')).toBe('500 ml');
    expect(formatPresentacion('1.2 KG')).toBe('1,2 kg');
  });
  it('si no se entiende, devuelve el texto como vino', () => {
    expect(formatPresentacion('Pack x6')).toBe('Pack x6');
    expect(formatPresentacion('12 XYZ')).toBe('12 XYZ');
    expect(formatPresentacion(null)).toBe('');
  });
});

describe('urlComoLlegar', () => {
  it('arma el enlace de Google Maps con las coordenadas', () => {
    expect(urlComoLlegar({ lat: -24.78, lng: -65.41 })).toBe(
      'https://www.google.com/maps/search/?api=1&query=-24.78,-65.41',
    );
  });
  it('sin coordenadas válidas no hay enlace', () => {
    expect(urlComoLlegar({ lat: null, lng: -65 })).toBeNull();
    expect(urlComoLlegar({})).toBeNull();
    expect(urlComoLlegar(null)).toBeNull();
    expect(urlComoLlegar({ lat: 0, lng: 0 })).toBeNull();
    expect(urlComoLlegar({ lat: 95, lng: 10 })).toBeNull();
    expect(urlComoLlegar({ lat: Number.NaN, lng: 10 })).toBeNull();
  });
});
