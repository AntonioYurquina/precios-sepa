import { describe, expect, it } from 'vitest';
import { createApiClient } from '../client';
import { comparar, type InfoSucursalDemo, type OfertaDemo } from './comparador';
import { buscar, construirIndice, type FilaProducto } from './indice';
import { crearFetchDemo, fragmentoDe, type FuenteDemo } from './motor';
import { cantidadMinima, elegirPrecio, parsearVigencia } from './promos';
import { normalizarConsulta, palabrasConsulta } from './texto';

const HOY = '2026-10-15';
const LLEVANDO_2 =
  '25% de descuento con cualquier medio de pago - Llevando 2 unidades - Vigencia: Desde el 07/10/2026 Hasta el 18/10/2026';

describe('promos (port de la API)', () => {
  it('lee el vencimiento de la leyenda', () => {
    expect(parsearVigencia('Vigencia: Desde el 07/10/2026 Hasta el 18/10/2026')).toBe('2026-10-18');
    expect(parsearVigencia('vence 5-1-27')).toBe('2027-01-05');
    expect(parsearVigencia('Hasta Agotar Stock o Finalice Vigencia')).toBeNull();
    expect(parsearVigencia('Hasta el 31/02/2026')).toBeNull();
    expect(parsearVigencia(null)).toBeNull();
  });

  it('lee la cantidad mínima solo de textos inequívocos', () => {
    expect(cantidadMinima(LLEVANDO_2)).toBe(2);
    expect(cantidadMinima('3X2 en lácteos')).toBe(3);
    expect(cantidadMinima('2DO AL 50% LECHE LV')).toBe(2);
    expect(cantidadMinima('a partir de 6 unidades')).toBe(6);
    expect(cantidadMinima('Pack 4X80M rinde más')).toBeNull();
    expect(cantidadMinima('20% de descuento con cualquier medio de pago')).toBeNull();
  });

  it('las variantes sin lookbehind (iOS < 16.4) leen igual las condiciones', () => {
    const nxm = new RegExp(String.raw`(?:^|[^\w.,])([2-9])\s*[xX]\s*([1-8])(?![\w.,])`);
    expect(nxm.exec('Promo 3X2 en lácteos')?.slice(1, 3)).toEqual(['3', '2']);
    expect(nxm.test('Pack 4X80M')).toBe(false);
    const segunda = new RegExp(String.raw`(?:^|[^\w.,])(?:2\s*(?:do|da|nd|º|°|ª)|segund[oa])\s*(?:unidad\s*)?(?:al\s*)?\d{1,3}\s*%`, 'i');
    expect(segunda.test('2DO AL 50% LECHE')).toBe(true);
    expect(segunda.test('Descuento 12do 50%')).toBe(false);
  });

  it('una promo por cantidad solo vale si se lleva esa cantidad (caso real: $12.900 vs $6.450)', () => {
    const uno = elegirPrecio(12900, 6450, LLEVANDO_2, null, null, { hoy: HOY, cantidad: 1 });
    expect(uno).toMatchObject({ precio: 12900, esPromo: false });
    const dos = elegirPrecio(12900, 6450, LLEVANDO_2, null, null, { hoy: HOY, cantidad: 2 });
    expect(dos).toMatchObject({ precio: 6450, esPromo: true, promoHasta: '2026-10-18' });
    const tres = elegirPrecio(12900, 6450, LLEVANDO_2, null, null, { hoy: HOY, cantidad: 3 });
    expect(tres?.precio).toBe(8600); // 2 con promo + 1 a lista, promediado
    expect(tres?.promoDesc).toContain('la promo cubre 2 de las 3 unidades');
  });

  it('ignora promos vencidas o absurdas y respeta incluirPromos=false', () => {
    expect(elegirPrecio(100, 50, 'Hasta el 14/10/2026', null, null, { hoy: HOY })).toMatchObject({ precio: 100, esPromo: false });
    expect(elegirPrecio(100, 50, 'Hasta el 15/10/2026', null, null, { hoy: HOY })).toMatchObject({ precio: 50, esPromo: true });
    expect(elegirPrecio(100, 50, 'Llevando 1800 unidades', null, null, { hoy: HOY, cantidad: 2000 })).toMatchObject({ precio: 100 });
    expect(elegirPrecio(100, 50, null, null, null, { hoy: HOY, incluirPromos: false })).toMatchObject({ precio: 100, esPromo: false });
    expect(elegirPrecio(null, 50, null, null, null, { hoy: HOY, incluirPromos: false })).toMatchObject({ precio: 50, esPromo: true });
    expect(elegirPrecio(0, null, null, null, null, { hoy: HOY })).toBeNull();
  });
});

