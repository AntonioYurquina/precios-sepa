/**
 * Cliente HTTP de la API de PreciosYa. El `fetch` es inyectable para poder testearlo
 * y para usarlo desde cualquier plataforma (navegador, React Native, Node).
 */

import {
  ApiError,
  esErrorDeAbort,
  extraerMensajeDetalle,
  mensajeErrorDeRed,
  mensajePorEstado,
} from './errors';
import type { EstadoAdmin, RespuestaActualizar } from './admin';
import type {
  CompararRequest,
  CompararResponse,
  HealthResponse,
  PrecioSucursal,
  Producto,
  ProductoResumen,
  Sucursal,
} from './types';

export const API_URL_POR_DEFECTO = 'http://localhost:8000';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ApiClientOptions {
  /** URL base de la API (sin barra final). Por defecto `http://localhost:8000`. */
  baseUrl?: string;
  /** Implementación de fetch. Por defecto el `fetch` global. */
  fetch?: FetchLike;
}

export interface RequestOptions {
  signal?: AbortSignal;
}

export interface BuscarProductosOptions extends RequestOptions {
  limit?: number;
}

export interface PreciosProductoOptions extends RequestOptions {
  localidad?: string | null;
  /** Fecha ISO (YYYY-MM-DD); por defecto la última cargada. */
  fecha?: string | null;
}

export interface SucursalesOptions extends RequestOptions {
  localidad?: string | null;
}

type Query = Record<string, string | number | null | undefined>;

function construirQuery(params: Query): string {
  const usp = new URLSearchParams();
  for (const [clave, valor] of Object.entries(params)) {
    if (valor === null || valor === undefined) continue;
    const texto = String(valor).trim();
    if (texto !== '') usp.set(clave, texto);
  }
  const query = usp.toString();
  return query ? `?${query}` : '';
}

/** Asegura que la respuesta de `/listas/comparar` tenga todas las listas aunque falte alguna. */
export function normalizarComparacion(cruda: Partial<CompararResponse>): CompararResponse {
  return {
    fecha: cruda.fecha ?? '',
    incluir_promos: cruda.incluir_promos,
    resueltos: cruda.resueltos ?? [],
    ambiguos: (cruda.ambiguos ?? []).map((a) => ({ ...a, candidatos: a.candidatos ?? [] })),
    no_encontrados: cruda.no_encontrados ?? [],
    por_sucursal: (cruda.por_sucursal ?? []).map((s) => ({
      ...s,
      items_faltantes: s.items_faltantes ?? [],
      detalle: (s.detalle ?? []).map((d) => ({
        ...d,
        promo_desc: d.promo_desc ?? null,
        promo_hasta: d.promo_hasta ?? null,
      })),
    })),
    recomendacion: cruda.recomendacion ?? null,
    mejor_combinacion: cruda.mejor_combinacion
      ? {
          ...cruda.mejor_combinacion,
          items_faltantes: cruda.mejor_combinacion.items_faltantes ?? [],
          por_bandera: (cruda.mejor_combinacion.por_bandera ?? []).map((g) => ({
            ...g,
            tienda_online_url: g.tienda_online_url ?? null,
            items: (g.items ?? []).map((i) => ({
              ...i,
              promo_desc: i.promo_desc ?? null,
              promo_hasta: i.promo_hasta ?? null,
            })),
          })),
        }
      : null,
  };
}

