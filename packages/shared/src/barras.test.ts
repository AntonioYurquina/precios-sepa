import { describe, expect, it } from 'vitest';
import { barrasComparativas } from './barras';
import { agruparPorCadena } from './cadenas';
import type { ResultadoSucursal } from './types';

const suc = (id: string, bandera: string, total: number, faltantes: string[] = []): ResultadoSucursal => ({
  sucursal: { id, bandera },
  total,
  items_encontrados: 10 - faltantes.length,
  items_faltantes: faltantes,
  detalle: [],
});

describe('barrasComparativas', () => {
  const grupos = agruparPorCadena([
    suc('1', 'Jumbo', 100_000),
    suc('2', 'Vea', 110_000),
    suc('3', 'Carrefour', 125_000),
    suc('4', 'Supermercados DIA', 90_000, ['x', 'y']),
    suc('5', 'Coto', 130_000),
    suc('6', 'Disco', 140_000),
  ]);

  it('toma las 5 mejores cadenas, en orden de ranking', () => {
    const barras = barrasComparativas(grupos);
    expect(barras.map((b) => b.etiqueta)).toEqual(['Jumbo', 'Vea', 'Carrefour', 'DIA', 'Coto']);
  });

  it('la primera es la mejor y las demás se miden contra ella', () => {
    const [mejor, vea, carrefour] = barrasComparativas(grupos);
    expect(mejor).toMatchObject({ esMejor: true, diferencia: 0, diferenciaPct: 0 });
    expect(vea).toMatchObject({ esMejor: false, diferencia: 10_000, diferenciaPct: 10 });
    expect(carrefour).toMatchObject({ diferencia: 25_000, diferenciaPct: 25 });
  });

  it('el ancho es relativo al total más alto mostrado (nunca pasa de 100)', () => {
    const barras = barrasComparativas(grupos);
    expect(Math.max(...barras.map((b) => b.anchoPct))).toBe(100);
    expect(barras[4]!.anchoPct).toBe(100);
    expect(barras[0]!.anchoPct).toBeCloseTo(76.9, 1);
    expect(barras.every((b) => b.anchoPct <= 100 && b.anchoPct > 0)).toBe(true);
  });

  it('marca las cadenas incompletas aunque su total sea menor', () => {
    const dia = barrasComparativas(grupos)[3]!;
    expect(dia).toMatchObject({ completa: false, faltantes: 2, encontrados: 8, diferencia: -10_000 });
  });

  it('respeta el máximo pedido y tolera listas chicas o vacías', () => {
    expect(barrasComparativas(grupos, 2)).toHaveLength(2);
    expect(barrasComparativas(grupos, 0)).toEqual([]);
    expect(barrasComparativas([])).toEqual([]);
  });

  it('con totales en cero no divide por cero', () => {
    const barras = barrasComparativas(agruparPorCadena([suc('1', 'Vea', 0)]));
    expect(barras[0]).toMatchObject({ anchoPct: 0, diferenciaPct: 0 });
  });
});
