/**
 * Tipos del contrato de la API de PreciosYa.
 * Los precios son números JSON y las fechas vienen en ISO (YYYY-MM-DD).
 */

// ---------------------------------------------------------------------------
// Salud
// ---------------------------------------------------------------------------

export interface HealthResponse {
  status: string;
  /** Última fecha de datos cargada (ISO) o null si todavía no hay datos. */
  ultima_fecha: string | null;
  provincia: string;
  /** Cuándo se actualizaron los precios por última vez (ISO con hora), si la API lo informa. */
  ultima_actualizacion?: string | null;
}

// ---------------------------------------------------------------------------
// Productos
// ---------------------------------------------------------------------------

export interface MejorPrecio {
  precio: number;
  bandera: string;
  sucursal_id: string;
  es_promo: boolean;
}

/** Ítem de `GET /productos?q=`. */
export interface ProductoResumen {
  ean: string;
  descripcion: string;
  marca: string | null;
  presentacion: string | null;
  ean_valido: boolean;
  mejor_precio: MejorPrecio | null;
}

/** `GET /productos/{ean}`. */
export interface Producto {
  ean: string;
  descripcion: string;
  marca: string | null;
  presentacion: string | null;
  ean_valido: boolean;
}

// ---------------------------------------------------------------------------
// Sucursales y precios por sucursal
// ---------------------------------------------------------------------------

/** Sucursal tal como viene dentro de `GET /productos/{ean}/precios`. */
export interface SucursalResumen {
  id: string;
  bandera: string;
  nombre: string | null;
  direccion: string | null;
  localidad: string | null;
  lat: number | null;
  lng: number | null;
  tienda_online_url: string | null;
}

/** Ítem de `GET /sucursales`. */
export interface Sucursal extends SucursalResumen {
  tipo: string | null;
}

/** Ítem de `GET /productos/{ean}/precios`. */
export interface PrecioSucursal {
  sucursal: SucursalResumen;
  precio_lista: number | null;
  precio_promo1: number | null;
  promo1_desc: string | null;
  precio_promo2: number | null;
  promo2_desc: string | null;
  /** Fecha ISO hasta la que vale la promo 1 (si el SEPA la informa). */
  promo1_hasta?: string | null;
  /** Fecha ISO hasta la que vale la promo 2 (si el SEPA la informa). */
  promo2_hasta?: string | null;
  /** Mínimo entre precio de lista y promos. */
  mejor_precio: number;
  es_promo: boolean;
}

// ---------------------------------------------------------------------------
// POST /listas/comparar
// ---------------------------------------------------------------------------

/** Ítem del request: o bien `ean`, o bien `q` (texto libre). */
export interface ItemRequest {
  ean?: string;
  q?: string;
  cantidad: number;
}

export interface CompararRequest {
  items: ItemRequest[];
  localidad: string | null;
  /** Si es false se compara con precio de lista (sin promociones). Se manda siempre explícito. */
  incluir_promos: boolean;
}

export interface ItemResuelto {
  ean: string;
  descripcion: string;
  cantidad: number;
}

export interface Candidato {
  ean: string;
  descripcion: string;
}

export interface ItemAmbiguo {
  q: string;
  cantidad: number;
  candidatos: Candidato[];
}

export interface ItemNoEncontrado {
  ean: string | null;
  q: string | null;
  cantidad: number;
}

/** Sucursal dentro de la comparación (los campos extra son opcionales por tolerancia). */
export interface SucursalComparada {
  id: string;
  bandera: string;
  nombre?: string | null;
  direccion?: string | null;
  localidad?: string | null;
  lat?: number | null;
  lng?: number | null;
  tienda_online_url?: string | null;
}

/** Datos de la promoción usada para un precio (si el precio usado es de promo). */
export interface DatosPromo {
  /** Leyenda de la promo tal como la informa la cadena (puede traer condiciones y vigencia). */
  promo_desc?: string | null;
  /** Fecha ISO hasta la que vale la promo. */
  promo_hasta?: string | null;
}

export interface DetalleItemSucursal extends DatosPromo {
  ean: string;
  descripcion: string;
  cantidad: number;
  precio_usado: number;
  subtotal: number;
  es_promo: boolean;
}

export interface ResultadoSucursal {
  sucursal: SucursalComparada;
  total: number;
  items_encontrados: number;
  /** EANs que esta sucursal no tiene. */
  items_faltantes: string[];
  detalle: DetalleItemSucursal[];
}

export interface Recomendacion {
  sucursal_id: string;
  ahorro_vs_segunda: number | null;
  ahorro_vs_mas_cara: number | null;
}

export interface ItemCombinacion extends DatosPromo {
  ean: string;
  descripcion: string;
  cantidad: number;
  precio_usado: number;
  subtotal: number;
  sucursal_id: string;
  es_promo: boolean;
}

export interface GrupoBandera {
  bandera: string;
  tienda_online_url: string | null;
  subtotal: number;
  items: ItemCombinacion[];
}

export interface MejorCombinacion {
  total: number;
  ahorro_vs_recomendada: number | null;
  /** EANs que ninguna sucursal tiene. */
  items_faltantes: string[];
  por_bandera: GrupoBandera[];
}

export interface CompararResponse {
  fecha: string;
  /** Si la comparación incluyó promociones (eco del request; ausente en APIs viejas = true). */
  incluir_promos?: boolean;
  resueltos: ItemResuelto[];
  ambiguos: ItemAmbiguo[];
  no_encontrados: ItemNoEncontrado[];
  /** Ordenado: mayor cobertura y luego menor total. El primero es el recomendado. */
  por_sucursal: ResultadoSucursal[];
  recomendacion: Recomendacion | null;
  mejor_combinacion: MejorCombinacion | null;
}
