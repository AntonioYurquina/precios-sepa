import { describe, expect, it, vi } from 'vitest';
import { createApiClient, normalizarComparacion, type FetchLike } from './client';
import { ApiError } from './errors';
import { construirRequestComparar } from './lista';
import { respuestaEjemplo } from './test-fixtures';

function json(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function clienteCon(respuesta: Response | (() => Response | Promise<Response>)) {
  const fetchMock = vi.fn<FetchLike>(async () => (typeof respuesta === 'function' ? respuesta() : respuesta.clone()));
  return { fetchMock, api: createApiClient({ baseUrl: 'http://api.test/', fetch: fetchMock }) };
}

describe('createApiClient', () => {
  it('usa localhost:8000 por defecto y recorta la barra final', () => {
    expect(createApiClient().baseUrl).toBe('http://localhost:8000');
    expect(createApiClient({ baseUrl: 'http://x.test///' }).baseUrl).toBe('http://x.test');
    expect(createApiClient({ baseUrl: '  ' }).baseUrl).toBe('http://localhost:8000');
  });

  it('health llama a /health', async () => {
    const { api, fetchMock } = clienteCon(json({ status: 'ok', ultima_fecha: '2026-10-15', provincia: 'salta' }));
    const r = await api.health();
    expect(r.ultima_fecha).toBe('2026-10-15');
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://api.test/health');
  });

  it('buscarProductos arma la query con q y limit (default 20) y escapa el texto', async () => {
    const { api, fetchMock } = clienteCon(json([]));
    await api.buscarProductos('leche ñandú & café');
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'http://api.test/productos?q=leche+%C3%B1and%C3%BA+%26+caf%C3%A9&limit=20',
    );
    await api.buscarProductos('x', { limit: 5 });
    expect(fetchMock.mock.calls[1]?.[0]).toBe('http://api.test/productos?q=x&limit=5');
  });

  it('pasa el AbortSignal al fetch', async () => {
    const { api, fetchMock } = clienteCon(json([]));
    const ac = new AbortController();
    await api.buscarProductos('x', { signal: ac.signal });
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBe(ac.signal);
  });

  it('obtenerProducto y preciosDeProducto escapan el EAN y omiten parámetros vacíos', async () => {
    const { api, fetchMock } = clienteCon(json([]));
    await api.obtenerProducto('779/07');
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://api.test/productos/779%2F07');
    await api.preciosDeProducto('7790742000002');
    expect(fetchMock.mock.calls[1]?.[0]).toBe('http://api.test/productos/7790742000002/precios');
    await api.preciosDeProducto('7790742000002', { localidad: 'Salta', fecha: '2026-10-15' });
    expect(fetchMock.mock.calls[2]?.[0]).toBe(
      'http://api.test/productos/7790742000002/precios?localidad=Salta&fecha=2026-10-15',
    );
    await api.preciosDeProducto('1', { localidad: '  ', fecha: null });
    expect(fetchMock.mock.calls[3]?.[0]).toBe('http://api.test/productos/1/precios');
  });

  it('listarSucursales manda localidad solo si hay', async () => {
    const { api, fetchMock } = clienteCon(json([]));
    await api.listarSucursales();
    await api.listarSucursales({ localidad: 'San Lorenzo' });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://api.test/sucursales');
    expect(fetchMock.mock.calls[1]?.[0]).toBe('http://api.test/sucursales?localidad=San+Lorenzo');
  });

  it('compararLista hace POST JSON con el request y normaliza la respuesta', async () => {
    const { api, fetchMock } = clienteCon(json(respuestaEjemplo()));
    const request = construirRequestComparar([{ ean: '111', descripcion: 'Leche', cantidad: 2 }], 'Salta');
    const r = await api.compararLista(request);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('http://api.test/listas/comparar');
    expect(init?.method).toBe('POST');
    expect((init?.headers as Record<string, string>)['Content-Type']).toBe('application/json');
    expect(JSON.parse(init?.body as string)).toEqual({
      items: [{ ean: '111', cantidad: 2 }],
      localidad: 'Salta',
      incluir_promos: true,
    });
    expect(r.por_sucursal).toHaveLength(2);
  });

  it('compararLista manda incluir_promos=false explícito y conserva el eco de la respuesta', async () => {
    const { api, fetchMock } = clienteCon(json({ ...respuestaEjemplo(), incluir_promos: false }));
    const request = construirRequestComparar([{ ean: '111', descripcion: 'Leche', cantidad: 1 }], null, false);
    const r = await api.compararLista(request);
    expect(JSON.parse(fetchMock.mock.calls[0]![1]?.body as string).incluir_promos).toBe(false);
    expect(r.incluir_promos).toBe(false);
  });

  it('usa el fetch global cuando no se inyecta uno', async () => {
    const original = globalThis.fetch;
    const falso = vi.fn(async () => json({ status: 'ok', ultima_fecha: null, provincia: 'salta' }));
    globalThis.fetch = falso as unknown as typeof fetch;
    try {
      const r = await createApiClient({ baseUrl: 'http://g.test' }).health();
      expect(r.ultima_fecha).toBeNull();
      expect(falso).toHaveBeenCalledOnce();
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe('manejo de errores', () => {
  it('extrae detail en forma de string', async () => {
    const { api } = clienteCon(json({ detail: 'Producto no encontrado' }, 404));
    const error = await api.obtenerProducto('1').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe('Producto no encontrado');
    expect((error as ApiError).status).toBe(404);
    expect((error as ApiError).esNoEncontrado).toBe(true);
  });

  it('extrae detail en forma de lista de objetos con msg', async () => {
    const { api } = clienteCon(
      json({ detail: [{ loc: ['body', 'items', 0, 'cantidad'], msg: 'Input should be greater than 0', type: 'x' }] }, 422),
    );
    const error = (await api
      .compararLista({ items: [], localidad: null, incluir_promos: true })
      .catch((e: unknown) => e)) as ApiError;
    expect(error.message).toBe('cantidad: Input should be greater than 0');
    expect(error.status).toBe(422);
  });

  it('usa un mensaje por estado cuando no hay detail utilizable', async () => {
    const { api } = clienteCon(new Response('<html>Bad gateway</html>', { status: 502 }));
    const error = (await api.health().catch((e: unknown) => e)) as ApiError;
    expect(error.message).toMatch(/problema/);
    expect(error.status).toBe(502);
  });

  it('convierte una falla de red en ApiError con status 0', async () => {
    const { api } = clienteCon(() => {
      throw new TypeError('Failed to fetch');
    });
    const error = (await api.health().catch((e: unknown) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.esErrorDeRed).toBe(true);
    expect(error.message).toMatch(/conectar/);
  });

  it('deja pasar los AbortError tal cual', async () => {
    const { api } = clienteCon(() => {
      throw new DOMException('Aborted', 'AbortError');
    });
    const error = await api.health().catch((e: unknown) => e);
    expect(error).not.toBeInstanceOf(ApiError);
    expect((error as Error).name).toBe('AbortError');
  });

  it('falla con un mensaje claro si la respuesta ok no es JSON', async () => {
    const { api } = clienteCon(new Response('hola', { status: 200 }));
    await expect(api.health()).rejects.toThrow(/no entendimos/);
  });
});

describe('normalizarComparacion', () => {
  it('rellena listas faltantes y deja null lo opcional', () => {
    const r = normalizarComparacion({ fecha: '2026-10-15' });
    expect(r).toEqual({
      fecha: '2026-10-15',
      resueltos: [],
      ambiguos: [],
      no_encontrados: [],
      por_sucursal: [],
      recomendacion: null,
      mejor_combinacion: null,
    });
  });

  it('completa campos anidados faltantes', () => {
    const r = normalizarComparacion({
      por_sucursal: [{ sucursal: { id: 'S', bandera: 'Vea' }, total: 1, items_encontrados: 1 } as never],
      mejor_combinacion: { total: 1, ahorro_vs_recomendada: null, por_bandera: [{ bandera: 'Vea', subtotal: 1 } as never] } as never,
    });
    expect(r.por_sucursal[0]?.items_faltantes).toEqual([]);
    expect(r.por_sucursal[0]?.detalle).toEqual([]);
    expect(r.mejor_combinacion?.items_faltantes).toEqual([]);
    expect(r.mejor_combinacion?.por_bandera[0]?.items).toEqual([]);
    expect(r.mejor_combinacion?.por_bandera[0]?.tienda_online_url).toBeNull();
  });

  it('completa promo_desc y promo_hasta con null en los ítems cuando la API no los manda', () => {
    const vieja = respuestaEjemplo();
    const r = normalizarComparacion(vieja);
    expect(r.por_sucursal[0]?.detalle[0]).toMatchObject({ promo_desc: null, promo_hasta: null });
    expect(r.mejor_combinacion?.por_bandera[0]?.items[0]).toMatchObject({ promo_desc: null, promo_hasta: null });
    expect(r.incluir_promos).toBeUndefined();
  });

  it('conserva promo_desc, promo_hasta e incluir_promos cuando la API los manda', () => {
    const nueva = respuestaEjemplo();
    nueva.incluir_promos = true;
    nueva.por_sucursal[0]!.detalle[1]!.promo_desc = '20% de descuento - Vigencia: Hasta el 18/10/2026';
    nueva.por_sucursal[0]!.detalle[1]!.promo_hasta = '2026-10-18';
    const r = normalizarComparacion(nueva);
    expect(r.incluir_promos).toBe(true);
    expect(r.por_sucursal[0]?.detalle[1]).toMatchObject({
      promo_desc: '20% de descuento - Vigencia: Hasta el 18/10/2026',
      promo_hasta: '2026-10-18',
    });
  });
});

describe('endpoints de administración', () => {
  const estadoMinimo = { en_curso: false, progreso: null, ultima: null, ultima_exitosa: null, historial: [] };

  it('estadoAdmin manda el token como Bearer y nunca en la URL', async () => {
    const { api, fetchMock } = clienteCon(json(estadoMinimo));
    await api.estadoAdmin('secreto-123');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('http://api.test/admin/estado');
    expect(url).not.toContain('secreto');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer secreto-123');
  });

  it('actualizarAdmin hace POST con Bearer y acepta 202 con o sin cuerpo', async () => {
    const con = clienteCon(json({ iniciada: true, origen: 'manual' }, 202));
    expect(await con.api.actualizarAdmin('t')).toEqual({ iniciada: true, origen: 'manual' });
    expect(con.fetchMock.mock.calls[0]![1]?.method).toBe('POST');
    expect((con.fetchMock.mock.calls[0]![1]?.headers as Record<string, string>).Authorization).toBe('Bearer t');

    const sin = clienteCon(new Response(null, { status: 202 }));
    await expect(sin.api.actualizarAdmin('t')).resolves.toEqual({});
  });

  it('401, 409 y 503 llegan como ApiError con su estado y el detail del servidor', async () => {
    for (const [status, detail] of [
      [401, 'Token inválido'],
      [409, 'Ya hay una actualización en curso'],
      [503, 'Administración deshabilitada'],
    ] as const) {
      const { api } = clienteCon(json({ detail }, status));
      const error = (await api.actualizarAdmin('t').catch((e: unknown) => e)) as ApiError;
      expect(error).toBeInstanceOf(ApiError);
      expect(error.status).toBe(status);
      expect(error.message).toBe(detail);
    }
  });

  it('el health nuevo trae ultima_actualizacion', async () => {
    const { api } = clienteCon(
      json({ status: 'ok', ultima_fecha: '2026-10-15', provincia: 'salta', ultima_actualizacion: '2026-10-15T13:31:12-03:00' }),
    );
    expect((await api.health()).ultima_actualizacion).toBe('2026-10-15T13:31:12-03:00');
  });
});
