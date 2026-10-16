/**
 * Motor de la demo: atiende las MISMAS rutas que la API real (`/health`, `/productos`, `/sucursales`,
 * `/listas/comparar`…) pero resolviéndolas en el navegador con una captura congelada de los datos.
 *
 * Se enchufa al cliente de `createApiClient({ fetch: crearFetchDemo(fuente) })`, así las pantallas
 * no saben si hablan con la API o con la captura.
 */
import type { FetchLike } from '../client';
import type {
  CompararResponse,
  HealthResponse,
  ItemAmbiguo,
  ItemNoEncontrado,
  PrecioSucursal,
  ProductoResumen,
  Sucursal,
} from '../types';
import {
  comparar,
  type InfoSucursalDemo,
  type ItemResueltoDemo,
  type OfertaDemo,
} from './comparador';
import {
  buscar,
  candidatos,
  construirIndice,
  MAX_CANDIDATOS,
  UMBRAL_CANDIDATO,
  UMBRAL_RESUELTO,
  type FilaProducto,
  type IndiceProductos,
} from './indice';
import { elegirPrecio, parsearVigencia, promoIgnorada } from './promos';
import { dinero, normalizar, normalizarConsulta } from './texto';

export interface FuenteDemo {
  /** Devuelve el JSON de la captura (`meta.json`, `productos.json`, `precios/12.json`…). */
  json<T>(ruta: string): Promise<T>;
}

export interface MetaDemo {
  fecha_datos: string;
  provincia: string;
  ultima_actualizacion?: string | null;
  fragmentos: number;
  totales: { sucursales: number; productos: number; precios: number };
}

/** [indice_sucursal, lista, promo1, leyenda1, promo2, leyenda2] (leyendas: índice o -1) */
type FilaCruda = [number, number | null, number | null, number, number | null, number];

/** Mismo cálculo que `shard()` en scripts/exportar-demo.py. */
export function fragmentoDe(ean: string, fragmentos: number): number {
  let suma = 0;
  for (let i = 0; i < ean.length; i++) suma += ean.charCodeAt(i);
  return suma % fragmentos;
}

const MAX_CANTIDAD = 9999;

class ErrorHttp extends Error {
  constructor(
    readonly status: number,
    readonly detalle: string,
  ) {
    super(detalle);
  }
}

function responder(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });
}

