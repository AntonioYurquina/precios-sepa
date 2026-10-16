/**
 * Comparación de una lista entre sucursales. Port 1:1 de `apps/api/app/comparador.py`.
 * Ranking por cobertura y total, recomendación y «mejor combinación» agrupada por tienda online.
 */
import type { MejorCombinacion, Recomendacion, ResultadoSucursal } from '../types';
import { dinero } from './texto';

export interface ItemResueltoDemo {
  ean: string;
  descripcion: string;
  cantidad: number;
}

export interface OfertaDemo {
  ean: string;
  sucursalId: string;
  precio: number;
  esPromo: boolean;
  promoDesc: string | null;
  promoHasta: string | null;
}

export interface InfoSucursalDemo {
  id: string;
  bandera: string | null;
  nombre?: string | null;
  direccion?: string | null;
  localidad?: string | null;
  tienda_online_url?: string | null;
}

export interface CalculoComparacion {
  por_sucursal: ResultadoSucursal[];
  recomendacion: Recomendacion | null;
  mejor_combinacion: MejorCombinacion | null;
}

/** Una tienda online = un grupo (Carrefour Hiper/Maxi/Market/Express comparten sitio). */
export function claveTienda(info: InfoSucursalDemo): string {
  const url = info.tienda_online_url;
  if (url) return `url:${url.trim().toLowerCase().replace(/\/+$/, '')}`;
  return `bandera:${(info.bandera ?? '').trim().toLowerCase()}`;
}

