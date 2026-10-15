import { describe, expect, it } from 'vitest';
import {
  agregarReciente,
  CATEGORIAS_RAPIDAS,
  deserializarRecientes,
  LIMITE_INICIAL,
  LIMITE_MAXIMO,
  ordenarProductos,
  parseOrden,
  puedeVerMas,
  quitarReciente,
  serializarRecientes,
  siguienteLimite,
} from './busqueda';
import type { ProductoResumen } from './types';

const prod = (ean: string, precio: number | null): ProductoResumen => ({
  ean,
  descripcion: ean,
  marca: null,
  presentacion: null,
  ean_valido: true,
  mejor_precio: precio === null ? null : { precio, bandera: 'Vea', sucursal_id: 's', es_promo: false },
});

describe('categorías rápidas', () => {
  it('incluye las pedidas y todas tienen texto de búsqueda', () => {
    const etiquetas = CATEGORIAS_RAPIDAS.map((c) => c.etiqueta);
    for (const e of ['Leche', 'Yerba', 'Aceite', 'Arroz', 'Fideos', 'Café', 'Gaseosas', 'Limpieza']) {
      expect(etiquetas).toContain(e);
    }
    expect(CATEGORIAS_RAPIDAS.every((c) => c.q.length >= 2)).toBe(true);
  });
});

describe('recientes', () => {
  it('agrega al principio, sin duplicar (ignora mayúsculas y tildes) y con tope', () => {
    let r: string[] = [];
    r = agregarReciente(r, 'leche');
    r = agregarReciente(r, 'Yerba mate');
    r = agregarReciente(r, 'LECHE');
    expect(r).toEqual(['LECHE', 'Yerba mate']);
    r = agregarReciente(r, 'café');
    r = agregarReciente(r, 'CAFE');
    expect(r).toEqual(['CAFE', 'LECHE', 'Yerba mate']);
    for (let i = 0; i < 10; i++) r = agregarReciente(r, `producto ${i}`);
    expect(r).toHaveLength(6);
    expect(r[0]).toBe('producto 9');
  });

  it('ignora búsquedas muy cortas y limpia espacios', () => {
    expect(agregarReciente(['a b'], 'x')).toEqual(['a b']);
    expect(agregarReciente([], '  leche   entera ')).toEqual(['leche entera']);
  });

  it('quita una búsqueda', () => {
    expect(quitarReciente(['leche', 'yerba'], 'LECHE')).toEqual(['yerba']);
  });

  it('serializa y lee, tolerando basura', () => {
    const r = ['leche', 'yerba'];
    expect(deserializarRecientes(serializarRecientes(r))).toEqual(r);
    expect(deserializarRecientes(null)).toEqual([]);
    expect(deserializarRecientes('{roto')).toEqual([]);
    expect(deserializarRecientes('{"v":1,"items":[1,"ok bien",null]}')).toEqual(['ok bien']);
    expect(deserializarRecientes('["a b","c d"]')).toEqual(['a b', 'c d']);
  });
});

describe('orden', () => {
  const lista = [prod('a', 300), prod('b', null), prod('c', 100), prod('d', 100), prod('e', 200)];

  it('relevancia respeta el orden original (y no muta)', () => {
    expect(ordenarProductos(lista, 'relevancia').map((p) => p.ean)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
  it('«más barato» ordena por mejor precio, estable, con los sin precio al final', () => {
    expect(ordenarProductos(lista, 'precio').map((p) => p.ean)).toEqual(['c', 'd', 'e', 'a', 'b']);
    expect(lista.map((p) => p.ean)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
  it('parseOrden', () => {
    expect(parseOrden('precio')).toBe('precio');
    expect(parseOrden('otra cosa')).toBe('relevancia');
    expect(parseOrden(null)).toBe('relevancia');
  });
});

describe('ver más', () => {
  it('sube de a 20 hasta el máximo', () => {
    expect(LIMITE_INICIAL).toBe(20);
    expect(siguienteLimite(20)).toBe(40);
    expect(siguienteLimite(80)).toBe(100);
    expect(siguienteLimite(100)).toBe(LIMITE_MAXIMO);
  });
  it('solo hay más si llegaron tantos como se pidieron y no se llegó al tope', () => {
    expect(puedeVerMas(20, 20)).toBe(true);
    expect(puedeVerMas(13, 20)).toBe(false);
    expect(puedeVerMas(100, 100)).toBe(false);
  });
});
