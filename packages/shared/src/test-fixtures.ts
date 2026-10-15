import type { CompararResponse } from './types';

/** Respuesta de ejemplo de `/listas/comparar` (la usan varios tests). */
export function respuestaEjemplo(): CompararResponse {
  return {
    fecha: '2026-10-15',
    resueltos: [
      { ean: '111', descripcion: 'Leche entera 1 L', cantidad: 2 },
      { ean: '222', descripcion: 'Fideos 500 g', cantidad: 3 },
      { ean: '333', descripcion: 'Aceite 900 ml', cantidad: 1 },
    ],
    ambiguos: [
      {
        q: 'yerba',
        cantidad: 1,
        candidatos: [
          { ean: '444', descripcion: 'Yerba mate 1 kg' },
          { ean: '445', descripcion: 'Yerba mate 500 g' },
        ],
      },
    ],
    no_encontrados: [{ ean: null, q: 'caviar', cantidad: 1 }],
    por_sucursal: [
      {
        sucursal: {
          id: 'S1',
          bandera: 'Carrefour',
          nombre: 'Hiper Salta',
          direccion: 'Av. Reyes Católicos 1100',
          localidad: 'Salta',
          tienda_online_url: 'https://www.carrefour.com.ar',
        },
        total: 10000,
        items_encontrados: 3,
        items_faltantes: [],
        detalle: [
          { ean: '111', descripcion: 'Leche entera 1 L', cantidad: 2, precio_usado: 1000, subtotal: 2000, es_promo: false },
          { ean: '222', descripcion: 'Fideos 500 g', cantidad: 3, precio_usado: 2000, subtotal: 6000, es_promo: true },
          { ean: '333', descripcion: 'Aceite 900 ml', cantidad: 1, precio_usado: 2000, subtotal: 2000, es_promo: false },
        ],
      },
      {
        sucursal: {
          id: 'S2',
          bandera: 'Vea',
          nombre: 'Vea Centro',
          direccion: 'Mitre 50',
          localidad: 'Salta',
          tienda_online_url: null,
        },
        total: 12000,
        items_encontrados: 2,
        items_faltantes: ['333'],
        detalle: [],
      },
    ],
    recomendacion: { sucursal_id: 'S1', ahorro_vs_segunda: 2000, ahorro_vs_mas_cara: 2000 },
    mejor_combinacion: {
      total: 9500,
      ahorro_vs_recomendada: 500,
      items_faltantes: [],
      por_bandera: [
        {
          bandera: 'Carrefour',
          tienda_online_url: 'https://www.carrefour.com.ar',
          subtotal: 8000,
          items: [
            { ean: '222', descripcion: 'Fideos 500 g', cantidad: 3, precio_usado: 2000, subtotal: 6000, sucursal_id: 'S1', es_promo: true },
            { ean: '333', descripcion: 'Aceite 900 ml', cantidad: 1, precio_usado: 2000, subtotal: 2000, sucursal_id: 'S1', es_promo: false },
          ],
        },
        {
          bandera: 'Vea',
          tienda_online_url: null,
          subtotal: 1500,
          items: [
            { ean: '111', descripcion: 'Leche entera 1 L', cantidad: 2, precio_usado: 750, subtotal: 1500, sucursal_id: 'S2', es_promo: false },
          ],
        },
      ],
    },
  };
}
