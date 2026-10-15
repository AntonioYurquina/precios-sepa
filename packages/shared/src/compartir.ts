/** Texto para compartir el resultado de una comparación (Web Share API o portapapeles). */

import { nombreCadena } from './cadenas';
import { formatFecha, formatPrecio } from './format';
import { ahorroSignificativo, sucursalRecomendada, totalProductosSucursal, ubicacionSucursal, urlSegura } from './resultado';
import type { CompararResponse } from './types';

export interface ResumenCompartible {
  titulo: string;
  texto: string;
  /** Enlace a la tienda online de la cadena ganadora, si hay uno seguro. */
  url: string | null;
}

/** Arma el resumen de la recomendación; null si no hay una sucursal recomendada. */
export function resumenParaCompartir(respuesta: CompararResponse): ResumenCompartible | null {
  const ganadora = sucursalRecomendada(respuesta);
  if (!ganadora) return null;

  const { sucursal } = ganadora;
  const cadena = nombreCadena(sucursal.bandera);
  const ubicacion = ubicacionSucursal(sucursal);
  const total = totalProductosSucursal(ganadora);
  const url = urlSegura(sucursal.tienda_online_url);
  const ahorro = ahorroSignificativo(respuesta.recomendacion?.ahorro_vs_mas_cara);
  const combinacion = respuesta.mejor_combinacion;
  const ahorroCombinacion = ahorroSignificativo(combinacion?.ahorro_vs_recomendada);

  const lineas = [
    `Te conviene comprar en ${cadena}`,
    [sucursal.nombre && sucursal.nombre !== sucursal.bandera ? sucursal.nombre : null, ubicacion]
      .filter(Boolean)
      .join(' — '),
    `Total: ${formatPrecio(ganadora.total)} (${ganadora.items_encontrados} de ${total} productos)`,
    ahorro !== null ? `Ahorrás ${formatPrecio(ahorro)} frente a la opción más cara.` : '',
    combinacion && ahorroCombinacion !== null
      ? `Combinando cadenas podés pagar ${formatPrecio(combinacion.total)} (${formatPrecio(ahorroCombinacion)} menos).`
      : '',
    url ? `Tienda online: ${url}` : '',
    respuesta.fecha
      ? `Precios SEPA al ${formatFecha(respuesta.fecha)}. Confirmá el total antes de comprar.`
      : 'Confirmá el total antes de comprar.',
    '— PreciosYa',
  ].filter((l) => l !== '');

  return { titulo: `Compra del mes en ${cadena}`, texto: lineas.join('\n'), url };
}