export function createApiClient(opciones: ApiClientOptions = {}) {
  const baseUrl = (opciones.baseUrl?.trim() || API_URL_POR_DEFECTO).replace(/\/+$/, '');

  async function pedir<T>(
    ruta: string,
    init: RequestInit = {},
    signal?: AbortSignal,
    { vacioOk = false }: { vacioOk?: boolean } = {},
  ): Promise<T> {
    // El fetch global se resuelve en cada llamada para no capturar uno viejo (tests, polyfills).
    const hacerFetch: FetchLike = opciones.fetch ?? ((i, o) => globalThis.fetch(i, o));

    let respuesta: Response;
    try {
      respuesta = await hacerFetch(`${baseUrl}${ruta}`, {
        ...init,
        headers: { Accept: 'application/json', ...(init.headers as Record<string, string> | undefined) },
        signal,
      });
    } catch (error) {
      if (esErrorDeAbort(error)) throw error;
      throw new ApiError(mensajeErrorDeRed(), 0, error);
    }

    let cuerpo: unknown = null;
    let texto = '';
    try {
      texto = await respuesta.text();
    } catch (error) {
      if (esErrorDeAbort(error)) throw error;
    }
    if (texto !== '') {
      try {
        cuerpo = JSON.parse(texto);
      } catch {
        cuerpo = null;
      }
    }

    if (!respuesta.ok) {
      const detail = cuerpo && typeof cuerpo === 'object' ? (cuerpo as { detail?: unknown }).detail : undefined;
      const mensaje = extraerMensajeDetalle(detail) ?? mensajePorEstado(respuesta.status);
      throw new ApiError(mensaje, respuesta.status, detail);
    }
    if (cuerpo === null) {
      if (vacioOk) return {} as T;
      throw new ApiError('El servidor respondió algo que no entendimos.', respuesta.status);
    }
    return cuerpo as T;
  }

  return {
    baseUrl,

    /** `GET /health`. */
    health(opts: RequestOptions = {}): Promise<HealthResponse> {
      return pedir<HealthResponse>('/health', {}, opts.signal);
    },

    /** `GET /productos?q=&limit=`. */
    buscarProductos(q: string, opts: BuscarProductosOptions = {}): Promise<ProductoResumen[]> {
      const query = construirQuery({ q, limit: opts.limit ?? 20 });
      return pedir<ProductoResumen[]>(`/productos${query}`, {}, opts.signal);
    },

    /** `GET /productos/{ean}`. */
    obtenerProducto(ean: string, opts: RequestOptions = {}): Promise<Producto> {
      return pedir<Producto>(`/productos/${encodeURIComponent(ean)}`, {}, opts.signal);
    },

    /** `GET /productos/{ean}/precios?localidad=&fecha=`. */
    preciosDeProducto(ean: string, opts: PreciosProductoOptions = {}): Promise<PrecioSucursal[]> {
      const query = construirQuery({ localidad: opts.localidad, fecha: opts.fecha });
      return pedir<PrecioSucursal[]>(
        `/productos/${encodeURIComponent(ean)}/precios${query}`,
        {},
        opts.signal,
      );
    },

    /** `GET /sucursales?localidad=`. */
    listarSucursales(opts: SucursalesOptions = {}): Promise<Sucursal[]> {
      const query = construirQuery({ localidad: opts.localidad });
      return pedir<Sucursal[]>(`/sucursales${query}`, {}, opts.signal);
    },

    /** `GET /admin/estado` (requiere el token de administración). */
    estadoAdmin(token: string, opts: RequestOptions = {}): Promise<EstadoAdmin> {
      return pedir<EstadoAdmin>('/admin/estado', { headers: { Authorization: `Bearer ${token}` } }, opts.signal);
    },

    /** `POST /admin/actualizar` (202): dispara una actualización de precios. */
    actualizarAdmin(token: string, opts: RequestOptions = {}): Promise<RespuestaActualizar> {
      return pedir<RespuestaActualizar>(
        '/admin/actualizar',
        { method: 'POST', headers: { Authorization: `Bearer ${token}` } },
        opts.signal,
        { vacioOk: true },
      );
    },

    /** `POST /listas/comparar` (JSON). */
    async compararLista(
      request: CompararRequest,
      opts: RequestOptions = {},
    ): Promise<CompararResponse> {
      const cruda = await pedir<Partial<CompararResponse>>(
        '/listas/comparar',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(request),
        },
        opts.signal,
      );
      return normalizarComparacion(cruda);
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
