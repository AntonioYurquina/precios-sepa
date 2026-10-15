import { describe, expect, it } from 'vitest';
import { LISTA_EJEMPLO_CSV } from './ejemplo';
import { parseListaCsv } from './csv';

describe('lista de ejemplo', () => {
  const r = parseListaCsv(LISTA_EJEMPLO_CSV);

  it('se importa sin errores ni avisos', () => {
    expect(r.errores).toEqual([]);
    expect(r.avisos).toEqual([]);
    expect(r.duplicadosFusionados).toBe(0);
  });

  it('trae 14 líneas: 8 con EAN y 6 para buscar por descripción', () => {
    expect(r.items).toHaveLength(14);
    expect(r.items.filter((i) => i.ean)).toHaveLength(8);
    expect(r.items.filter((i) => !i.ean)).toHaveLength(6);
  });

  it('mantiene los EAN, descripciones y cantidades de docs/ejemplo-lista-mensual.csv', () => {
    const conEan = r.items.filter((i) => i.ean).map((i) => [i.ean, i.cantidad]);
    expect(conEan).toEqual([
      ['7792180001665', 2],
      ['7790070431417', 2],
      ['7790070336576', 4],
      ['7790742625106', 1],
      ['7790895000997', 3],
      ['7794940000536', 1],
      ['7790150006320', 2],
      ['7790990003039', 2],
    ]);
    const sinEan = r.items.filter((i) => !i.ean).map((i) => [i.descripcion, i.cantidad]);
    expect(sinEan).toEqual([
      ['Yerba mate Taragüí 1 kg', 2],
      ['Harina de trigo 000 Pureza 1 kg', 2],
      ['Leche entera larga vida La Serenísima 1 L', 6],
      ['Papel higiénico Higienol x 4 rollos', 2],
      ['Mermelada de durazno Arcor 454 g', 1],
      ['Atún lomito en aceite La Campagnola', 3],
    ]);
  });
});
