import { formatPrecio, urlSegura, ubicacionSucursal, type PrecioSucursal } from '../api';
import { IconoExterno } from './icons';
import { cx, Insignia } from './ui';

/** Tabla comparativa de un producto por sucursal; resalta las filas más baratas. */
export function TablaPrecios({ precios, nombreProducto }: { precios: PrecioSucursal[]; nombreProducto: string }) {
  const minimo = Math.min(...precios.map((p) => p.mejor_precio));

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">Precios de {nombreProducto} por sucursal, del más barato al más caro</caption>
        <thead>
          <tr className="bg-surface-2 text-left text-xs uppercase tracking-wide text-muted">
            <th scope="col" className="px-3 py-2.5 font-semibold">
              Sucursal
            </th>
            <th scope="col" className="px-2 py-2.5 text-right font-semibold">
              Lista
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-semibold">
              Promo
            </th>
          </tr>
        </thead>
        <tbody>
          {precios.map((p) => {
            const esMasBarata = p.mejor_precio === minimo;
            const url = urlSegura(p.sucursal.tienda_online_url);
            const promos = [
              { precio: p.precio_promo1, desc: p.promo1_desc },
              { precio: p.precio_promo2, desc: p.promo2_desc },
            ].filter((x): x is { precio: number; desc: string | null } => x.precio !== null);
            const ubicacion = ubicacionSucursal(p.sucursal);

            return (
              <tr
                key={p.sucursal.id}
                className={cx(
                  'border-t border-line align-top',
                  esMasBarata && 'bg-brand-soft shadow-[inset_4px_0_0_var(--brand)]',
                )}
              >
                <th scope="row" className="px-3 py-3 text-left font-normal">
                  <p className="font-semibold">{p.sucursal.bandera}</p>
                  {(p.sucursal.nombre || ubicacion) && (
                    <p className="mt-0.5 text-xs text-muted break-words">
                      {[p.sucursal.nombre, ubicacion].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                    {esMasBarata && <Insignia tono="marca">Más barato</Insignia>}
                    {url && (
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-soft-fg underline underline-offset-2"
                      >
                        Tienda online
                        <IconoExterno width={12} height={12} />
                        <span className="sr-only"> de {p.sucursal.bandera} (se abre en una pestaña nueva)</span>
                      </a>
                    )}
                  </div>
                </th>
                <td className="tabular px-2 py-3 text-right">
                  <span className={cx(!p.es_promo && 'font-bold')}>{formatPrecio(p.precio_lista)}</span>
                </td>
                <td className="px-3 py-3 text-right">
                  {promos.length === 0 ? (
                    <span className="text-muted" aria-label="Sin promoción">
                      —
                    </span>
                  ) : (
                    <ul className="space-y-1.5">
                      {promos.map((promo, i) => (
                        <li key={i}>
                          <span className={cx('tabular', p.es_promo && promo.precio === p.mejor_precio && 'font-bold')}>
                            {formatPrecio(promo.precio)}
                          </span>
                          {promo.desc && <p className="text-xs text-muted break-words">{promo.desc}</p>}
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
