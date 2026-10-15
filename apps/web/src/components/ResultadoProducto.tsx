import { Link } from 'react-router-dom';
import { formatPrecio, type ProductoResumen } from '../api';
import { AgregarRapido } from './AgregarRapido';
import { Insignia, Tarjeta } from './ui';

/** Fila de resultado de búsqueda: tap en la tarjeta → detalle; «+» suma a la lista. */
export function ResultadoProducto({ producto }: { producto: ProductoResumen }) {
  const detalle = [producto.marca, producto.presentacion].filter(Boolean).join(' · ');
  const precio = producto.mejor_precio;

  return (
    <li className="flex items-stretch gap-2">
      <Tarjeta className="min-w-0 flex-1 transition-colors hover:border-brand">
        <Link
          to={`/producto/${encodeURIComponent(producto.ean)}`}
          className="flex h-full items-center justify-between gap-3 rounded-2xl p-3.5"
        >
          <div className="min-w-0">
            <p className="font-semibold leading-snug break-words">{producto.descripcion}</p>
            {detalle && <p className="mt-0.5 truncate text-sm text-muted">{detalle}</p>}
          </div>
          <div className="shrink-0 text-right">
            {precio ? (
              <>
                <p className="tabular text-base font-bold">{formatPrecio(precio.precio)}</p>
                <p className="text-xs text-muted">{precio.bandera}</p>
                {precio.es_promo && (
                  <Insignia tono="promo" className="mt-1">
                    Promo
                  </Insignia>
                )}
              </>
            ) : (
              <p className="max-w-24 text-xs text-muted">Sin precio vigente</p>
            )}
          </div>
        </Link>
      </Tarjeta>
      <AgregarRapido ean={producto.ean} descripcion={producto.descripcion} />
    </li>
  );
}