export function fusionarItems(items: readonly ItemResueltoDemo[]): ItemResueltoDemo[] {
  const porEan = new Map<string, ItemResueltoDemo>();
  for (const it of items) {
    const previo = porEan.get(it.ean);
    porEan.set(it.ean, previo ? { ean: it.ean, descripcion: previo.descripcion, cantidad: previo.cantidad + it.cantidad } : it);
  }
  return [...porEan.values()];
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

interface Calculo {
  info: InfoSucursalDemo;
  total: number;
  detalle: ResultadoSucursal['detalle'];
  subtotales: Map<string, number>;
  faltantes: string[];
}

export function comparar(
  itemsEntrada: readonly ItemResueltoDemo[],
  ofertas: Iterable<OfertaDemo>,
  sucursales: ReadonlyMap<string, InfoSucursalDemo>,
): CalculoComparacion {
  const items = fusionarItems(itemsEntrada);
  const eansLista = new Set(items.map((i) => i.ean));

  // ean -> sucursal -> oferta (si hubiera duplicados, la más barata)
  const porEan = new Map<string, Map<string, OfertaDemo>>();
  for (const of of ofertas) {
    if (!eansLista.has(of.ean) || !sucursales.has(of.sucursalId)) continue;
    let mapa = porEan.get(of.ean);
    if (!mapa) porEan.set(of.ean, (mapa = new Map()));
    const actual = mapa.get(of.sucursalId);
    if (!actual || of.precio < actual.precio) mapa.set(of.sucursalId, of);
  }

  const porSucursal = calcularPorSucursal(items, porEan, sucursales);
  return {
    por_sucursal: porSucursal.map(salidaSucursal),
    recomendacion: recomendacion(porSucursal),
    mejor_combinacion: mejorCombinacion(items, porEan, sucursales, porSucursal),
  };
}

function calcularPorSucursal(
  items: readonly ItemResueltoDemo[],
  porEan: ReadonlyMap<string, ReadonlyMap<string, OfertaDemo>>,
  sucursales: ReadonlyMap<string, InfoSucursalDemo>,
): Calculo[] {
  const ids = new Set<string>();
  for (const mapa of porEan.values()) for (const sid of mapa.keys()) ids.add(sid);
  const resultado: Calculo[] = [];
  for (const sid of ids) {
    let total = 0;
    const detalle: Calculo['detalle'] = [];
    const subtotales = new Map<string, number>();
    const faltantes: string[] = [];
    for (const it of items) {
      const of = porEan.get(it.ean)?.get(sid);
      if (!of) {
        faltantes.push(it.ean);
        continue;
      }
      const subtotal = of.precio * it.cantidad;
      total += subtotal;
      subtotales.set(it.ean, subtotal);
      detalle.push({
        ean: it.ean,
        descripcion: it.descripcion,
        cantidad: it.cantidad,
        precio_usado: dinero(of.precio),
        subtotal: dinero(subtotal),
        es_promo: of.esPromo,
        promo_desc: of.esPromo ? of.promoDesc : null,
        promo_hasta: of.esPromo ? of.promoHasta : null,
      });
    }
    resultado.push({ info: sucursales.get(sid)!, total, detalle, subtotales, faltantes });
  }
  // Mayor cobertura primero; a igual cobertura, menor total; desempate estable por id.
  resultado.sort((a, b) => b.detalle.length - a.detalle.length || a.total - b.total || cmp(a.info.id, b.info.id));
  return resultado;
}

function salidaSucursal(c: Calculo): ResultadoSucursal {
  return {
    sucursal: {
      id: c.info.id,
      bandera: c.info.bandera ?? '',
      nombre: c.info.nombre ?? null,
      direccion: c.info.direccion ?? null,
      localidad: c.info.localidad ?? null,
      tienda_online_url: c.info.tienda_online_url ?? null,
    },
    total: dinero(c.total),
    items_encontrados: c.detalle.length,
    items_faltantes: c.faltantes,
    detalle: c.detalle,
  };
}

function recomendacion(porSucursal: readonly Calculo[]): Recomendacion | null {
  if (porSucursal.length === 0) return null;
  const primera = porSucursal[0]!;
  const cobertura = primera.detalle.length;
  const mismaCobertura = porSucursal.filter((c) => c.detalle.length === cobertura);
  let ahorroSegunda: number | null = null;
  if (porSucursal.length > 1 && porSucursal[1]!.detalle.length === cobertura) {
    ahorroSegunda = dinero(porSucursal[1]!.total - primera.total);
  }
  let ahorroMasCara: number | null = null;
  if (mismaCobertura.length > 1) ahorroMasCara = dinero(Math.max(...mismaCobertura.map((c) => c.total)) - primera.total);
  return { sucursal_id: primera.info.id, ahorro_vs_segunda: ahorroSegunda, ahorro_vs_mas_cara: ahorroMasCara };
}

function mejorCombinacion(
  items: readonly ItemResueltoDemo[],
  porEan: ReadonlyMap<string, ReadonlyMap<string, OfertaDemo>>,
  sucursales: ReadonlyMap<string, InfoSucursalDemo>,
  porSucursal: readonly Calculo[],
): MejorCombinacion | null {
  if (porSucursal.length === 0) return null;
  const tiendaPreferida = claveTienda(porSucursal[0]!.info);

  const elegidas: [ItemResueltoDemo, OfertaDemo][] = [];
  const faltantes: string[] = [];
  for (const it of items) {
    const ofertas = porEan.get(it.ean);
    if (!ofertas || ofertas.size === 0) {
      faltantes.push(it.ean);
      continue;
    }
    // Menor precio; ante un empate, la tienda de la sucursal recomendada, luego bandera e id.
    const mejor = [...ofertas.values()].sort((a, b) => {
      const sa = sucursales.get(a.sucursalId)!;
      const sb = sucursales.get(b.sucursalId)!;
      return (
        a.precio - b.precio ||
        (claveTienda(sa) === tiendaPreferida ? 0 : 1) - (claveTienda(sb) === tiendaPreferida ? 0 : 1) ||
        cmp(sa.bandera ?? '', sb.bandera ?? '') ||
        cmp(a.sucursalId, b.sucursalId)
      );
    })[0]!;
    elegidas.push([it, mejor]);
  }

  const grupos = new Map<string, [ItemResueltoDemo, OfertaDemo][]>();
  for (const par of elegidas) {
    const clave = claveTienda(sucursales.get(par[1].sucursalId)!);
    const lista = grupos.get(clave);
    if (lista) lista.push(par);
    else grupos.set(clave, [par]);
  }

  let total = 0;
  const subtotalPorEan = new Map<string, number>();
  const bloques: { subtotal: number; nombre: string; grupo: MejorCombinacion['por_bandera'][number] }[] = [];
  for (const filas of grupos.values()) {
    // Nombre visible: la bandera más frecuente del grupo (empate: orden alfabético).
    const cuenta = new Map<string, number>();
    for (const [, of] of filas) {
      const b = sucursales.get(of.sucursalId)!.bandera ?? '';
      cuenta.set(b, (cuenta.get(b) ?? 0) + 1);
    }
    const nombre = [...cuenta.entries()].sort((a, b) => b[1] - a[1] || cmp(a[0], b[0]))[0]![0];
    const url = filas.map(([, of]) => sucursales.get(of.sucursalId)!.tienda_online_url).find(Boolean) ?? null;
    let subtotalGrupo = 0;
    const out = filas.map(([it, of]) => {
      const subtotal = of.precio * it.cantidad;
      subtotalGrupo += subtotal;
      subtotalPorEan.set(it.ean, subtotal);
      return {
        ean: it.ean,
        descripcion: it.descripcion,
        cantidad: it.cantidad,
        precio_usado: dinero(of.precio),
        subtotal: dinero(subtotal),
        sucursal_id: of.sucursalId,
        es_promo: of.esPromo,
        promo_desc: of.esPromo ? of.promoDesc : null,
        promo_hasta: of.esPromo ? of.promoHasta : null,
      };
    });
    total += subtotalGrupo;
    bloques.push({ subtotal: subtotalGrupo, nombre, grupo: { bandera: nombre, tienda_online_url: url, subtotal: dinero(subtotalGrupo), items: out } });
  }
  bloques.sort((a, b) => b.subtotal - a.subtotal || cmp(a.nombre, b.nombre));

  // Ahorro frente a la sucursal recomendada, comparando SOLO los ítems que ella tiene.
  const recomendada = porSucursal[0]!;
  let mismosItems = 0;
  for (const ean of recomendada.subtotales.keys()) mismosItems += subtotalPorEan.get(ean) ?? 0;
  const ahorro = Math.max(0, recomendada.total - mismosItems);

  return {
    total: dinero(total),
    ahorro_vs_recomendada: dinero(ahorro),
    items_faltantes: faltantes,
    por_bandera: bloques.map((b) => b.grupo),
  };
}
