import { describe, expect, it } from 'vitest';
import {
  crearResultadoGuardado,
  deserializarResultado,
  evaluarVigencia,
  serializarResultado,
} from './resultadoGuardado';
import { respuestaEjemplo } from './test-fixtures';

const AHORA = new Date(2026, 9, 15, 15, 0, 0);

describe('serialización del último resultado', () => {
  it('ida y vuelta conserva respuesta, firma y momento', () => {
    const guardado = crearResultadoGuardado(respuestaEjemplo(), 'firma-1', AHORA);
    const leido = deserializarResultado(serializarResultado(guardado))!;
    expect(leido.firma).toBe('firma-1');
    expect(leido.guardadoEn).toBe(AHORA.toISOString());
    expect(leido.respuesta.por_sucursal).toHaveLength(2);
    expect(leido.respuesta.recomendacion?.sucursal_id).toBe('S1');
  });

  it('normaliza la respuesta (completa listas que falten)', () => {
    const raw = JSON.stringify({
      v: 1,
      firma: 'f',
      guardadoEn: AHORA.toISOString(),
      respuesta: { fecha: '2026-10-15', por_sucursal: [{ sucursal: { id: 'S', bandera: 'Vea' }, total: 1, items_encontrados: 1 }] },
    });
    const leido = deserializarResultado(raw)!;
    expect(leido.respuesta.ambiguos).toEqual([]);
    expect(leido.respuesta.por_sucursal[0]?.items_faltantes).toEqual([]);
  });

  it('descarta formatos viejos o rotos', () => {
    expect(deserializarResultado(null)).toBeNull();
    expect(deserializarResultado('')).toBeNull();
    expect(deserializarResultado('{no json')).toBeNull();
    expect(deserializarResultado('[]')).toBeNull();
    expect(deserializarResultado(JSON.stringify({ v: 99, firma: 'f', guardadoEn: AHORA.toISOString(), respuesta: respuestaEjemplo() }))).toBeNull();
    expect(deserializarResultado(JSON.stringify({ v: 1, firma: 1, guardadoEn: AHORA.toISOString(), respuesta: respuestaEjemplo() }))).toBeNull();
    expect(deserializarResultado(JSON.stringify({ v: 1, firma: 'f', guardadoEn: 'ayer', respuesta: respuestaEjemplo() }))).toBeNull();
    expect(deserializarResultado(JSON.stringify({ v: 1, firma: 'f', guardadoEn: AHORA.toISOString(), respuesta: { fecha: 'x' } }))).toBeNull();
  });
});

describe('evaluarVigencia', () => {
  const guardado = (cuando: Date, firma = 'f') => ({ firma, guardadoEn: cuando.toISOString() });

  it('al día: misma firma y mismo día', () => {
    const v = evaluarVigencia(guardado(new Date(2026, 9, 15, 14, 30)), 'f', AHORA);
    expect(v).toEqual({ motivo: 'actual', desactualizado: false, antiguedad: 'hace 30 minutos', aviso: null });
  });

  it('cambió la lista, la localidad o las promos', () => {
    const v = evaluarVigencia(guardado(new Date(2026, 9, 15, 14, 30)), 'otra-firma', AHORA);
    expect(v.motivo).toBe('lista');
    expect(v.desactualizado).toBe(true);
    expect(v.aviso).toBe(
      'Cambiaste la lista, la localidad o las promociones desde esta comparación (resultado hace 30 minutos).',
    );
  });

  it('es de otro día', () => {
    const v = evaluarVigencia(guardado(new Date(2026, 9, 14, 20, 0)), 'f', AHORA);
    expect(v.motivo).toBe('dia');
    expect(v.desactualizado).toBe(true);
    expect(v.aviso).toBe('Resultado ayer; los precios pueden haber cambiado.');
  });

  it('si cambió la lista gana sobre el día', () => {
    expect(evaluarVigencia(guardado(new Date(2026, 9, 10, 9, 0)), 'otra', AHORA).motivo).toBe('lista');
  });

  it('con fechas lejanas redacta «del dd/mm/aaaa»', () => {
    const v = evaluarVigencia(guardado(new Date(2026, 7, 3, 9, 0)), 'f', AHORA);
    expect(v.aviso).toBe('Resultado del 03/08/2026; los precios pueden haber cambiado.');
    const w = evaluarVigencia(guardado(new Date(2026, 9, 12, 9, 0)), 'f', AHORA);
    expect(w.aviso).toBe('Resultado hace 3 días; los precios pueden haber cambiado.');
  });
});
