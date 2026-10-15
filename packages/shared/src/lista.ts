/**
 * Lista de compras del usuario: modelo, operaciones inmutables, persistencia
 * (serialización) y resolución de ítems ambiguos.
 *
 * Todo es TS puro: lo comparten la web (React) y la futura app Expo.
 */

import { CANTIDAD_MAX, normalizarCantidad } from './cantidad';
import { normalizarTexto } from './texto';
import type {
  Candidato,
  CompararRequest,
  ItemAmbiguo,
  ItemRequest,
  ItemResuelto,
} from './types';

export interface ItemLista {
  /** EAN del producto, o null si el ítem se identifica solo por descripción (texto libre). */
  ean: string | null;
  descripcion: string;
  cantidad: number;
}

export type Lista = readonly ItemLista[];

/** Versión del formato persistido. */
const VERSION_STORAGE = 1;

/** Entrada laxa para crear ítems (por ejemplo desde el detalle de un producto). */
export interface EntradaItem {
  ean?: string | null;
  descripcion?: string | null;
  cantidad?: number;
}

/** Clave estable para identificar un ítem dentro de la lista (EAN o descripción normalizada). */
export function claveItem(item: Pick<ItemLista, 'ean' | 'descripcion'>): string {
  return item.ean ? `ean:${item.ean}` : `q:${normalizarTexto(item.descripcion)}`;
}

/**
 * Crea un ítem saneado. Devuelve `null` si no tiene ni EAN ni descripción,
 * o si la cantidad no es válida.
 */
export function crearItem(entrada: EntradaItem): ItemLista | null {
  const ean = entrada.ean?.trim() || null;
  const descripcion = (entrada.descripcion ?? '').replace(/\s+/g, ' ').trim();
  if (!ean && !descripcion) return null;
  const cantidad = normalizarCantidad(entrada.cantidad ?? 1);
  if (cantidad === null) return null;
  return { ean, descripcion, cantidad };
}

/** Texto para mostrar de un ítem (si solo tenemos el EAN, lo mostramos como tal). */
export function descripcionVisible(item: Pick<ItemLista, 'ean' | 'descripcion'>): string {
  return item.descripcion || (item.ean ? `Producto ${item.ean}` : 'Producto sin nombre');
}

/**
 * Fusiona duplicados (mismo EAN, o misma descripción si no tienen EAN) sumando cantidades.
 * Conserva el orden de primera aparición y la primera descripción no vacía.
 */
export function fusionarItems(items: Iterable<ItemLista>): ItemLista[] {
  const porClave = new Map<string, ItemLista>();
  for (const item of items) {
    const clave = claveItem(item);
    const previo = porClave.get(clave);
    if (!previo) {
      porClave.set(clave, { ...item });
      continue;
    }
    porClave.set(clave, {
      ean: previo.ean,
      descripcion: previo.descripcion || item.descripcion,
      cantidad: Math.min(CANTIDAD_MAX, Math.round((previo.cantidad + item.cantidad) * 1000) / 1000),
    });
  }
  return Array.from(porClave.values());
}

/** Agrega un ítem; si ya estaba, suma la cantidad. */
export function agregarItem(lista: Lista, entrada: EntradaItem): ItemLista[] {
  const item = crearItem(entrada);
  if (!item) return [...lista];
  return fusionarItems([...lista, item]);
}

/** Agrega varios ítems de una vez (por ejemplo una importación de CSV). */
export function agregarItems(lista: Lista, nuevos: Iterable<ItemLista>): ItemLista[] {
  return fusionarItems([...lista, ...nuevos]);
}

/** Posición de un ítem dentro de la lista (-1 si no está). */
export function indiceDeItem(lista: Lista, clave: string): number {
  return lista.findIndex((item) => claveItem(item) === clave);
}

/**
 * Vuelve a poner un ítem en su posición original (para «Deshacer»). Si ya hay otro igual en la lista,
 * se suman las cantidades en vez de duplicar.
 */
export function insertarItem(lista: Lista, item: ItemLista, indice: number): ItemLista[] {
  const clave = claveItem(item);
  if (lista.some((i) => claveItem(i) === clave)) return fusionarItems([...lista, item]);
  const copia = [...lista];
  copia.splice(Math.max(0, Math.min(indice, copia.length)), 0, { ...item });
  return copia;
}

export function quitarItem(lista: Lista, clave: string): ItemLista[] {
  return lista.filter((item) => claveItem(item) !== clave);
}

/** Cambia la cantidad de un ítem. Si la cantidad no es válida, deja la lista como estaba. */
export function cambiarCantidad(lista: Lista, clave: string, cantidad: number): ItemLista[] {
  const normalizada = normalizarCantidad(cantidad);
  if (normalizada === null) return [...lista];
  return lista.map((item) => (claveItem(item) === clave ? { ...item, cantidad: normalizada } : item));
}

