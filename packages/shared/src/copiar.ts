/** Texto de «Copiar lista»: una línea «cantidad x descripción» por producto, para pegar en la tienda online. */

import { formatCantidad } from './format';

export interface LineaCopiable {
  cantidad: number;
  descripcion: string;
}

export function textoCopiarLista(items: readonly LineaCopiable[]): string {
  return items
    .map((i) => `${formatCantidad(i.cantidad)} x ${i.descripcion.replace(/\s+/g, ' ').trim()}`)
    .join('\n');
}
