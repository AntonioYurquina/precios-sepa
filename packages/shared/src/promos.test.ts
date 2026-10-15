import { describe, expect, it } from 'vitest';
import {
  contarPromos,
  describirVencimiento,
  diasHasta,
  DIAS_VENCE_PRONTO,
  fechaIsoLocal,
  incluyoPromos,
  promoGanadora,
  promosDeFila,
  recortarLeyenda,
  textoConteoPromos,
} from './promos';
import type { PrecioSucursal } from './types';

const HOY = '2026-10-15';

describe('fechaIsoLocal', () => {
  it('usa la fecha local sin corrimientos', () => {
    expect(fechaIsoLocal(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(fechaIsoLocal(new Date(2026, 11, 31, 0, 0))).toBe('2026-12-31');
  });
});

describe('diasHasta', () => {
  it('cuenta días de calendario', () => {
    expect(diasHasta('2026-10-15', HOY)).toBe(0);
    expect(diasHasta('2026-10-18', HOY)).toBe(3);
    expect(diasHasta('2026-10-14', HOY)).toBe(-1);
    expect(diasHasta('2026-11-01', '2026-10-30')).toBe(2);
    expect(diasHasta('2027-01-01', '2026-12-31')).toBe(1);
  });
  it('devuelve null con fechas inválidas', () => {
    expect(diasHasta('mañana', HOY)).toBeNull();
    expect(diasHasta('2026-10-15', '')).toBeNull();
  });
});

describe('describirVencimiento', () => {
  it('sin fecha no hay vencimiento', () => {
    expect(describirVencimiento(null, HOY)).toBeNull();
    expect(describirVencimiento(undefined, HOY)).toBeNull();
    expect(describirVencimiento('', HOY)).toBeNull();
    expect(describirVencimiento('cualquier cosa', HOY)).toBeNull();
  });

  it('«vence el dd/mm» y sin urgencia si falta más de una semana', () => {
    expect(describirVencimiento('2026-10-23', HOY)).toEqual({
      texto: 'vence el 23/10',
      dias: 8,
      urgente: false,
      vencida: false,
    });
  });

  it('marca como urgente desde 7 días hacia abajo (incluye el borde)', () => {
    expect(DIAS_VENCE_PRONTO).toBe(7);
    expect(describirVencimiento('2026-10-22', HOY)).toMatchObject({ texto: 'vence el 22/10', dias: 7, urgente: true });
    expect(describirVencimiento('2026-10-18', HOY)).toMatchObject({ texto: 'vence el 18/10', urgente: true });
  });

  it('usa «hoy» y «mañana» cuando corresponde', () => {
    expect(describirVencimiento('2026-10-15', HOY)).toMatchObject({ texto: 'vence hoy', dias: 0, urgente: true });
    expect(describirVencimiento('2026-10-16', HOY)).toMatchObject({ texto: 'vence mañana', dias: 1, urgente: true });
  });

  it('una promo vencida se avisa como tal', () => {
    expect(describirVencimiento('2026-10-10', HOY)).toEqual({
      texto: 'venció el 10/10',
      dias: -5,
      urgente: true,
      vencida: true,
    });
  });

  it('acepta fechas con hora', () => {
    expect(describirVencimiento('2026-10-18T00:00:00', HOY)?.texto).toBe('vence el 18/10');
  });
});

describe('recortarLeyenda', () => {
  const larga =
    '20% de descuento con cualquier medio de pago - Vigencia: Desde el 07/10/2026 Hasta el 18/10/2026 - Tope de reintegro $5.000 por cuenta';

  it('no toca las leyendas cortas y normaliza espacios', () => {
    expect(recortarLeyenda('  2da   unidad al 50%  ')).toEqual({
      corto: '2da unidad al 50%',
      completo: '2da unidad al 50%',
      truncada: false,
    });
  });

  it('corta las largas en un límite de palabra y agrega «…»', () => {
    const r = recortarLeyenda(larga, 60);
    expect(r.truncada).toBe(true);
    expect(r.corto.endsWith('…')).toBe(true);
    expect(r.corto.length).toBeLessThanOrEqual(61);
    expect(r.corto).toBe('20% de descuento con cualquier medio de pago - Vigencia…');
    expect(r.completo).toBe(larga);
    expect(larga.startsWith(r.corto.slice(0, -1))).toBe(true);
  });

  it('por defecto deja pasar hasta unos 90 caracteres', () => {
    expect(recortarLeyenda('x'.repeat(90)).truncada).toBe(false);
    expect(recortarLeyenda('x'.repeat(91)).truncada).toBe(true);
    expect(recortarLeyenda('palabra '.repeat(30)).truncada).toBe(true);
  });
});

describe('promos de una fila de precios', () => {
  const fila = (extra: Partial<PrecioSucursal>): PrecioSucursal => ({
    sucursal: {
      id: 'S1',
      bandera: 'La Anónima',
      nombre: null,
      direccion: null,
      localidad: null,
      lat: null,
      lng: null,
      tienda_online_url: null,
    },
    precio_lista: 1000,
    precio_promo1: null,
    promo1_desc: null,
    precio_promo2: null,
    promo2_desc: null,
    mejor_precio: 1000,
    es_promo: false,
    ...extra,
  });

  it('lista las promos informadas con su vencimiento (y tolera APIs sin *_hasta)', () => {
    const f = fila({
      precio_promo1: 900,
      promo1_desc: '10% off',
      promo1_hasta: '2026-10-18',
      precio_promo2: 800,
      promo2_desc: 'Con tarjeta',
      mejor_precio: 800,
      es_promo: true,
    });
    expect(promosDeFila(f)).toEqual([
      { precio: 900, desc: '10% off', hasta: '2026-10-18' },
      { precio: 800, desc: 'Con tarjeta', hasta: null },
    ]);
    expect(promosDeFila(fila({}))).toEqual([]);
  });

  it('promoGanadora devuelve la promo que da el mejor precio, solo si es promo', () => {
    const f = fila({
      precio_promo1: 900,
      promo1_hasta: '2026-10-18',
      precio_promo2: 800,
      promo2_hasta: '2026-10-30',
      mejor_precio: 800,
      es_promo: true,
    });
    expect(promoGanadora(f)).toMatchObject({ precio: 800, hasta: '2026-10-30' });
    expect(promoGanadora({ ...f, es_promo: false })).toBeNull();
    expect(promoGanadora(fila({}))).toBeNull();
  });
});

describe('conteo de promos', () => {
  it('cuenta los ítems en promo', () => {
    const c = contarPromos([{ es_promo: true }, { es_promo: false }, { es_promo: true }]);
    expect(c).toEqual({ enPromo: 2, total: 3 });
    expect(textoConteoPromos(c)).toBe('2 de 3 productos están en promoción');
    expect(textoConteoPromos({ enPromo: 1, total: 1 })).toBe('1 de 1 producto está en promoción');
    expect(contarPromos([])).toEqual({ enPromo: 0, total: 0 });
  });

  it('incluyoPromos asume que sí cuando la API no manda el campo', () => {
    expect(incluyoPromos({})).toBe(true);
    expect(incluyoPromos({ incluir_promos: true })).toBe(true);
    expect(incluyoPromos({ incluir_promos: false })).toBe(false);
  });
});