/** Cantidad de productos distintos en la lista. */
export function cantidadDeItems(lista: Lista): number {
  return lista.length;
}

/**
 * Resuelve un ítem ambiguo: reemplaza el ítem de texto libre por el candidato elegido
 * (con su EAN y descripción oficial), conservando la cantidad. Si el candidato ya estaba
 * en la lista, se fusionan las cantidades. Si no encuentra el ítem original, lo agrega.
 */
export function resolverAmbiguo(
  lista: Lista,
  ambiguo: Pick<ItemAmbiguo, 'q' | 'cantidad'>,
  elegido: Candidato,
): ItemLista[] {
  const buscado = normalizarTexto(ambiguo.q);
  const indice = lista.findIndex((i) => !i.ean && normalizarTexto(i.descripcion) === buscado);
  const cantidadOriginal = indice >= 0 ? (lista[indice]?.cantidad ?? ambiguo.cantidad) : ambiguo.cantidad;
  const reemplazo = crearItem({
    ean: elegido.ean,
    descripcion: elegido.descripcion,
    cantidad: cantidadOriginal,
  });
  if (!reemplazo) return [...lista];

  if (indice < 0) return fusionarItems([...lista, reemplazo]);
  const nueva = lista.map((item, i) => (i === indice ? reemplazo : item));
  return fusionarItems(nueva);
}

/**
 * Completa las descripciones vacías (ítems con EAN importados sin descripción)
 * usando los `resueltos` de una comparación. Devuelve la misma lista si no cambió nada.
 */
export function completarDescripciones(lista: Lista, resueltos: readonly ItemResuelto[]): Lista {
  if (resueltos.length === 0) return lista;
  const porEan = new Map(resueltos.map((r) => [r.ean, r.descripcion]));
  let cambio = false;
  const nueva = lista.map((item) => {
    if (item.ean && !item.descripcion) {
      const desc = porEan.get(item.ean);
      if (desc) {
        cambio = true;
        return { ...item, descripcion: desc };
      }
    }
    return item;
  });
  return cambio ? nueva : lista;
}

/**
 * Arma el body de `POST /listas/comparar`: manda `ean` si el ítem lo tiene y `q` si no.
 * `incluir_promos` va siempre explícito (default: con promociones).
 */
export function construirRequestComparar(
  lista: Lista,
  localidad?: string | null,
  incluirPromos = true,
): CompararRequest {
  const items: ItemRequest[] = lista.map((item) =>
    item.ean
      ? { ean: item.ean, cantidad: item.cantidad }
      : { q: item.descripcion, cantidad: item.cantidad },
  );
  const loc = localidad?.trim();
  return { items, localidad: loc ? loc : null, incluir_promos: incluirPromos };
}

/** Firma estable de un request: sirve para saber si la lista cambió desde la última comparación. */
export function firmaRequest(request: CompararRequest): string {
  return JSON.stringify([
    request.localidad,
    request.incluir_promos,
    request.items.map((i) => [i.ean ?? null, i.q ? normalizarTexto(i.q) : null, i.cantidad]),
  ]);
}

// ---------------------------------------------------------------------------
// Persistencia (el medio de almacenamiento lo elige cada plataforma)
// ---------------------------------------------------------------------------

export function serializarLista(lista: Lista): string {
  return JSON.stringify({ v: VERSION_STORAGE, items: lista });
}

/**
 * Lee una lista serializada. Es tolerante: ante cualquier problema devuelve una lista vacía
 * y descarta los ítems que no tienen la forma esperada.
 */
export function deserializarLista(raw: string | null | undefined): ItemLista[] {
  if (!raw) return [];
  let datos: unknown;
  try {
    datos = JSON.parse(raw);
  } catch {
    return [];
  }
  const crudos: unknown = Array.isArray(datos)
    ? datos
    : datos && typeof datos === 'object'
      ? (datos as { items?: unknown }).items
      : null;
  if (!Array.isArray(crudos)) return [];

  const validos: ItemLista[] = [];
  for (const crudo of crudos) {
    if (!crudo || typeof crudo !== 'object') continue;
    const { ean, descripcion, cantidad } = crudo as Record<string, unknown>;
    const item = crearItem({
      ean: typeof ean === 'string' ? ean : null,
      descripcion: typeof descripcion === 'string' ? descripcion : null,
      cantidad: typeof cantidad === 'number' ? cantidad : 1,
    });
    if (item) validos.push(item);
  }
  return fusionarItems(validos);
}
