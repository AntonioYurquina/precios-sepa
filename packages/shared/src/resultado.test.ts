import { describe, expect, it } from 'vitest';
import { textoCopiarLista } from './copiar';
import {
  ahorroSignificativo,
  descripcionesPorEan,
  etiquetaLocalidad,
  etiquetaNoEncontrado,
  localidadesDeSucursales,
  sucursalRecomendada,
  totalProductosSucursal,
  ubicacionSucursal,
  urlSegura,
} from './resultado';
import { respuestaEjemplo } from './test-fixtures';

describe('textoCopiarLista', () => {
  it('genera «cantidad x descripción» por línea', () => {
    const grupo = respuestaEjemplo().mejor_combinacion!.por_bandera[0]!;
    expect(textoCopiarLista(grupo.items)).toBe('3 x Fideos 500 g\n1 x Aceite 900 ml');
  });
  it('formatea cantidades decimales con coma y limpia espacios', () => {
    expect(textoCopiarLista([{ cantidad: 1.5, descripcion: '  Carne   picada ' }])).toBe('1,5 x Carne picada');
  });
  it('lista vacía da texto vacío', () => {
    expect(textoCopiarLista([])).toBe('');
  });
});

describe('sucursalRecomendada', () => {
  it('encuentra la sucursal por id de la recomendación', () => {
    const r = respuestaEjemplo();
    r.recomendacion = { sucursal_id: 'S2', ahorro_vs_segunda: null, ahorro_vs_mas_cara: null };
    expect(sucursalRecomendada(r)?.sucursal.id).toBe('S2');
  });
  it('cae a la primera del ranking y a null si no hay nada', () => {
    const r = respuestaEjemplo();
    r.recomendacion = null;
    expect(sucursalRecomendada(r)?.sucursal.id).toBe('S1');
    r.por_sucursal = [];
    expect(sucursalRecomendada(r)).toBeNull();
  });
});

describe('ahorroSignificativo', () => {
  it('ignora null, cero y ruido de redondeo', () => {
    expect(ahorroSignificativo(null)).toBeNull();
    expect(ahorroSignificativo(0)).toBeNull();
    expect(ahorroSignificativo(0.001)).toBeNull();
    expect(ahorroSignificativo(-5)).toBeNull();
    expect(ahorroSignificativo(123.4)).toBe(123.4);
  });
});

describe('urlSegura', () => {
  it('solo deja pasar http(s)', () => {
    expect(urlSegura('https://www.carrefour.com.ar')).toBe('https://www.carrefour.com.ar/');
    expect(urlSegura('http://tienda.test/a?b=1')).toBe('http://tienda.test/a?b=1');
    expect(urlSegura('javascript:alert(1)')).toBeNull();
    expect(urlSegura('data:text/html,hola')).toBeNull();
    expect(urlSegura('www.sinprotocolo.com')).toBeNull();
    expect(urlSegura('')).toBeNull();
    expect(urlSegura(null)).toBeNull();
  });
});

describe('ubicacionSucursal', () => {
  it('une dirección y localidad sin repetir', () => {
    expect(ubicacionSucursal({ direccion: 'Mitre 50', localidad: 'Salta' })).toBe('Mitre 50, Salta');
    expect(ubicacionSucursal({ direccion: 'Mitre 50, Salta', localidad: 'Salta' })).toBe('Mitre 50, Salta');
    expect(ubicacionSucursal({ direccion: null, localidad: 'Salta' })).toBe('Salta');
    expect(ubicacionSucursal({ direccion: ' ', localidad: undefined })).toBe('');
  });
});

describe('descripcionesPorEan y helpers de ítems', () => {
  it('junta descripciones de resueltos, detalle y combinación', () => {
    const r = respuestaEjemplo();
    r.resueltos = [];
    const mapa = descripcionesPorEan(r);
    expect(mapa.get('111')).toBe('Leche entera 1 L');
    expect(mapa.get('333')).toBe('Aceite 900 ml');
  });
  it('totalProductosSucursal suma encontrados y faltantes', () => {
    expect(totalProductosSucursal(respuestaEjemplo().por_sucursal[1]!)).toBe(3);
  });
  it('etiquetaNoEncontrado prefiere q y cae al EAN', () => {
    expect(etiquetaNoEncontrado({ ean: null, q: 'caviar', cantidad: 1 })).toBe('caviar');
    expect(etiquetaNoEncontrado({ ean: '123', q: null, cantidad: 1 })).toBe('EAN 123');
    expect(etiquetaNoEncontrado({ ean: null, q: null, cantidad: 1 })).toMatch(/sin identificar/);
  });
});

describe('localidades', () => {
  it('deriva localidades distintas y ordenadas, ignorando vacías', () => {
    const r = localidadesDeSucursales([
      { localidad: 'SALTA' },
      { localidad: 'Salta' },
      { localidad: 'San Lorenzo' },
      { localidad: null },
      { localidad: '  ' },
      { localidad: 'SALTA' },
      { localidad: 'Cafayate' },
    ]);
    expect(r.map((o) => o.etiqueta)).toEqual(['Cafayate', 'Salta', 'Salta', 'San Lorenzo']);
    expect(r.map((o) => o.valor)).toContain('SALTA');
    expect(r.map((o) => o.valor)).toContain('Salta');
    expect(r).toHaveLength(4);
  });
  it('etiquetaLocalidad capitaliza solo lo que viene en mayúsculas', () => {
    expect(etiquetaLocalidad('SAN LORENZO')).toBe('San Lorenzo');
    expect(etiquetaLocalidad('Rosario de la Frontera')).toBe('Rosario de la Frontera');
  });
});