describe('comparador (port de la API)', () => {
  const info = (id: string, bandera: string, url: string): [string, InfoSucursalDemo] => [
    id,
    { id, bandera, nombre: id, direccion: null, localidad: 'Salta', tienda_online_url: url },
  ];
  const sucursales = new Map([info('S1', 'Uno', 'https://uno.test'), info('S2', 'Dos', 'https://dos.test'), info('S3', 'Tres', 'https://tres.test')]);
  const of = (ean: string, sid: string, precio: number, esPromo = false): OfertaDemo => ({
    ean, sucursalId: sid, precio, esPromo, promoDesc: esPromo ? 'promo' : null, promoHasta: null,
  });
  const items = [
    { ean: 'A', descripcion: 'Producto A', cantidad: 2 },
    { ean: 'B', descripcion: 'Producto B', cantidad: 1 },
  ];
  const ofertas = [of('A', 'S1', 100), of('B', 'S1', 50), of('A', 'S2', 90), of('B', 'S2', 60), of('A', 'S3', 80, true)];

  it('ordena por cobertura y luego por total, y recomienda la primera', () => {
    const r = comparar(items, ofertas, sucursales);
    expect(r.por_sucursal.map((s) => [s.sucursal.id, s.total, s.items_encontrados])).toEqual([
      ['S2', 240, 2],
      ['S1', 250, 2],
      ['S3', 160, 1],
    ]);
    expect(r.por_sucursal[2]!.items_faltantes).toEqual(['B']);
    expect(r.recomendacion).toEqual({ sucursal_id: 'S2', ahorro_vs_segunda: 10, ahorro_vs_mas_cara: 10 });
  });

  it('arma la mejor combinación por tienda y calcula el ahorro con los mismos ítems', () => {
    const c = comparar(items, ofertas, sucursales).mejor_combinacion!;
    expect(c.total).toBe(210); // A en S3 (2×80) + B en S1 (50)
    expect(c.ahorro_vs_recomendada).toBe(30); // 240 − 210
    expect(c.por_bandera.map((g) => [g.bandera, g.subtotal])).toEqual([['Tres', 160], ['Uno', 50]]);
    expect(c.por_bandera[0]!.items[0]).toMatchObject({ es_promo: true, promo_desc: 'promo', sucursal_id: 'S3' });
  });

  it('sin ofertas todo vuelve vacío', () => {
    expect(comparar(items, [], sucursales)).toEqual({ por_sucursal: [], recomendacion: null, mejor_combinacion: null });
  });
});

describe('búsqueda en el navegador', () => {
  const filas: FilaProducto[] = [
    ['1', 'MERMELADA DE DURAZNO ARCOR 454 G', 'ARCOR', '454 GR', 1, 5, 2800, 'DIA', 'D1', 0],
    ['2', 'Mermeladas ARCOR ciruela 454gr', 'ARCOR', null, 1, 3, 2900, 'Vea', 'V1', 0],
    ['3', 'LECHE ENTERA LA SERENISIMA 1L', 'LASER', '1 LT', 1, 6, 2186.25, 'DIA', 'D2', 1],
    ['4', 'Yerba mate Taragüí 1 kg', 'TARAGUI', null, 1, 4, 9000, 'Jumbo', 'J1', 0],
  ];
  const indice = construirIndice(filas);

  it('encuentra por palabra, por prefijo y tolera un error de tipeo', () => {
    expect(buscar(indice, 'mermelada', 10).map((f) => f[0])).toEqual(['1', '2']);
    expect(buscar(indice, 'mermelda', 10).map((f) => f[0])).toContain('1');
    expect(buscar(indice, 'yerba taragui', 10).map((f) => f[0])).toEqual(['4']);
    expect(buscar(indice, 'zzzz', 10)).toEqual([]);
  });

  it('busca por EAN exacto y normaliza la consulta', () => {
    expect(buscar(indice, '12345678', 10)).toEqual([]);
    expect(normalizarConsulta('Leche de la Serenísima')).toBe('leche serenisima');
    expect(palabrasConsulta('papel higiénico x 4 rollos')).toEqual(['papel', 'higienico', 'rollos']);
  });
});