export function crearFetchDemo(fuente: FuenteDemo): FetchLike {
  let basePromesa: Promise<{
    meta: MetaDemo;
    sucursales: Sucursal[];
    leyendas: string[];
    indice: IndiceProductos;
  }> | null = null;
  const fragmentosCargados = new Map<number, Promise<Record<string, FilaCruda[]>>>();

  function base() {
    basePromesa ??= Promise.all([
      fuente.json<MetaDemo>('meta.json'),
      fuente.json<Sucursal[]>('sucursales.json'),
      fuente.json<string[]>('leyendas.json'),
      fuente.json<FilaProducto[]>('productos.json'),
    ])
      .then(([meta, sucursales, leyendas, filas]) => ({ meta, sucursales, leyendas, indice: construirIndice(filas) }))
      .catch((error) => {
        basePromesa = null; // permite reintentar si falló la red
        throw error;
      });
    return basePromesa;
  }

  async function filasDe(ean: string): Promise<FilaCruda[]> {
    const { meta } = await base();
    const n = fragmentoDe(ean, meta.fragmentos);
    let promesa = fragmentosCargados.get(n);
    if (!promesa) {
      promesa = fuente.json<Record<string, FilaCruda[]>>(`precios/${n}.json`);
      fragmentosCargados.set(n, promesa);
      promesa.catch(() => fragmentosCargados.delete(n));
    }
    return (await promesa)[ean] ?? [];
  }

  const enLocalidad = (s: Sucursal, localidad: string | null) =>
    !localidad || normalizar(s.localidad ?? '') === normalizar(localidad);

  function resumen(fila: FilaProducto): ProductoResumen {
    return {
      ean: fila[0],
      descripcion: fila[1],
      marca: fila[2],
      presentacion: fila[3],
      ean_valido: fila[4] === 1,
      mejor_precio:
        fila[6] !== null && fila[7] !== null && fila[8] !== null
          ? { precio: fila[6], bandera: fila[7], sucursal_id: fila[8], es_promo: fila[9] === 1 }
          : null,
    };
  }

  async function rutaProductos(url: URL): Promise<ProductoResumen[]> {
    const { indice } = await base();
    const limite = Math.min(Math.max(Number(url.searchParams.get('limit')) || 20, 1), 100);
    return buscar(indice, url.searchParams.get('q') ?? '', limite).map(resumen);
  }

  async function rutaPrecios(ean: string, url: URL): Promise<PrecioSucursal[]> {
    const { meta, sucursales, leyendas, indice } = await base();
    if (!indice.porEan.has(ean)) throw new ErrorHttp(404, 'Producto no encontrado');
    const localidad = url.searchParams.get('localidad');
    const hoy = meta.fecha_datos;
    const ley = (i: number) => (i >= 0 ? (leyendas[i] ?? null) : null);
    const filas: PrecioSucursal[] = [];
    for (const [si, lista, p1, i1, p2, i2] of await filasDe(ean)) {
      const s = sucursales[si]!;
      if (!enLocalidad(s, localidad)) continue;
      const d1 = ley(i1);
      const d2 = ley(i2);
      const elegido = elegirPrecio(lista, p1, d1, p2, d2, { hoy });
      if (!elegido) continue;
      const vigente1 = p1 !== null && !promoIgnorada(d1, hoy);
      const vigente2 = p2 !== null && !promoIgnorada(d2, hoy);
      filas.push({
        sucursal: {
          id: s.id,
          bandera: s.bandera,
          nombre: s.nombre,
          direccion: s.direccion,
          localidad: s.localidad,
          lat: s.lat,
          lng: s.lng,
          tienda_online_url: s.tienda_online_url,
        },
        precio_lista: lista,
        precio_promo1: vigente1 ? p1 : null,
        promo1_desc: vigente1 ? d1 : null,
        promo1_hasta: vigente1 ? parsearVigencia(d1) : null,
        precio_promo2: vigente2 ? p2 : null,
        promo2_desc: vigente2 ? d2 : null,
        promo2_hasta: vigente2 ? parsearVigencia(d2) : null,
        mejor_precio: dinero(elegido.precio),
        es_promo: elegido.esPromo,
      });
    }
    filas.sort((a, b) => a.mejor_precio - b.mejor_precio || (a.sucursal.id < b.sucursal.id ? -1 : 1));
    return filas;
  }

  async function rutaComparar(cuerpo: unknown): Promise<CompararResponse> {
    const { meta, sucursales, leyendas, indice } = await base();
    const pedido = (cuerpo ?? {}) as {
      items?: { ean?: string; q?: string; cantidad?: number }[];
      localidad?: string | null;
      incluir_promos?: boolean;
    };
    const entradas = pedido.items ?? [];
    if (entradas.length === 0) throw new ErrorHttp(422, 'La lista no tiene ítems.');
    for (const e of entradas) {
      const c = e.cantidad ?? 1;
      if (!(c > 0 && c <= MAX_CANTIDAD)) throw new ErrorHttp(422, `Cantidad inválida: debe estar entre 0 y ${MAX_CANTIDAD}.`);
      if (!e.ean && !e.q) throw new ErrorHttp(422, 'Cada ítem necesita un EAN o un texto.');
    }
    const incluirPromos = pedido.incluir_promos !== false;
    const localidad = pedido.localidad ?? null;

    // ---- Resolver renglones: EAN conocido → resuelto; texto → resuelto / ambiguo / no encontrado.
    const resueltos = new Map<string, ItemResueltoDemo>();
    const ambiguos = new Map<string, ItemAmbiguo>();
    const noEncontrados = new Map<string, ItemNoEncontrado>();
    const sumar = (ean: string, descripcion: string, cantidad: number) => {
      const previo = resueltos.get(ean);
      resueltos.set(ean, { ean, descripcion, cantidad: cantidad + (previo?.cantidad ?? 0) });
    };
    for (const e of entradas) {
      const cantidad = e.cantidad ?? 1;
      const fila = e.ean ? indice.filas[indice.porEan.get(e.ean) ?? -1] : undefined;
      if (fila) {
        sumar(fila[0], fila[1], cantidad);
        continue;
      }
      const norm = e.q ? normalizarConsulta(e.q) : '';
      const cands = norm.length >= 2 ? candidatos(indice, e.q!).filter((c) => c.puntaje >= UMBRAL_CANDIDATO) : [];
      if (cands.length > 0 && cands[0]!.puntaje >= UMBRAL_RESUELTO) {
        sumar(cands[0]!.ean, cands[0]!.descripcion, cantidad);
      } else if (cands.length > 0) {
        const previo = ambiguos.get(norm);
        if (previo) previo.cantidad += cantidad;
        else {
          ambiguos.set(norm, {
            q: e.q!,
            cantidad,
            candidatos: cands.slice(0, MAX_CANDIDATOS).map((c) => ({ ean: c.ean, descripcion: c.descripcion })),
          });
        }
      } else {
        const clave = `${e.ean ?? ''}|${e.q ?? ''}`;
        const previo = noEncontrados.get(clave);
        if (previo) previo.cantidad += cantidad;
        else noEncontrados.set(clave, { ean: e.ean ?? null, q: e.q ?? null, cantidad });
      }
    }

    // ---- Ofertas: el precio a usar de cada EAN en cada sucursal, según cantidad y promos.
    const items = [...resueltos.values()];
    const ofertas: OfertaDemo[] = [];
    const infoSucursales = new Map<string, InfoSucursalDemo>();
    for (const it of items) {
      for (const [si, lista, p1, i1, p2, i2] of await filasDe(it.ean)) {
        const s = sucursales[si]!;
        if (!enLocalidad(s, localidad)) continue;
        const elegido = elegirPrecio(
          lista,
          p1,
          i1 >= 0 ? (leyendas[i1] ?? null) : null,
          p2,
          i2 >= 0 ? (leyendas[i2] ?? null) : null,
          { hoy: meta.fecha_datos, incluirPromos, cantidad: it.cantidad },
        );
        if (!elegido) continue;
        ofertas.push({
          ean: it.ean,
          sucursalId: s.id,
          precio: elegido.precio,
          esPromo: elegido.esPromo,
          promoDesc: elegido.promoDesc,
          promoHasta: elegido.promoHasta,
        });
        if (!infoSucursales.has(s.id)) {
          infoSucursales.set(s.id, {
            id: s.id,
            bandera: s.bandera,
            nombre: s.nombre,
            direccion: s.direccion,
            localidad: s.localidad,
            tienda_online_url: s.tienda_online_url,
          });
        }
      }
    }

    const calculo =
      items.length > 0
        ? comparar(items, ofertas, infoSucursales)
        : { por_sucursal: [], recomendacion: null, mejor_combinacion: null };
    return {
      fecha: meta.fecha_datos,
      incluir_promos: incluirPromos,
      resueltos: items,
      ambiguos: [...ambiguos.values()],
      no_encontrados: [...noEncontrados.values()],
      ...calculo,
    };
  }

  return async (input, init) => {
    try {
      const url = new URL(input, 'http://demo.local');
      const ruta = url.pathname.replace(/\/+$/, '') || '/';
      const metodo = (init?.method ?? 'GET').toUpperCase();

      if (ruta.startsWith('/admin')) {
        throw new ErrorHttp(503, 'La administración no está disponible en la versión de prueba.');
      }
      if (ruta === '/health' && metodo === 'GET') {
        const { meta } = await base();
        const salud: HealthResponse = {
          status: 'ok',
          ultima_fecha: meta.fecha_datos,
          provincia: meta.provincia,
          ultima_actualizacion: meta.ultima_actualizacion ?? null,
        };
        return responder(salud);
      }
      if (ruta === '/sucursales' && metodo === 'GET') {
        const { sucursales } = await base();
        const localidad = url.searchParams.get('localidad');
        return responder(sucursales.filter((s) => enLocalidad(s, localidad)));
      }
      if (ruta === '/productos' && metodo === 'GET') return responder(await rutaProductos(url));
      if (ruta === '/listas/comparar' && metodo === 'POST') {
        const texto = typeof init?.body === 'string' ? init.body : '{}';
        return responder(await rutaComparar(JSON.parse(texto)));
      }
      const m = /^\/productos\/([^/]+)(\/precios)?$/.exec(ruta);
      if (m && metodo === 'GET') {
        const ean = decodeURIComponent(m[1]!);
        if (m[2]) return responder(await rutaPrecios(ean, url));
        const { indice } = await base();
        const fila = indice.filas[indice.porEan.get(ean) ?? -1];
        if (!fila) throw new ErrorHttp(404, 'Producto no encontrado');
        const { mejor_precio: _omitido, ...producto } = resumen(fila);
        return responder(producto);
      }
      throw new ErrorHttp(404, 'No encontrado');
    } catch (error) {
      if (error instanceof ErrorHttp) return responder({ detail: error.detalle }, error.status);
      throw error; // un fallo de red al bajar la captura lo ve el cliente como error de conexión
    }
  };
}
