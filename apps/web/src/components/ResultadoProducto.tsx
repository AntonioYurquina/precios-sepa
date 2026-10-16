import { Link } from 'react-router-dom';
import { formatearNombre, formatPrecio, formatPresentacion, nombreCadena, type ProductoResumen } from '../api';
import { AgregarRapido } from './AgregarRapido';
import { AvatarCadena } from './AvatarCadena';
import { IconoEtiqueta } from './icons';
import { Insignia, Tarjeta } from './ui';

/** Tarjeta de resultado de búsqueda: toda la tarjeta lleva al detalle; el «+» suma 1 a la lista. */
export function ResultadoProducto({ producto }: { producto: ProductoResumen }) {
  const nombre = formatearNombre(producto.descripcion);
  const detalle = [formatearNombre(producto.marca), formatPresentacion(producto.presentacion)]
    .filter(Boolean)
    .join(' · ');
  const precio = producto.mejor_precio;

  return (
    <li className="flex min-w-0 items-stretch gap-2">
      <Tarjeta className="min-w-0 flex-1 transition-[border-color,box-shadow] hover:border-brand hover:shadow-pop">
        <Link
          to={`/producto/${encodeURIComponent(producto.ean)}`}
          aria-label={
            precio
              ? `${nombre}. Mejor precio ${formatPrecio(precio.precio)} en ${nombreCadena(precio.bandera)}`
              : `${nombre}. Sin precio vigente`
          }
          className="flex h-full items-center gap-3 rounded-2xl p-3.5"
        >
          {precio ? (
            <AvatarCadena bandera={precio.bandera} />
          ) : (
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-3 text-muted"
            >
              <IconoEtiqueta width={18} height={18} />
            </span>
          )}

          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 font-semibold leading-snug break-words">{nombre}</p>
            {detalle && <p className="mt-0.5 truncate text-sm text-muted">{detalle}</p>}
          </div>

          <div className="min-w-0 max-w-[46%] shrink-0 text-right">
            {precio ? (
              <>
                <p className="tabular text-lg font-extrabold leading-tight">{formatPrecio(precio.precio)}</p>
                <p className="break-words text-xs text-muted">en {nombreCadena(precio.bandera)}</p>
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
      <AgregarRapido ean={producto.ean} descripcion={nombre} />
    </li>
  );
}
