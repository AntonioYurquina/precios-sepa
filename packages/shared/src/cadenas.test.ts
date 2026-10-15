import { describe, expect, it } from 'vitest';
import { agruparPorCadena, agruparPreciosPorCadena, claveCadena, estiloCadena, nombreCadena } from './cadenas';
import { respuestaEjemplo } from './test-fixtures';
import type { PrecioSucursal, ResultadoSucursal } from './types';

/** Contraste WCAG de un color de fondo (hex o hsl) contra texto blanco. */
function contrasteConBlanco(color: string): number {
  let r: number, g: number, b: number;
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
  if (hex) {
    [r, g, b] = [hex[1]!, hex[2]!, hex[3]!].map((h) => parseInt(h, 16)) as [number, number, number];
  } else {
    const m = /^hsl\((\d+) (\d+)% (\d+)%\)$/.exec(color)!;
    const h = Number(m[1]);
    const s = Number(m[2]) / 100;
    const l = Number(m[3]) / 100;
    const k = (n: number) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    [r, g, b] = [f(0) * 255, f(8) * 255, f(4) * 255];
  }
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!);
  return 1.05 / (L + 0.05);
}

describe('estiloCadena', () => {
  it('reconoce las cadenas conocidas aunque el nombre venga distinto', () => {
    expect(estiloCadena('Hipermercado Carrefour').nombre).toBe('Carrefour');
    expect(estiloCadena('CARREFOUR MARKET').nombre).toBe('Carrefour');
    expect(estiloCadena('Jumbo').nombre).toBe('Jumbo');
    expect(estiloCadena('Vea').nombre).toBe('Vea');
    expect(estiloCadena('Disco').nombre).toBe('Disco');
    expect(estiloCadena('Supermercados DIA').nombre).toBe('DIA');
    expect(estiloCadena('Changomas').nombre).toBe('Changomás');
    expect(estiloCadena('Chango Más').nombre).toBe('Changomás');
    expect(estiloCadena('La Anonima').nombre).toBe('La Anónima');
    expect(estiloCadena('La Anónima').nombre).toBe('La Anónima');
    expect(estiloCadena('Coto CICSA').nombre).toBe('Coto');
  });

  it('no confunde «dia» ni «vea» dentro de otras palabras', () => {
    expect(estiloCadena('Mediano Super').nombre).toBe('Mediano Super');
    expect(estiloCadena('Aveal').nombre).toBe('Aveal');
  });

  it('cada cadena conocida tiene su inicial y un color propio', () => {
    const nombres = ['Carrefour', 'Jumbo', 'Vea', 'Disco', 'Supermercados DIA', 'Changomas', 'La Anonima', 'Coto'];
    const estilos = nombres.map(estiloCadena);
    expect(estilos.map((e) => e.inicial)).toEqual(['C', 'J', 'V', 'D', 'D', 'C', 'L', 'C']);
    expect(new Set(estilos.map((e) => e.color)).size).toBe(nombres.length);
  });

  it('las desconocidas usan una inicial sensata y un color estable por hash', () => {
    const a = estiloCadena('Supermercados Yaguar');
    expect(a.nombre).toBe('Supermercados Yaguar');
    expect(a.inicial).toBe('Y');
    expect(a.color).toMatch(/^hsl\(\d+ 55% 30%\)$/);
    expect(estiloCadena('Supermercados Yaguar').color).toBe(a.color);
    expect(estiloCadena('Otro Super').color).not.toBe(a.color);
    expect(estiloCadena('  ').inicial).toBe('?');
  });

  it('todos los colores dan contraste AA (≥4.5) con texto blanco, claro y oscuro', () => {
    const nombres = ['Carrefour', 'Jumbo', 'Vea', 'Disco', 'DIA', 'Changomas', 'La Anonima', 'Coto'];
    for (const n of nombres) expect(contrasteConBlanco(estiloCadena(n).color)).toBeGreaterThanOrEqual(4.5);
    for (let i = 0; i < 400; i++) {
      const color = estiloCadena(`Cadena número ${i}`).color;
      expect(contrasteConBlanco(color), color).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('nombreCadena y claveCadena agrupan variantes', () => {
    expect(claveCadena('Hipermercado Carrefour')).toBe(claveCadena('Carrefour Market'));
    expect(nombreCadena('Changomas')).toBe('Changomás');
  });
});

function suc(id: string, bandera: string, total: number, encontrados = 3): ResultadoSucursal {
  return {
    sucursal: { id, bandera },
    total,
    items_encontrados: encontrados,
    items_faltantes: [],
    detalle: [],
  };
}

describe('agruparPorCadena', () => {
  it('agrupa conservando el orden del ranking: cada cadena aparece donde aparece su mejor sucursal', () => {
    const ranking = [
      suc('1', 'Jumbo', 100),
      suc('2', 'Supermercados DIA', 110),
      suc('3', 'Supermercados DIA', 111),
      suc('4', 'Jumbo', 120),
      suc('5', 'Vea', 130),
    ];
    const grupos = agruparPorCadena(ranking);
    expect(grupos.map((g) => [g.nombre, g.sucursales.map((s) => s.sucursal.id)])).toEqual([
      ['Jumbo', ['1', '4']],
      ['DIA', ['2', '3']],
      ['Vea', ['5']],
    ]);
    expect(grupos[1]!.mejor.sucursal.id).toBe('2');
  });

  it('con el fixture del proyecto da un grupo por cadena', () => {
    expect(agruparPorCadena(respuestaEjemplo().por_sucursal).map((g) => g.nombre)).toEqual(['Carrefour', 'Vea']);
  });

  it('lista vacía', () => {
    expect(agruparPorCadena([])).toEqual([]);
  });
});

function fila(id: string, bandera: string, precio: number): PrecioSucursal {
  return {
    sucursal: { id, bandera, nombre: null, direccion: null, localidad: null, lat: null, lng: null, tienda_online_url: null },
    precio_lista: precio,
    precio_promo1: null,
    promo1_desc: null,
    precio_promo2: null,
    promo2_desc: null,
    mejor_precio: precio,
    es_promo: false,
  };
}

describe('agruparPreciosPorCadena', () => {
  it('agrupa por cadena, ordena cadenas por su mejor precio y cuenta las sucursales con el mejor precio', () => {
    const grupos = agruparPreciosPorCadena([
      fila('a', 'Vea', 3000),
      fila('b', 'Supermercados DIA', 2800),
      fila('c', 'Supermercados DIA', 2800),
      fila('d', 'Supermercados DIA', 2900),
      fila('e', 'Jumbo', 2950),
    ]);
    expect(grupos.map((g) => g.nombre)).toEqual(['DIA', 'Jumbo', 'Vea']);
    const dia = grupos[0]!;
    expect(dia.filas.map((f) => f.sucursal.id)).toEqual(['b', 'c', 'd']);
    expect(dia.mejor.sucursal.id).toBe('b');
    expect([dia.precioMin, dia.precioMax, dia.conMejorPrecio]).toEqual([2800, 2900, 2]);
  });

  it('no muta la entrada y tolera vacío', () => {
    const entrada = [fila('a', 'Vea', 3), fila('b', 'Vea', 2)];
    agruparPreciosPorCadena(entrada);
    expect(entrada.map((f) => f.sucursal.id)).toEqual(['a', 'b']);
    expect(agruparPreciosPorCadena([])).toEqual([]);
  });
});