describe('motor de la demo (rutas de la API sobre la captura)', () => {
  const SUCS = [
    { id: 'D1', bandera: 'Supermercados DIA', nombre: 'DIA 1', tipo: 'Autoservicio', direccion: 'Calle 1', localidad: 'Salta', lat: -24.7, lng: -65.4, tienda_online_url: 'https://dia.test' },
    { id: 'V1', bandera: 'Vea', nombre: 'Vea 1', tipo: 'Supermercado', direccion: 'Calle 2', localidad: 'Orán', lat: null, lng: null, tienda_online_url: 'https://vea.test' },
  ];
  const LEYENDAS = [LLEVANDO_2];
  const PRODUCTOS: FilaProducto[] = [
    ['111', 'LECHE ENTERA LARGA VIDA 1L', 'LV', null, 1, 2, 1000, 'Vea', 'V1', 0],
    ['222', 'ACEITE GIRASOL COCINERO 900 CC', 'COCINERO', null, 1, 1, 6450, 'Supermercados DIA', 'D1', 1],
  ];
  const FRAGMENTOS = 4;
  const frag: Record<number, Record<string, unknown[]>> = { 0: {}, 1: {}, 2: {}, 3: {} };
  frag[fragmentoDe('111', FRAGMENTOS)]!['111'] = [[0, 1200, null, -1, null, -1], [1, 1000, null, -1, null, -1]];
  frag[fragmentoDe('222', FRAGMENTOS)]!['222'] = [[0, 12900, 6450, 0, null, -1]];
  const fuente: FuenteDemo = {
    async json<T>(ruta: string) {
      const datos: Record<string, unknown> = {
        'meta.json': { fecha_datos: HOY, provincia: 'salta', fragmentos: FRAGMENTOS, totales: { sucursales: 2, productos: 2, precios: 3 } },
        'sucursales.json': SUCS,
        'leyendas.json': LEYENDAS,
        'productos.json': PRODUCTOS,
      };
      const m = /^precios\/(\d+)\.json$/.exec(ruta);
      if (m) return frag[Number(m[1])] as T;
      if (!(ruta in datos)) throw new Error(`no existe ${ruta}`);
      return datos[ruta] as T;
    },
  };
  const api = createApiClient({ baseUrl: 'http://demo.local', fetch: crearFetchDemo(fuente) });

  it('responde salud, sucursales (con filtro de localidad) y búsqueda', async () => {
    expect(await api.health()).toMatchObject({ status: 'ok', ultima_fecha: HOY, provincia: 'salta' });
    expect((await api.listarSucursales()).map((s) => s.id)).toEqual(['D1', 'V1']);
    expect((await api.listarSucursales({ localidad: 'oran' })).map((s) => s.id)).toEqual(['V1']);
    const r = await api.buscarProductos('leche');
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ ean: '111', mejor_precio: { precio: 1000, bandera: 'Vea' } });
  });

  it('lista los precios de un producto ordenados y con la promo vigente', async () => {
    const filas = await api.preciosDeProducto('111');
    expect(filas.map((f) => [f.sucursal.id, f.mejor_precio])).toEqual([['V1', 1000], ['D1', 1200]]);
    const aceite = await api.preciosDeProducto('222');
    // una unidad: la promo «Llevando 2» no cuenta para mejor_precio, pero se muestra con su condición
    expect(aceite[0]).toMatchObject({ mejor_precio: 12900, es_promo: false, precio_promo1: 6450, promo1_hasta: '2026-10-18' });
    await expect(api.obtenerProducto('999')).rejects.toMatchObject({ status: 404 });
  });

  it('compara una lista: resuelve por EAN y por texto, y aplica la cantidad a la promo', async () => {
    const r = await api.compararLista({
      items: [{ ean: '222', cantidad: 2 }, { q: 'leche entera larga vida', cantidad: 1 }, { q: 'cosa inventada xyz', cantidad: 1 }],
      localidad: null,
      incluir_promos: true,
    });
    expect(r.resueltos.map((i) => i.ean)).toEqual(['222', '111']);
    expect(r.no_encontrados).toHaveLength(1);
    const dia = r.por_sucursal.find((s) => s.sucursal.id === 'D1')!;
    expect(dia.detalle.find((d) => d.ean === '222')).toMatchObject({ precio_usado: 6450, subtotal: 12900, es_promo: true });
    expect(r.recomendacion?.sucursal_id).toBe('D1');

    const sinPromos = await api.compararLista({ items: [{ ean: '222', cantidad: 2 }], localidad: null, incluir_promos: false });
    expect(sinPromos.por_sucursal[0]!.total).toBe(25800);
    expect(sinPromos.incluir_promos).toBe(false);
  });

  it('valida el pedido y no expone la administración', async () => {
    await expect(api.compararLista({ items: [], localidad: null, incluir_promos: true })).rejects.toMatchObject({ status: 422 });
    await expect(api.compararLista({ items: [{ ean: '111', cantidad: 1e22 }], localidad: null, incluir_promos: true })).rejects.toMatchObject({ status: 422 });
    await expect(api.estadoAdmin('x')).rejects.toMatchObject({ status: 503 });
  });
});
